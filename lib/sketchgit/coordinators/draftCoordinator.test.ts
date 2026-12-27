/** @vitest-environment jsdom */
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppContext } from './appContext';
import { DraftCoordinator, SAVE_AFTER_MS } from './draftCoordinator';
import { GitModel } from '../git/gitModel';
import { DRAFT_NOTICE, type DraftNotice } from '../draftNotice';
import { getDrafts, putDraft, removeRoomDrafts, type Draft } from '../offline/drafts';

const drawing = (...ids: string[]) => JSON.stringify({ objects: ids.map((id) => ({ _id: id, type: 'rect' })) });
const idsOf = (json: string) => (JSON.parse(json) as { objects: { _id: string }[] }).objects.map((o) => o._id).sort();

let notice: DraftNotice | null;
const listen = (event: Event) => { notice = (event as CustomEvent<DraftNotice | null>).detail; };

/** A page that shows the room, whose branch main has the commits `one` and then `two`. */
function openPage(commits: number = 2, role = 'EDITOR') {
  const git = new GitModel(() => {});
  git.init(drawing());
  if (commits > 0) {
    git.commits.one = { ...git.commits[git.currentSHA()!], sha: 'one', parent: 'x', canvas: drawing('a') };
    git.branches.main = 'one';
  }
  if (commits > 1) {
    git.commits.two = { ...git.commits.one, sha: 'two', parent: 'one', canvas: drawing('a', 'b') };
    git.branches.main = 'two';
  }
  const canvas = {
    data: git.commits[git.currentSHA()!].canvas,
    isDirty: false,
    getCanvasData: () => canvas.data,
    loadCanvasData: (data: string) => { canvas.data = data; },
    whenLoaded: () => Promise.resolve(),
    clearDirty: () => { canvas.isDirty = false; },
    markDirty: () => { canvas.isDirty = true; coordinator.changed(); },
    draw: (data: string) => { canvas.data = data; canvas.markDirty(); },
  };
  const ctx = { git, canvas, collab: { myRole: role }, ws: { room: 'room' } } as unknown as AppContext;
  const coordinator = new DraftCoordinator(ctx, (_message, _label, answer) => answer(true), () => {});
  return { coordinator, canvas, git };
}

const stored = (fields: Partial<Draft> = {}): Draft =>
  ({ roomId: 'room', branch: 'main', baseSha: 'two', canvas: drawing('a', 'b', 'mine'), savedAt: 1000, ...fields });
const flush = async () => { await vi.advanceTimersByTimeAsync(SAVE_AFTER_MS); await vi.waitFor(() => {}); };
const settle = () => new Promise((resolve) => setImmediate(resolve));

beforeEach(() => { notice = null; document.addEventListener(DRAFT_NOTICE, listen); });
afterEach(async () => {
  document.removeEventListener(DRAFT_NOTICE, listen);
  vi.useRealTimers();
  await removeRoomDrafts('room');
});

