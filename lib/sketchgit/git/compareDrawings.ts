/**
 * compareDrawings – which objects differ between two versions of a drawing. Pure, without Fabric.js.
 */
import { layerOrderChanged } from './canvasDelta';
import { buildObjMap, extractProps, propsEqual } from './objectIdTracker';

export interface DrawingChanges {
  /** Ids of the objects that are only in the newer version */
  added: string[];
  /** Ids of the objects that are only in the older version */
  removed: string[];
  /** Ids of the objects that look different */
  changed: string[];
  hasNewBackground: boolean;
  hasNewOrder: boolean;
}

/** What somebody can see of an object. Two versions can differ in other, internal properties. */
function look(obj: Record<string, unknown>): Record<string, unknown> {
  return { ...extractProps(obj), src: obj.src, points: obj.points };
}

export function compareDrawings(before: string, after: string): DrawingChanges {
  const older = buildObjMap(before);
  const newer = buildObjMap(after);
  const olderIds = Object.keys(older);
  const newerIds = Object.keys(newer);
  const backgroundOf = (json: string) => (JSON.parse(json) as { background?: unknown }).background;
  return {
    added: newerIds.filter((id) => !(id in older)),
    removed: olderIds.filter((id) => !(id in newer)),
    changed: newerIds.filter((id) => id in older && !propsEqual(look(older[id]), look(newer[id]))),
    hasNewBackground: backgroundOf(before) !== backgroundOf(after),
    hasNewOrder: layerOrderChanged(olderIds, newerIds),
  };
}

export function isSame(changes: DrawingChanges): boolean {
  return changes.added.length + changes.removed.length + changes.changed.length === 0
    && !changes.hasNewBackground && !changes.hasNewOrder;
}
