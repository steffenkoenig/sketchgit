/**
 * drafts – what has been drawn but not committed yet, kept on this device so that closing the tab
 * loses nothing. One entry per room and branch, plus entries that were set aside because they no
 * longer fit (`setAside`). Without IndexedDB nothing is kept, and the caller is told so.
 *
 * Another tab may hold newer work: nothing here replaces or removes an entry that is newer than what
 * the caller knows about.
 */
import { logger } from '../logger';
import { DRAFTS_STORE, openDb } from './offlineDb';

export interface Draft {
  roomId: string;
  branch: string;
  /** The commit the drawing was started from; null while the room has none on the server. */
  baseSha: string | null;
  canvas: string;
  /** When the drawing was last changed. */
  savedAt: number;
  /** Set for an entry that no longer fits its branch and waits to be saved as a file or discarded. */
  setAside?: boolean;
}

const MAX_DRAFTS = 10;
const MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

/** Kept open: a write while the page is being closed has no time to open the database first. */
let connection: IDBDatabase | null = null;
/** After sign-out nothing is written any more, not even while the page is being left. */
let isClosedForGood = false;

export function draftKey({ roomId, branch, savedAt, setAside }: Draft): string {
  return JSON.stringify(setAside ? [roomId, branch, savedAt] : [roomId, branch]);
}

async function database(): Promise<IDBDatabase> {
  if (!connection) {
    connection = await openDb();
    connection.onversionchange = () => { connection?.close(); connection = null; };
  }
  return connection;
}

/** Runs `work` in one transaction. @returns false when the drafts could not be reached */
async function withStore(mode: IDBTransactionMode, work: (store: IDBObjectStore) => void): Promise<boolean> {
  if (typeof indexedDB === 'undefined') return false;
  try {
    const db = connection ?? await database();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(DRAFTS_STORE, mode);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
      work(tx.objectStore(DRAFTS_STORE));
    });
    return true;
  } catch (err) {
    logger.warn(`[drafts] ${String(err)}`);
    return false;
  }
}

/**
 * @param isLeaving – the page may be gone before a stored entry can be read, so the draft is written
 *   without looking. Only for a change made moments ago, which no other tab can have overtaken.
 * @returns false when the draft could not be kept
 */
export async function putDraft(draft: Draft, isLeaving = false): Promise<boolean> {
  if (isClosedForGood) return false;
  const key = draftKey(draft);
  return withStore('readwrite', (store) => {
    if (isLeaving) { store.put(draft, key); store.transaction.commit?.(); return; }
    const req = store.get(key);
    req.onsuccess = () => {
      const stored = req.result as Draft | undefined;
      if (!stored || stored.savedAt <= draft.savedAt) store.put(draft, key);
    };
  });
}

/** Every draft of a room, newest first. */
export async function getDrafts(roomId?: string): Promise<Draft[]> {
  let all: Draft[] = [];
  await withStore('readonly', (store) => {
    const req = store.getAll();
    req.onsuccess = () => { all = req.result as Draft[]; };
  });
  return all
    .filter((draft) => roomId === undefined || draft.roomId === roomId)
    .sort((a, b) => b.savedAt - a.savedAt);
}

/** Removes the entry unless it has been changed after `notAfter`. */
export async function removeDraft(draft: Draft, notAfter = draft.savedAt): Promise<void> {
  const key = draftKey(draft);
  await withStore('readwrite', (store) => {
    const req = store.get(key);
    req.onsuccess = () => {
      const stored = req.result as Draft | undefined;
      if (stored && stored.savedAt <= notAfter) store.delete(key);
    };
  });
}

/** Keeps the draft apart, so that further drawing on its branch does not replace it. */
export async function setDraftAside(draft: Draft): Promise<Draft> {
  if (draft.setAside) return draft;
  const aside = { ...draft, setAside: true };
  if (await putDraft(aside)) await removeDraft(draft);
  return aside;
}

export async function removeRoomDrafts(roomId: string): Promise<void> {
  for (const draft of await getDrafts(roomId)) await removeDraft(draft);
}

/** Drops drafts that are too old, and the oldest ones beyond the limit. */
export async function pruneDrafts(now = Date.now()): Promise<void> {
  const drafts = await getDrafts();
  for (const [index, draft] of drafts.entries()) {
    if (index >= MAX_DRAFTS || now - draft.savedAt > MAX_AGE_MS) await removeDraft(draft);
  }
}

/** For sign-out and account deletion. */
export async function clearDrafts(): Promise<void> {
  isClosedForGood = true;
  await withStore('readwrite', (store) => { store.clear(); });
}