describe('DraftCoordinator: restore', () => {
  it('leaves a canvas alone on which somebody already drew, and offers the draft as a file', async () => {
    await putDraft(stored());
    const { coordinator, canvas } = openPage();
    canvas.data = drawing('new');
    canvas.isDirty = true;
    await coordinator.roomLoaded('room');
    expect(idsOf(canvas.data)).toEqual(['new']);
    expect(notice?.kind).toBe('conflict');
    expect((await getDrafts('room')).find((draft) => draft.setAside)?.canvas).toBe(stored().canvas);
  });

  it('keeps the draft of another branch without showing it', async () => {
    await putDraft(stored({ branch: 'feature' }));
    const { coordinator, canvas } = openPage();
    await coordinator.roomLoaded('room');
    expect(idsOf(canvas.data)).toEqual(['a', 'b']);
    expect(notice).toBeNull();
    expect(await getDrafts('room')).toHaveLength(1);
  });

  it('brings back a draft of the current head without giving it a newer time', async () => {
    await putDraft(stored());
    const { coordinator, canvas } = openPage();
    await coordinator.roomLoaded('room');
    expect(idsOf(canvas.data)).toEqual(['a', 'b', 'mine']);
    expect(canvas.isDirty).toBe(true);
    expect(notice?.kind).toBe('restored');
    expect((await getDrafts('room'))[0].savedAt).toBe(1000);
  });

  it('combines a draft of an earlier commit with the newer version', async () => {
    await putDraft(stored({ baseSha: 'one', canvas: drawing('a', 'mine') }));
    const { coordinator, canvas } = openPage();
    await coordinator.roomLoaded('room');
    expect(idsOf(canvas.data)).toEqual(['a', 'b', 'mine']);
    expect(notice?.kind).toBe('restored');
  });

  it('offers a draft of an unknown commit as a file and shows the head', async () => {
    await putDraft(stored({ baseSha: 'gone' }));
    const { coordinator, canvas } = openPage();
    await coordinator.roomLoaded('room');
    expect(idsOf(canvas.data)).toEqual(['a', 'b']);
    expect(notice?.kind).toBe('conflict');
  });

  it('brings back a draft of a room without commits, and gives a viewer nothing', async () => {
    await putDraft(stored({ baseSha: null, canvas: drawing('mine') }));
    const viewer = openPage(0, 'VIEWER');
    await viewer.coordinator.roomLoaded('room');
    expect(idsOf(viewer.canvas.data)).toEqual([]);
    const { coordinator, canvas } = openPage(0);
    await coordinator.roomLoaded('room');
    expect(idsOf(canvas.data)).toEqual(['mine']);
  });
});

describe('DraftCoordinator: keeping', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] }));

  it('writes after a pause and deletes after a commit', async () => {
    const { coordinator, canvas } = openPage();
    await coordinator.roomLoaded('room');
    canvas.draw(drawing('a', 'b', 'c'));
    await flush();
    await settle();
    expect((await getDrafts('room'))[0]).toMatchObject({ baseSha: 'two', branch: 'main' });
    canvas.clearDirty();
    await coordinator.saved();
    expect(await getDrafts('room')).toEqual([]);
  });

  it('writes nothing before the stored draft has been dealt with', async () => {
    await putDraft(stored());
    const { canvas } = openPage();
    canvas.draw(drawing('new'));
    await flush();
    await settle();
    expect((await getDrafts('room'))[0].canvas).toBe(stored().canvas);
  });

  it('does not replace or delete what another tab drew later', async () => {
    const first = openPage();
    const second = openPage();
    await first.coordinator.roomLoaded('room');
    await second.coordinator.roomLoaded('room');
    vi.setSystemTime(1000);
    first.canvas.draw(drawing('a', 'b', 'first'));
    vi.setSystemTime(2000);
    second.canvas.draw(drawing('a', 'b', 'second'));
    await flush();
    await settle();
    first.coordinator.stop();
    await settle();
    expect(idsOf((await getDrafts('room'))[0].canvas)).toContain('second');
    await first.coordinator.saved();
    expect(await getDrafts('room')).toHaveLength(1);
  });

  it('keeps nothing when the drawing equals its commit again, and discards on request', async () => {
    await putDraft(stored());
    const { coordinator, canvas } = openPage();
    await coordinator.roomLoaded('room');
    notice!.discard('?', 'Discard');
    await settle();
    await settle();
    expect(idsOf(canvas.data)).toEqual(['a', 'b']);
    expect(canvas.isDirty).toBe(false);
    expect(await getDrafts('room')).toEqual([]);
    expect(notice).toBeNull();
  });

  it('keeps nothing of a deleted room, also when the page is left', async () => {
    const { coordinator, canvas } = openPage();
    await coordinator.roomLoaded('room');
    canvas.draw(drawing('a', 'b', 'c'));
    coordinator.forget('room');
    await removeRoomDrafts('room');
    canvas.draw(drawing('a', 'b', 'c', 'd'));
    coordinator.stop();
    await flush();
    await settle();
    expect(await getDrafts('room')).toEqual([]);
  });
});
