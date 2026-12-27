import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import { clearDrafts, getDrafts, pruneDrafts, putDraft, removeDraft, removeRoomDrafts, setDraftAside } from './drafts';
import type { Draft } from './drafts';

const NOW = 1_700_000_000_000;
const DAY = 24 * 60 * 60 * 1000;
const draft = (roomId: string, savedAt = NOW, canvas = 'c', branch = 'main'): Draft =>
  ({ roomId, branch, baseSha: null, canvas, savedAt });

describe('drafts', () => {
  it('keeps one draft per room and branch, and an older tab does not replace a newer one', async () => {
    expect(await putDraft(draft('r', NOW, 'newer'))).toBe(true);
    await putDraft(draft('r', NOW - 1, 'older'));
    await putDraft(draft('r', NOW - 1, 'side', 'feature'));
    expect((await getDrafts('r')).map((entry) => entry.canvas)).toEqual(['newer', 'side']);

    await removeDraft(draft('r', NOW - 1));
    expect(await getDrafts('r')).toHaveLength(2);
    await removeRoomDrafts('r');
    expect(await getDrafts('r')).toEqual([]);
  });

  it('sets a draft aside so that further drawing does not replace it', async () => {
    await putDraft(draft('aside', NOW, 'kept'));
    await setDraftAside(draft('aside', NOW, 'kept'));
    await putDraft(draft('aside', NOW + 1, 'next'));
    expect((await getDrafts('aside')).map((entry) => [entry.canvas, !!entry.setAside]))
      .toEqual([['next', false], ['kept', true]]);
    await removeRoomDrafts('aside');
  });

  it('drops drafts older than 30 days and keeps at most ten', async () => {
    await putDraft(draft('old', NOW - 31 * DAY));
    for (let index = 0; index < 12; index++) await putDraft(draft(`room-${index}`, NOW - index));
    await pruneDrafts(NOW);
    expect((await getDrafts()).map((entry) => entry.roomId))
      .toEqual(Array.from({ length: 10 }, (_, index) => `room-${index}`));
  });

  it('takes over the copy a closed page left behind', async () => {
    const spares: Record<string, string> = {};
    const storage = Object.create({
      getItem: (key: string) => spares[key] ?? null,
      removeItem: (key: string) => { delete spares[key]; delete storage[key]; },
    }) as Record<string, string>;
    const key = 'sketchgit_draft_spare:x';
    spares[key] = storage[key] = JSON.stringify(draft('closed'));
    vi.stubGlobal('localStorage', storage);

    expect((await getDrafts('closed')).map((entry) => entry.canvas)).toEqual(['c']);
    expect(spares).toEqual({});
    vi.unstubAllGlobals();
    await removeRoomDrafts('closed');
  });

  it('writes nothing any more after sign-out', async () => {
    await clearDrafts();
    expect(await putDraft(draft('late'))).toBe(false);
    expect(await getDrafts()).toEqual([]);
  });
});
