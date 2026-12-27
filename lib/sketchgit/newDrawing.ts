/** `/?new=1` starts a new drawing instead of going back to the last one. */

export const NEW_DRAWING_URL = '/?new=1';

/** True when the address asks for a new drawing. A `room` in the address wins. */
export function isNewDrawingAddress(): boolean {
  const params = new URLSearchParams(window.location.search);
  return params.has('new') && !params.get('room');
}

/** Put the room in the address at once, so that a reload stays in it. */
export function settleNewDrawingAddress(roomId: string): void {
  const url = new URL(window.location.href);
  if (!url.searchParams.has('new')) return;
  if (!url.searchParams.get('room')) url.searchParams.delete('branch');
  url.searchParams.delete('new');
  url.searchParams.set('room', roomId);
  window.history.replaceState({}, '', url.toString());
}

/** A full load: the canvas is not set up again by a client-side navigation. */
export function openNewDrawing(): void {
  window.location.assign(NEW_DRAWING_URL);
}
