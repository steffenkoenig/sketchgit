/**
 * comparisonPictures – draws two versions of a drawing, the same section of both, and marks what is
 * different.
 */
import { StaticCanvas, type FabricObject } from 'fabric';
import { migrateCanvasJson } from '../git/canvasSchemaMigrations';
import type { DrawingChanges } from '../git/compareDrawings';
import { backgroundForTheme, isHexColor } from './canvasBackground';
import { viewportThatShows } from './fitView';

const SIZE = { width: 640, height: 440 };
/** Twice as many pixels, so that the pictures are sharp on a phone or a high-resolution screen. */
const PIXEL_RATIO = 2;
const GAP = 6;
const LINE_WIDTH = 3;

/** Every kind has its own line, because not everybody can tell the colours apart. */
export const MARKS = {
  added: { color: '#16a34a', dash: [] },
  changed: { color: '#d97706', dash: [12, 6] },
  removed: { color: '#e11d48', dash: [3, 5] },
} as const;

type Kind = keyof typeof MARKS;
type Box = { left: number; top: number; width: number; height: number };

const idOf = (obj: FabricObject) => (obj as FabricObject & { _id?: string })._id;

async function load(json: string): Promise<StaticCanvas> {
  const canvas = new StaticCanvas(document.createElement('canvas'), {
    ...SIZE, enableRetinaScaling: false, renderOnAddRemove: false,
  });
  await canvas.loadFromJSON(migrateCanvasJson(json));
  if (!isHexColor(canvas.backgroundColor)) canvas.backgroundColor = backgroundForTheme();
  return canvas;
}

/** The section that shows everything that is in one of the two versions. */
function sectionOf(objects: FabricObject[]): Box {
  if (objects.length === 0) return { left: 0, top: 0, ...SIZE };
  const boxes = objects.map((obj) => obj.getBoundingRect());
  const left = Math.min(...boxes.map((box) => box.left));
  const top = Math.min(...boxes.map((box) => box.top));
  const right = Math.max(...boxes.map((box) => box.left + box.width));
  const bottom = Math.max(...boxes.map((box) => box.top + box.height));
  return { left, top, width: right - left, height: bottom - top };
}

function draw(canvas: StaticCanvas, section: Box, kinds: Map<string, Kind>): string {
  const [zoom, , , , x, y] = viewportThatShows(section, SIZE, 0);
  canvas.setViewportTransform([zoom, 0, 0, zoom, x, y]);
  const element = canvas.toCanvasElement(PIXEL_RATIO);
  const context = element.getContext('2d');
  if (!context) return '';
  context.setTransform(PIXEL_RATIO, 0, 0, PIXEL_RATIO, 0, 0);
  context.lineWidth = LINE_WIDTH;
  for (const obj of canvas.getObjects()) {
    const kind = kinds.get(idOf(obj) ?? '');
    if (!kind) continue;
    const box = obj.getBoundingRect();
    context.strokeStyle = MARKS[kind].color;
    context.setLineDash([...MARKS[kind].dash]);
    context.strokeRect(
      box.left * zoom + x - GAP, box.top * zoom + y - GAP,
      box.width * zoom + 2 * GAP, box.height * zoom + 2 * GAP,
    );
  }
  return element.toDataURL('image/png');
}

/** Both versions as data URLs. */
export async function drawComparison(
  before: string, after: string, changes: DrawingChanges,
): Promise<{ before: string; after: string }> {
  const [older, newer] = await Promise.all([load(before), load(after)]);
  try {
    const section = sectionOf([...older.getObjects(), ...newer.getObjects()]);
    const mark = (ids: string[], kind: Kind) => ids.map((id): [string, Kind] => [id, kind]);
    const changed = mark(changes.changed, 'changed');
    return {
      before: draw(older, section, new Map([...changed, ...mark(changes.removed, 'removed')])),
      after: draw(newer, section, new Map([...changed, ...mark(changes.added, 'added')])),
    };
  } finally {
    void older.dispose();
    void newer.dispose();
  }
}
