/**
 * DraftCoordinator – keeps what is not committed yet on this device and brings it back when the room
 * is opened again. It never replaces newer work: whatever does not clearly fit is set aside and
 * offered as a file.
 */
import type { AppContext } from './appContext';
import { saveDrawingFile } from '../canvas/insertDrawing';
import { MAX_DRAWING_LENGTH } from '../canvas/images';
import { isOwnBeginning, showNewerVersion } from '../git/incomingCommit';
import { migrateCanvasJson } from '../git/canvasSchemaMigrations';
import { getDrafts, pruneDrafts, putDraft, removeDraft, setDraftAside, type Draft } from '../offline/drafts';
import { DRAFT_NOTICE, type DraftNotice } from '../draftNotice';
import { logger } from '../logger';

export const SAVE_AFTER_MS = 1_500;
export const SAVE_AT_LATEST_MS = 10_000;

type Confirm = (message: string, label: string, onResult: (ok: boolean) => void) => void;

/** The same drawing, whatever order the keys are in. */
function fingerprint(canvas: string): string {
  const sorted = (_key: string, value: unknown): unknown =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)))
      : value;
  const { objects = [], background = null } = JSON.parse(canvas) as { objects?: unknown[]; background?: unknown };
  return JSON.stringify({ objects, background }, sorted);
}

export class DraftCoordinator {
  /** Deleted rooms: nothing of them is kept, so that no draft brings one back. */
  private readonly deleted = new Set<string>();
  /** Rooms whose stored draft has been dealt with. Nothing is written for any other room. */
  private readonly ready = new Set<string>();
  private readonly restoring = new Set<string>();
  private remoteDrawings = 0;
  private changedAt = 0;
  /** A change that is not on the device yet. */
  private isPending = false;
  private isUnsafe = false;
  private quietTimer: ReturnType<typeof setTimeout> | undefined;
  private latestTimer: ReturnType<typeof setTimeout> | undefined;
  /** The entry this page wrote or restored last. */
  private current: Draft | null = null;

  constructor(
    private readonly ctx: AppContext,
    private readonly confirm: Confirm,
    private readonly openCommit: () => void,
  ) {}

  start(): void {
    document.addEventListener('visibilitychange', this.onVisibility);
    window.addEventListener('pagehide', this.flushOnLeaving);
    void pruneDrafts().then(() => this.roomOpened(this.ctx.ws.room));
  }

  stop(): void {
    // The canvas is still there: keep what has not been written yet.
    this.flushOnLeaving();
    this.cancelTimers();
    document.removeEventListener('visibilitychange', this.onVisibility);
    window.removeEventListener('pagehide', this.flushOnLeaving);
    window.removeEventListener('beforeunload', this.warn);
  }

