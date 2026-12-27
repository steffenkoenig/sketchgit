/**
 * Everything this browser keeps about the person: unsaved drawings, the offline queue and the stored
 * name, colour and last room. Removed on sign-out and account deletion, so the next person on a shared computer does
 * not find it. Await it before signing out: the redirect would cut the deletion off.
 */
import { clearDrafts, removeRoomDrafts } from './offline/drafts';
import { clearAllActions, removeRoomActions } from './offline/offlineDb';
import { clearPreferences, forgetLastRoom } from './userPreferences';

export async function clearLocalData(): Promise<void> {
  clearPreferences();
  await Promise.all([clearAllActions(), clearDrafts()]);
}

/** What this browser keeps about one drawing, after it has been deleted or left. */
export async function forgetRoom(roomId: string): Promise<void> {
  forgetLastRoom(roomId);
  await Promise.all([removeRoomActions(roomId), removeRoomDrafts(roomId)]);
}
