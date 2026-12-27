import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearLocalData } from './localData';
import { enqueueAction, getQueuedActions } from './offline/offlineDb';

describe('clearLocalData', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('removes the offline queue and the stored preferences', async () => {
    const removeItem = vi.fn();
    vi.stubGlobal('localStorage', { removeItem });
    await enqueueAction({ id: 'a', roomId: 'r', path: 'draw', body: {}, ts: 1 });

    await clearLocalData();

    expect(await getQueuedActions('r')).toEqual([]);
    expect(removeItem).toHaveBeenCalledWith('sketchgit_prefs');
  });
});
