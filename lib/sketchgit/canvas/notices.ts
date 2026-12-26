/**
 * notices – what the canvas has to tell about inserting and saving. The canvas knows no languages,
 * so it names the message and the toolbar translates it (messages/*.json, "insertNotices").
 */
export const NOTICE_EVENT = 'sketchgit:notice';

export type NoticeKey =
  | 'saved' | 'inserted' | 'insertedSkipped'
  | 'broken' | 'newer' | 'tooBig' | 'tooMany' | 'empty' | 'full'
  | 'onlyFirstPictures' | 'pictureUnreadable' | 'pictureTooLarge' | 'pictureNoRoom' | 'pictureFailed';

export interface Notice {
  key: NoticeKey;
  isError: boolean;
  count?: number;
}

export function notify(key: NoticeKey, isError = false, count?: number): void {
  document.dispatchEvent(new CustomEvent<Notice>(NOTICE_EVENT, { detail: { key, isError, count } }));
}
