import { describe, expect, it } from 'vitest';
import { parseDrawingFile } from './fileContent';

type Json = Record<string, unknown>;
const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const excalidraw = (elements: Json[], extra: Json = {}) =>
  JSON.stringify({ type: 'excalidraw', version: 2, elements, ...extra });
const box = (type: string, id: string, extra: Json = {}): Json => ({
  type, id, x: 0, y: 0, width: 100, height: 50, angle: 0, strokeColor: '#000000', backgroundColor: 'transparent',
  strokeWidth: 2, strokeStyle: 'solid', opacity: 100, ...extra,
});

describe('Excalidraw files', () => {
  it('turns the simple elements into objects and counts the others', () => {
    const points = [[0, 0], [10, 10], [20, 0]];
    const { objects, skipped, isForeign } = parseDrawingFile(excalidraw([
      box('rectangle', 'r'), box('ellipse', 'e'), box('diamond', 'd'),
      box('line', 'l', { points: [[0, 0], [100, 50]] }), box('freedraw', 'f', { points }),
      box('text', 't', { text: 'Hello', fontSize: 20 }), box('image', 'i', { fileId: 'x' }),
      box('frame', 'fr'), box('image', 'svg', { fileId: 'y' }), box('rectangle', 'gone', { isDeleted: true }),
    ], { files: { x: { dataURL: PNG }, y: { dataURL: 'data:image/svg+xml;base64,PHN2Zz4=' } } }));
    expect(objects.map((o) => o.type)).toEqual(['Rect', 'Ellipse', 'Polygon', 'Line', 'Path', 'IText', 'Image']);
    expect(skipped).toBe(2);
    expect(isForeign).toBe(true);
    expect(objects[0]).toMatchObject({ left: 50, top: 25, width: 100, height: 50 });
    expect(objects[3]).toMatchObject({ x1: -50, y1: -25, x2: 50, y2: 25 });
  });

  it('keeps an arrow connected to its shapes', () => {
    const { objects } = parseDrawingFile(excalidraw([
      box('rectangle', 'a'), box('rectangle', 'b', { x: 300 }),
      box('arrow', 'c', {
        x: 100, y: 25, points: [[0, 0], [200, 0]], startBinding: { elementId: 'a' }, endBinding: { elementId: 'b' },
      }),
    ]));
    expect(objects[2]).toMatchObject({
      type: 'Group', _isArrow: true, left: 200, top: 25, _arrowHeadStart: 'none', _arrowHeadEnd: 'triangle',
      _attachedFrom: 'a', _attachedFromAnchorX: 50, _attachedTo: 'b', _attachedToAnchorX: -50,
    });
    expect((objects[2].objects as Json[]).map((o) => o.type)).toEqual(['Line', 'Polygon']);
  });

  it('refuses a newer version and a file of which nothing can be shown', () => {
    expect(() => parseDrawingFile(excalidraw([box('rectangle', 'r')], { version: 3 }))).toThrow('newer');
    expect(() => parseDrawingFile(excalidraw([box('frame', 'f')]))).toThrow('empty');
  });
});
