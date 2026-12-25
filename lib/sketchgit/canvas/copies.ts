/**
 * copies – turns saved objects into new ones that can be added to a drawing, and reads objects from
 * the clipboard. Pure: no DOM, no Fabric.
 */
import { ensureObjId } from '../git/objectIdTracker';

type Json = Record<string, unknown>;

export interface Point { x: number; y: number }
export interface Box { left: number; top: number; width: number; height: number }
export interface CopiedObjects { objects: Json[]; bounds?: Box }

/** Own type, so that pasting into another program does not insert JSON. */
export const CLIPBOARD_TYPE = 'application/x-sketchgit';
/** Copies are placed a little beside the original, so that they do not hide it. */
export const COPY_OFFSET = 24;

const MAX_CLIPBOARD_LENGTH = 5_000_000;
const MAX_OBJECTS = 2_000;

const isJson = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Properties with a position on the canvas. Connectors store their end points besides left and top. */
const X_PROPERTIES = ['left', '_x1', '_x2', '_gcx'];
const Y_PROPERTIES = ['top', '_y1', '_y2', '_gcy'];
const X_IN_GEOMETRY = ['left', 'cx', 'x1', 'x2'];
const Y_IN_GEOMETRY = ['top', 'cy', 'y1', 'y2'];

function shift(target: Json, keys: string[], by: number): void {
  for (const key of keys) if (typeof target[key] === 'number') target[key] += by;
}

/** `_origGeom` describes a hand-drawn shape as JSON text, with its own absolute position. */
function moveGeometry(text: unknown, by: Point): unknown {
  if (typeof text !== 'string') return text;
  try {
    const geometry: unknown = JSON.parse(text);
    if (!isJson(geometry)) return text;
    shift(geometry, X_IN_GEOMETRY, by.x);
    shift(geometry, Y_IN_GEOMETRY, by.y);
    return JSON.stringify(geometry);
  } catch {
    return text;
  }
}

function giveNewIds(object: Json, newIds: Map<string, string>): void {
  const oldId = object._id;
  delete object._id;
  const id = ensureObjId(object);
  if (typeof oldId === 'string') newIds.set(oldId, id);
  if (Array.isArray(object.objects)) for (const child of object.objects) if (isJson(child)) giveNewIds(child, newIds);
}

/** A copied connector follows the copies of its shapes. It must not follow the originals. */
function attachToCopies(object: Json, newIds: Map<string, string>): void {
  for (const end of ['_attachedFrom', '_attachedTo']) {
    if (object[end] === undefined) continue;
    const id = newIds.get(String(object[end]));
    if (id) {
      object[end] = id;
    } else {
      for (const key of [end, `${end}AnchorX`, `${end}AnchorY`]) delete object[key];
    }
  }
  if (Array.isArray(object.objects)) for (const child of object.objects) if (isJson(child)) attachToCopies(child, newIds);
}

/** New objects like the given ones, moved by `by`. The given ones are not changed. */
export function copiesOf(objects: Json[], by: Point): Json[] {
  const copies = structuredClone(objects);
  const newIds = new Map<string, string>();
  for (const copy of copies) giveNewIds(copy, newIds);
  for (const copy of copies) {
    attachToCopies(copy, newIds);
    // The position of the members of a group is relative to the group.
    shift(copy, X_PROPERTIES, by.x);
    shift(copy, Y_PROPERTIES, by.y);
    if (copy._origGeom !== undefined) copy._origGeom = moveGeometry(copy._origGeom, by);
  }
  return copies;
}

/** How far to move pasted objects: a little to the side, or into view when that is off the screen. */
export function pasteOffset(bounds: Box | undefined, view: Box, count: number): Point {
  const beside = { x: COPY_OFFSET * count, y: COPY_OFFSET * count };
  if (!bounds) return beside;
  const left = bounds.left + beside.x;
  const top = bounds.top + beside.y;
  const isInView = left < view.left + view.width && left + bounds.width > view.left
    && top < view.top + view.height && top + bounds.height > view.top;
  if (isInView) return beside;
  return {
    x: view.left + (view.width - bounds.width) / 2 - bounds.left,
    y: view.top + (view.height - bounds.height) / 2 - bounds.top,
  };
}

/** Any website can fill the clipboard: an image must not be loaded from an address found there. */
function removeForeignImages(value: unknown): void {
  if (Array.isArray(value)) {
    value.forEach(removeForeignImages);
  } else if (isJson(value)) {
    for (const key of ['src', 'source']) {
      if (value[key] !== undefined && !String(value[key]).startsWith('data:image/')) delete value[key];
    }
    Object.values(value).forEach(removeForeignImages);
  }
}

function readBounds(value: unknown): Box | undefined {
  if (!isJson(value)) return undefined;
  const { left, top, width, height } = value;
  const isBox = [left, top, width, height].every((side) => Number.isFinite(side));
  return isBox ? ({ left, top, width, height } as Box) : undefined;
}

/** The objects in the clipboard, or null when there is something else in it. */
export function readCopiedObjects(text: string): CopiedObjects | null {
  if (!text || text.length > MAX_CLIPBOARD_LENGTH) return null;
  let content: unknown;
  try {
    content = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isJson(content) || !Array.isArray(content.objects)) return null;
  const objects = content.objects.filter((object): object is Json => isJson(object) && typeof object.type === 'string');
  if (objects.length === 0 || objects.length > MAX_OBJECTS) return null;
  removeForeignImages(objects);
  return { objects, bounds: readBounds(content.bounds) };
}
