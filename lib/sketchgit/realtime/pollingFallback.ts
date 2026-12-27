/**
 * PollingFallback – receives a room's commits via REST while there is no
 * WebSocket connection: on a host that cannot provide one (e.g. Vercel), or
 * after the connection was lost.
 *
 * It dispatches the same messages the WebSocket server would send. Commits are
 * always sent via REST, so saving works with and without it. Live cursors, draw
 * sync and presenter mode remain unavailable while polling is active.
 */

import { WsMessage } from '../types';
import { logger } from '../logger';
import { COMMENTS_CHANGED } from '../comments';

/** How often to check for new commits from peers (milliseconds). */
export const POLL_INTERVAL_MS = 10_000;
/** How often to look for new comments. */
const COMMENTS_INTERVAL_MS = 30_000;

/** Commit shape returned by GET /api/rooms/[roomId]/commits?canvas=true */
export interface PolledCommit {
  sha: string;
  parent: string | null;
  parents: string[];
  branch: string;
  message: string;
  ts: number;
  canvas: string;
  isMerge: boolean;
}

interface PolledState {
  commits: PolledCommit[];
  branches?: Record<string, string>;
  HEAD?: string;
  detached?: string | null;
}

export interface PollingOptions {
  /** True when the client already has this commit. */
  isKnown: (sha: string) => boolean;
  /** True when going from one commit to the other takes the client's branch back to an earlier version. */
  isRollback: (branch: string, from: string, to: string) => boolean;
  /** Load the whole room first, for a client that has not received it yet. */
  loadRoom: boolean;
  /** The server refuses access. Polling has stopped. */
  onDenied?: (reason: string) => void;
}

/** The reasons as the socket names them. */
const DENIAL_REASONS: Record<string, string> = {
  ROOM_PASSWORD_REQUIRED: 'PASSWORD_REQUIRED', UNAUTHENTICATED: 'PRIVATE_ROOM', ROOM_DELETED: 'ROOM_DELETED',
};

/** Answer of a request: the data, or null when there is nothing (new). */
type Answer<T> = T | null;

export class PollingFallback {
  private intervalId: ReturnType<typeof setInterval> | null = null;
  private commentsIntervalId: ReturnType<typeof setInterval> | null = null;
  private active = false;
  private polling = false;
  private needsRoom = false;
  private options: PollingOptions = { isKnown: () => false, isRollback: () => false, loadRoom: false };
  /** The branches as the server had them last time. */
  private branches: Record<string, string> = {};

  /**
   * @param roomId    – room to poll (must match the WsClient roomId)
   * @param onMessage – callback to receive synthetic WsMessage objects
   */
  constructor(
    private readonly roomId: string,
    private readonly onMessage: (msg: WsMessage) => void,
  ) {}

  start(options: PollingOptions): void {
    if (this.active) return;
    this.options = options;
    this.needsRoom = options.loadRoom;
    this.active = true;
    // Run an immediate poll so the UI is up-to-date right away.
    void this._poll();
    this.intervalId = setInterval(() => {
      if (!document.hidden) void this._poll();
    }, POLL_INTERVAL_MS);
    this.commentsIntervalId = setInterval(() => {
      if (!document.hidden) document.dispatchEvent(new CustomEvent(COMMENTS_CHANGED));
    }, COMMENTS_INTERVAL_MS);
  }

  /** Stop polling. Safe to call multiple times. */
  stop(): void {
    if (this.intervalId !== null) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }
    if (this.commentsIntervalId !== null) clearInterval(this.commentsIntervalId);
    this.commentsIntervalId = null;
    this.active = false;
  }

  isActive(): boolean {
    return this.active;
  }

  // ─── Internal ──────────────────────────────────────────────────────────────

  private async _poll(): Promise<void> {
    // A slow answer must not be overtaken by the next one.
    if (!this.active || this.polling) return;
    this.polling = true;
    try {
      if (this.needsRoom) await this._loadRoom();
      else await this._loadNewCommits();
    } catch (err) {
      logger.warn(
        { error: err instanceof Error ? err.message : String(err) },
        '[PollingFallback] Error polling commits',
      );
    } finally {
      this.polling = false;
    }
  }

  private async _loadRoom(): Promise<void> {
    const state = await this._get<PolledState>('take=50&canvas=true');
    if (!state) return;
    this.needsRoom = false;
    if (state.commits.length === 0) return;
    this.branches = state.branches ?? {};
    this.onMessage({
      type: 'fullsync',
      commits: Object.fromEntries(state.commits.map((commit) => [commit.sha, commit])),
      branches: state.branches ?? {},
      HEAD: state.HEAD,
      detached: state.detached ?? null,
    });
  }

  private async _loadNewCommits(): Promise<void> {
    // The drawings are large, so ask for them only when there is something new.
    const list = await this._get<{ commits: { sha: string }[]; branches?: Record<string, string> }>('take=50');
    if (!list) return;
    this._dispatchBranchChanges(list.branches ?? {});
    if (list.commits.every(({ sha }) => this.options.isKnown(sha))) return;
    const state = await this._get<PolledState>('take=50&canvas=true');
    for (const { sha, ...commit } of state?.commits ?? []) {
      if (!this.options.isKnown(sha)) this.onMessage({ type: 'commit', sha, commit });
    }
  }

  /** A branch that points to an earlier commit than last time has been rolled back, a missing one deleted. */
  private _dispatchBranchChanges(branches: Record<string, string>): void {
    for (const [branch, headSha] of Object.entries(branches)) {
      const last = this.branches[branch];
      if (last !== undefined && last !== headSha && this.options.isRollback(branch, last, headSha)) {
        this.onMessage({ type: 'branch-update', branch, headSha, isRollback: true });
      }
    }
    for (const [branch, headSha] of Object.entries(this.branches)) {
      if (!(branch in branches)) this.onMessage({ type: 'branch-update', branch, headSha, isDeleted: true });
    }
    this.branches = branches;
  }

  private async _get<T>(query: string): Promise<Answer<T>> {
    const res = await fetch(`/api/rooms/${encodeURIComponent(this.roomId)}/commits?${query}`);
    // stop() may have been called in the meantime, e.g. because of a room switch.
    if (!this.active) return null;
    if (res.ok) return (await res.json()) as T;
    // A room exists on the server from its first commit on.
    if (res.status === 404) {
      this.needsRoom = false;
      return null;
    }
    logger.warn({ status: res.status }, '[PollingFallback] Failed to poll commits');
    if (res.status === 401 || res.status === 403 || res.status === 410) {
      this.stop();
      const body = (await res.json().catch(() => null)) as { code?: string } | null;
      this.options.onDenied?.(DENIAL_REASONS[body?.code ?? ''] ?? 'NOT_A_MEMBER');
    }
    return null;
  }
}
