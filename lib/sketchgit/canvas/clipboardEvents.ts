/**
 * clipboardEvents – copy, cut and paste of objects. It uses the browser's own events, so the menu of
 * the browser works as well as the keys, no permission is needed, and objects can be pasted into
 * another room.
 */
import { isImage } from './images';
import { CLIPBOARD_TYPE, pasteOffset, readCopiedObjects, type Box, type CopiedObjects, type Point } from './copies';

export interface ClipboardCanvas {
  /** The selected objects, or null when nothing is selected. */
  copySelection(): CopiedObjects | null;
  deleteSelection(): void;
  addCopies(objects: Record<string, unknown>[], by: Point): Promise<void>;
  insertImages(files: File[]): Promise<void>;
  /** The visible part of the canvas. */
  getView(): Box;
}

/** True when the event belongs to a text field, a dialog or marked text on the page. */
function isForPage(event: ClipboardEvent): boolean {
  const target = event.target instanceof Element ? event.target : null;
  if (target?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return true;
  return event.type !== 'paste' && !!window.getSelection()?.toString();
}

/** True for somebody who may look at this room, but not change it. */
export const isViewer = () => document.body.classList.contains('role-viewer');

/** @returns a function that removes the listeners */
export function listenToClipboard(canvas: ClipboardCanvas): () => void {
  let lastText = '';
  let pasteCount = 0;

  const onCopy = (event: ClipboardEvent) => {
    if (!event.clipboardData || isForPage(event)) return;
    const isCut = event.type === 'cut';
    if (isCut && isViewer()) return;
    const copied = canvas.copySelection();
    if (!copied) return;
    lastText = JSON.stringify(copied);
    // What was cut comes back in the same place, a copy beside its original.
    pasteCount = isCut ? 0 : 1;
    event.clipboardData.setData(CLIPBOARD_TYPE, lastText);
    event.preventDefault();
    if (isCut) canvas.deleteSelection();
  };

  const onPaste = (event: ClipboardEvent) => {
    if (!event.clipboardData || isForPage(event) || isViewer()) return;
    const images = [...event.clipboardData.files].filter(isImage);
    if (images.length > 0) {
      event.preventDefault();
      void canvas.insertImages(images);
      return;
    }
    const text = event.clipboardData.getData(CLIPBOARD_TYPE);
    const copied = readCopiedObjects(text);
    if (!copied) return;
    event.preventDefault();
    if (text !== lastText) {
      // Copied in another tab
      lastText = text;
      pasteCount = 0;
    }
    void canvas.addCopies(copied.objects, pasteOffset(copied.bounds, canvas.getView(), pasteCount));
    pasteCount += 1;
  };

  document.addEventListener('copy', onCopy);
  document.addEventListener('cut', onCopy);
  document.addEventListener('paste', onPaste);
  return () => {
    document.removeEventListener('copy', onCopy);
    document.removeEventListener('cut', onCopy);
    document.removeEventListener('paste', onPaste);
  };
}