  /** A room without commits sends no history, so the server is asked whether there is one to wait for. */
  async roomOpened(roomId: string): Promise<void> {
    if (this.ready.has(roomId)) return;
    const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/commits?take=1`).catch(() => null);
    if (!res) return;
    const isEmpty = res.status === 404
      || (res.ok && ((await res.json()) as { commits?: unknown[] }).commits?.length === 0);
    if (isEmpty) await this.roomLoaded(roomId);
  }

  /** The history of the room is shown: bring back what was not committed. Once per room. */
  async roomLoaded(roomId: string): Promise<void> {
    if (this.ready.has(roomId) || this.restoring.has(roomId)) return;
    this.restoring.add(roomId);
    try {
      await this.restore(roomId);
      this.ready.add(roomId);
    } catch (err) {
      logger.warn({ err }, 'drafts: could not restore');
    } finally {
      this.restoring.delete(roomId);
      // Drawn while the room was loading: keep that now.
      if (this.ctx.canvas.isDirty && this.current === null) this.changed();
    }
  }

  /** The room has been deleted: stop keeping what is on screen. */
  forget(roomId: string): void {
    this.deleted.add(roomId);
    this.cancelTimers();
    this.isPending = false;
    this.current = null;
    this.setUnsafe(false);
    this.notify(null);
  }

  noteRemoteDrawing(): void {
    this.remoteDrawings++;
  }

  changed(): void {
    this.changedAt = Date.now();
    this.isPending = true;
    clearTimeout(this.quietTimer);
    this.quietTimer = setTimeout(this.flushNow, SAVE_AFTER_MS);
    this.latestTimer ??= setTimeout(this.flushNow, SAVE_AT_LATEST_MS);
  }

  /** The changes made on `branch` are committed, or given up on purpose. */
  async saved(branch = this.ctx.git.HEAD): Promise<void> {
    this.cancelTimers();
    this.isPending = false;
    this.setUnsafe(false);
    this.notify(null);
    const draft = this.current;
    if (draft?.branch !== branch || draft.roomId !== this.ctx.ws.room) return;
    this.current = null;
    await removeDraft(draft, this.changedAt || draft.savedAt);
  }

  private readonly onVisibility = (): void => {
    if (document.visibilityState === 'hidden') this.flushOnLeaving();
  };

  private readonly flushOnLeaving = (): void => {
    void this.flush(Date.now() - this.changedAt <= SAVE_AT_LATEST_MS);
  };

  private readonly flushNow = (): void => {
    void this.flush();
  };

  private readonly warn = (event: BeforeUnloadEvent): void => {
    if (this.ctx.canvas.isDirty) event.preventDefault();
  };

  private cancelTimers(): void {
    clearTimeout(this.quietTimer);
    clearTimeout(this.latestTimer);
    this.latestTimer = undefined;
  }

  /** Only when the drawing cannot be kept does leaving the page ask first. */
  private setUnsafe(isUnsafe: boolean): void {
    if (isUnsafe === this.isUnsafe) return;
    this.isUnsafe = isUnsafe;
    if (isUnsafe) window.addEventListener('beforeunload', this.warn);
    else window.removeEventListener('beforeunload', this.warn);
  }

  /** The commit on screen; null for the client's own beginning, which is random on every load. */
  private headSha(): string | null {
    const { git } = this.ctx;
    const sha = git.currentSHA();
    return sha && !isOwnBeginning(git.commits[sha]) ? sha : null;
  }

  private async flush(isLeaving = false): Promise<void> {
    this.cancelTimers();
    const { canvas, collab, git, ws } = this.ctx;
    if (!this.isPending || !canvas.isDirty || collab.myRole === 'VIEWER') return;
    const roomId = ws.room;
    if (this.deleted.has(roomId)) return;
    // Before the stored draft has been dealt with, writing would replace it.
    if (!this.ready.has(roomId)) { this.setUnsafe(true); return; }
    const changedAt = this.changedAt;
    const data = canvas.getCanvasData();
    const draft: Draft = { roomId, branch: git.HEAD, baseSha: this.headSha(), canvas: data, savedAt: changedAt };
    const base = git.commits[git.currentSHA() ?? '']?.canvas;
    if (base && fingerprint(base) === fingerprint(data)) {
      this.isPending = false;
      await removeDraft(draft);
      return;
    }
    if (data.length > MAX_DRAWING_LENGTH) { this.setUnsafe(true); return; }
    this.current = draft;
    const isKept = await putDraft(draft, isLeaving);
    // Until the write is done, leaving the page writes once more.
    if (this.changedAt === changedAt) this.isPending = false;
    this.setUnsafe(!isKept);
  }

  private async restore(roomId: string): Promise<void> {
    const { canvas, collab, git } = this.ctx;
    if (collab.myRole === 'VIEWER') return;
    const remoteBefore = this.remoteDrawings;
    const drafts = await getDrafts(roomId);
    await canvas.whenLoaded();
    const onBranch = drafts.filter((draft) => draft.branch === git.HEAD);
    const draft = onBranch.find((entry) => !entry.setAside);
    if (!draft) {
      if (onBranch[0]) this.offerFile(onBranch[0]);
      return;
    }
    // Somebody already drew here: that is newer than the draft.
    if (canvas.isDirty || remoteBefore > 0 || this.remoteDrawings !== remoteBefore) {
      this.offerFile(await setDraftAside(draft));
      return;
    }
    const restored = this.fitted(draft);
    if (restored === null) {
      this.offerFile(await setDraftAside(draft));
      return;
    }
    const head = git.commits[git.currentSHA() ?? '']?.canvas;
    if (head && fingerprint(head) === fingerprint(restored)) {
      await removeDraft(draft);
      return;
    }
    canvas.loadCanvasData(restored);
    await canvas.whenLoaded();
    canvas.markDirty();
    // It keeps its time: nothing new has been drawn, so nothing newer in another tab is replaced.
    this.cancelTimers();
    this.isPending = false;
    this.changedAt = draft.savedAt;
    this.current = draft;
    this.offer('restored', draft);
  }

  /** The draft as it applies to the version on screen, or null when it does not. */
  private fitted(draft: Draft): string | null {
    const { git } = this.ctx;
    try {
      migrateCanvasJson(draft.canvas);
    } catch {
      return null;
    }
    if (draft.baseSha === this.headSha()) return draft.canvas;
    const base = draft.baseSha === null ? undefined : git.commits[draft.baseSha]?.canvas;
    const head = git.commits[git.currentSHA() ?? '']?.canvas;
    if (!base || !head) return null;
    let merged: string | null = null;
    const paper = { isDirty: true, getCanvasData: () => draft.canvas, loadCanvasData: (data: string) => { merged = data; } };
    return showNewerVersion(paper, base, head) ? merged : null;
  }

  private offerFile(draft: Draft): void {
    this.offer('conflict', draft);
  }

  private offer(kind: DraftNotice['kind'], draft: Draft): void {
    this.notify({
      kind,
      savedAt: draft.savedAt,
      commit: () => this.openCommit(),
      saveFile: () => saveDrawingFile(draft.canvas, `unsaved-${new Date(draft.savedAt).toISOString().slice(0, 10)}`),
      discard: (question, label) => this.confirm(question, label, (isConfirmed) => {
        if (isConfirmed) void this.discard(kind, draft);
      }),
      close: () => this.notify(null),
    });
  }

  private async discard(kind: DraftNotice['kind'], draft: Draft): Promise<void> {
    if (kind === 'conflict') {
      this.notify(null);
      await removeDraft(draft);
      return;
    }
    const { canvas, git } = this.ctx;
    const head = git.commits[git.currentSHA() ?? '']?.canvas;
    if (head) canvas.loadCanvasData(head);
    canvas.clearDirty();
    await this.saved();
  }

  private notify(notice: DraftNotice | null): void {
    document.dispatchEvent(new CustomEvent(DRAFT_NOTICE, { detail: notice }));
  }
}
