type Size = { width: number; height: number };
type Rect = Size & { left: number; top: number };
type Viewport = [number, number, number, number, number, number];

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 10;

/** Free space around the drawing, so that the toolbar does not cover it. */
const MARGIN = 80;
/** On a small screen the margin takes at most this share of each side. */
const MAX_MARGIN_SHARE = 0.15;

export function clampZoom(zoom: number): number {
  return Math.min(Math.max(zoom, MIN_ZOOM), MAX_ZOOM);
}

/**
 * Viewport that shows the whole of `content` in the middle of a canvas of size `canvas`.
 * Small drawings are centred at 100 %, they are not enlarged.
 * @param minZoom 0 for a picture nobody has to work in: it shows even the largest drawing as a whole
 */
export function viewportThatShows(content: Rect, canvas: Size, minZoom = MIN_ZOOM): Viewport {
  const inner = (length: number) => length - 2 * Math.min(MARGIN, length * MAX_MARGIN_SHARE);
  const zoom = Math.max(minZoom, Math.min(
    inner(canvas.width) / Math.max(content.width, 1),
    inner(canvas.height) / Math.max(content.height, 1),
    1,
  ));
  return [
    zoom, 0, 0, zoom,
    canvas.width / 2 - (content.left + content.width / 2) * zoom,
    canvas.height / 2 - (content.top + content.height / 2) * zoom,
  ];
}
