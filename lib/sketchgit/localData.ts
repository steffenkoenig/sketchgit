/**
 * Everything this browser keeps about the person: unsaved drawings, the offline queue and the stored
 * name, colour and last room. Removed on sign-out and account deletion, so the next person on a shared computer does
 * not find it. Await it before signing out: the redirect would cut the deletion off.
 */
import { clearDrafts } from './offline/drafts';
import { clearAllActions } from './offline/offlineDb';
import { clearPreferences } from './userPreferences';

export async function clearLocalData(): Promise<void> {
  clearPreferences();
  await Promise.all([clearAllActions(), clearDrafts()]);
}
