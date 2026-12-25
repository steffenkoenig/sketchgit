import { describe, expect, it } from 'vitest';
import { copiesOf, pasteOffset, readCopiedObjects } from './copies';

const NEW_ID = expect.stringMatching(/^obj_/);

describe('copiesOf', () => {
  it('moves the copies, gives them new ids and leaves the originals alone', () => {
    const rect = { type: 'Rect', _id: 'r', left: 10, top: 20, _origGeom: '{"type":"rect","left":10,"top":20,"width":5}' };
    const before = structuredClone(rect);
    const [copy] = copiesOf([rect], { x: 5, y: -5 });
    expect(copy).toEqual({
      type: 'Rect', _id: NEW_ID, left: 15, top: 15, _origGeom: '{"type":"rect","left":15,"top":15,"width":5}',
    });
    expect(rect).toEqual(before);
  });

  it('moves the end points of a connector, but not the members of its group', () => {
    const arrow = { type: 'Group', _id: 'a', left: 0, top: 0, _x1: 1, _y1: 2, _x2: 3, _y2: 4, _gcx: 5, _gcy: 6,
      objects: [{ type: 'Line', _id: 'l', left: 7, top: 8 }] };
    const [copy] = copiesOf([arrow], { x: 10, y: 100 });
    expect(copy).toMatchObject({ left: 10, top: 100, _x1: 11, _y1: 102, _x2: 13, _y2: 104, _gcx: 15, _gcy: 106 });
    expect(copy.objects).toEqual([{ type: 'Line', _id: NEW_ID, left: 7, top: 8 }]);
  });

  it('attaches a copied connector to the copied shape and not to an original', () => {
    const arrow = { type: 'Group', _id: 'a', _attachedFrom: 'r', _attachedFromAnchorX: 1,
      _attachedTo: 'not copied', _attachedToAnchorX: 2, _attachedToAnchorY: 3 };
    const [arrowCopy, rectCopy] = copiesOf([arrow, { type: 'Rect', _id: 'r' }], { x: 0, y: 0 });
    expect(rectCopy._id).not.toBe('r');
    expect(arrowCopy).toEqual({ type: 'Group', _id: NEW_ID, _attachedFrom: rectCopy._id, _attachedFromAnchorX: 1 });
  });

  it('keeps a geometry it cannot read', () => {
    expect(copiesOf([{ _origGeom: '{' }, { _origGeom: '1' }], { x: 1, y: 1 })).toMatchObject([{ _origGeom: '{' }, { _origGeom: '1' }]);
  });
});

describe('pasteOffset', () => {
  const view = { left: 0, top: 0, width: 1000, height: 500 };

  it('places every further copy a little more to the side', () => {
    const bounds = { left: 100, top: 100, width: 50, height: 50 };
    expect(pasteOffset(bounds, view, 1)).toEqual({ x: 24, y: 24 });
    expect(pasteOffset(bounds, view, 3)).toEqual({ x: 72, y: 72 });
    expect(pasteOffset(undefined, view, 1)).toEqual({ x: 24, y: 24 });
  });

  it('brings objects into view that would be off the screen', () => {
    expect(pasteOffset({ left: 5000, top: 100, width: 100, height: 100 }, view, 1)).toEqual({ x: -4550, y: 100 });
  });
});

describe('readCopiedObjects', () => {
  it('reads what was copied', () => {
    const copied = { objects: [{ type: 'Rect' }], bounds: { left: 1, top: 2, width: 3, height: 4 } };
    expect(readCopiedObjects(JSON.stringify(copied))).toEqual(copied);
  });

  it.each(['', 'hello', '{', 'null', '[]', '{"objects":1}', '{"objects":[]}', '{"objects":[1,null,{}]}'])(
    'ignores %j', (text) => expect(readCopiedObjects(text)).toBeNull(),
  );

  it('ignores too many objects and an incomplete box', () => {
    expect(readCopiedObjects(JSON.stringify({ objects: Array(2001).fill({ type: 'Rect' }) }))).toBeNull();
    expect(readCopiedObjects('{"objects":[{"type":"Rect"}],"bounds":{"left":1}}')?.bounds).toBeUndefined();
  });

  it('removes addresses of images, wherever they are', () => {
    const embedded = 'data:image/png;base64,AAAA';
    const objects = [{ type: 'Image', src: 'https://example.com/a.png' }, { type: 'Image', src: embedded },
      { type: 'Rect', fill: { type: 'pattern', source: 'https://example.com/b.png' } }];
    expect(readCopiedObjects(JSON.stringify({ objects }))?.objects)
      .toEqual([{ type: 'Image' }, { type: 'Image', src: embedded }, { type: 'Rect', fill: { type: 'pattern' } }]);
  });
});
