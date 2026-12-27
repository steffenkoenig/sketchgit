/** The event on `document` with which the editor tells the page about an unsaved drawing. */
export const DRAFT_NOTICE = 'sketchgit:draftNotice';

export interface DraftNotice {
  /** "restored": it is on the canvas again. "conflict": it does not fit the current version. */
  kind: 'restored' | 'conflict';
  savedAt: number;
  commit(): void;
  saveFile(): void;
  discard(question: string, confirmLabel: string): void;
  close(): void;
}
