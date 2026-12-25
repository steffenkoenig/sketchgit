import { buildObjMap } from "./objectIdTracker";

export interface CanvasDelta {
  added: Record<string, unknown>[];
  modified: Record<string, unknown>[];
  removed: string[];
  /** All object ids from back to front, when the lists above do not lead to that order. */
  order?: string[];
  /** The background, when it changed. */
  background?: unknown;
}

export interface CanvasData {
  version?: string;
  objects: Record<string, unknown>[];
  [key: string]: unknown;
}

export function computeCanvasDelta(
  prevJson: string,
  nextJson: string,
): CanvasDelta {
  const prev = buildObjMap(prevJson);
  const next = buildObjMap(nextJson);

  const added: Record<string, unknown>[] = [];
  const modified: Record<string, unknown>[] = [];
  const removed: string[] = [];

  for (const [id, obj] of Object.entries(next)) {
    if (!(id in prev)) {
      added.push(obj);
    } else if (JSON.stringify(prev[id]) !== JSON.stringify(obj)) {
      modified.push(obj);
    }
  }

  for (const id of Object.keys(prev)) {
    if (!(id in next)) {
      removed.push(id);
    }
  }

  const delta: CanvasDelta = { added, modified, removed };

  const nextIds = Object.keys(next);
  if (layerOrderChanged(Object.keys(prev), nextIds)) delta.order = nextIds;

  const background = readBackground(nextJson);
  if (background !== undefined && background !== readBackground(prevJson)) delta.background = background;

  return delta;
}

/**
 * True when the objects are stacked differently than after a delta without `order`, which keeps
 * the objects that were there in place and puts new ones in front.
 */
export function layerOrderChanged(prevIds: string[], nextIds: string[]): boolean {
  const before = new Set(prevIds);
  const after = new Set(nextIds);
  const expected = [...prevIds.filter((id) => after.has(id)), ...nextIds.filter((id) => !before.has(id))];
  return nextIds.some((id, index) => id !== expected[index]);
}

function readBackground(json: string): unknown {
  try {
    return (JSON.parse(json) as CanvasData | null)?.background;
  } catch {
    return undefined;
  }
}

function inOrder(objects: Record<string, unknown>[], order: string[]): Record<string, unknown>[] {
  const position = new Map(order.map((id, index) => [id, index]));
  const positionOf = (obj: Record<string, unknown>) => position.get(obj._id as string) ?? order.length;
  return [...objects].sort((a, b) => positionOf(a) - positionOf(b));
}

export function replayCanvasDelta(baseJson: string, delta: CanvasDelta): string {
  let parsed: CanvasData;
  try {
    parsed = JSON.parse(baseJson) as CanvasData;
  } catch {
    parsed = { objects: [] };
  }

  const objects = [...(parsed.objects ?? [])];
  const removedSet = new Set(delta.removed);
  const afterRemove = objects.filter((o) => !removedSet.has(o._id as string));

  const modifiedMap = new Map(delta.modified.map((o) => [o._id as string, o]));
  const afterModify = afterRemove.map((o) => modifiedMap.get(o._id as string) ?? o);

  const result = [...afterModify, ...delta.added];

  return JSON.stringify({
    ...parsed,
    ...(delta.background === undefined ? {} : { background: delta.background }),
    objects: delta.order ? inOrder(result, delta.order) : result,
  });
}
