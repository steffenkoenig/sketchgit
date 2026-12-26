import { describe, expect, it } from 'vitest';
import { MAX_FILE_BYTES, MAX_FILE_OBJECTS, writeDrawingFile, type DrawingFileProblem, DrawingFileError } from './drawingFile';
import { parseDrawingFile } from './fileContent';

const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const rect = { type: 'Rect', _id: 'obj_a', left: 10, top: 20, width: 30, height: 40, fill: '#ff0000' };
const file = (objects: unknown[], extra: object = {}) =>
  JSON.stringify({ type: 'sketchgit-drawing', version: 1, objects, ...extra });

function problemOf(run: () => unknown): DrawingFileProblem | undefined {
  try {
    run();
    return undefined;
  } catch (err) {
    return (err as DrawingFileError).problem;
  }
}

describe('drawing files', () => {
  it('keeps objects, pictures and connections, and nothing else', () => {
    const canvas = {
      schemaVersion: 1, background: '#ffffff', userId: 'u1', room: 'r1',
      objects: [
        { ...rect, userId: 'u1', shadow: null, _link: 'javascript:alert(1)' },
        { type: 'Image', _id: 'obj_b', src: PNG },
        { type: 'Group', _id: 'obj_c', _isArrow: true, _attachedFrom: 'obj_a', objects: [{ type: 'Line', x1: 0, y1: 0, x2: 5, y2: 5 }] },
        { type: 'Image', _id: 'obj_d', _isMermaid: true, _mermaidCode: 'graph TD\n A-->B', src: 'data:image/svg+xml,%3Csvg%3E' },
      ],
    };
    const text = writeDrawingFile(JSON.stringify(canvas));
    expect(text).not.toMatch(/userId|"u1"|"r1"|javascript|svg/);
    const { objects, skipped } = parseDrawingFile(text);
    expect(skipped).toBe(0);
    expect(objects).toEqual([rect, canvas.objects[1], canvas.objects[2], { type: 'Image', _id: 'obj_d', _isMermaid: true, _mermaidCode: 'graph TD\n A-->B' }]);
  });

  it('has nothing to save for an empty drawing', () => {
    expect(problemOf(() => writeDrawingFile('{"objects":[]}'))).toBe('empty');
  });

  it.each<[string, string, DrawingFileProblem]>([
    ['no JSON', 'nope', 'broken'],
    ['another kind of file', '{"a":1}', 'broken'],
    ['a newer version', file([rect], { version: 2 }), 'newer'],
    ['an unknown kind of object', file([{ type: 'Script' }]), 'broken'],
    ['a picture from a website', file([{ type: 'Image', src: 'https://example.com/a.png' }]), 'broken'],
    ['an SVG picture', file([{ type: 'Image', src: 'data:image/svg+xml;base64,PHN2Zz4=' }]), 'broken'],
    ['a pattern from a website', file([{ ...rect, fill: { type: 'pattern', source: 'https://example.com/a.png', repeat: 'repeat' } }]), 'broken'],
    ['a colour that is markup', file([{ ...rect, fill: '"/><script>' }]), 'broken'],
    ['a script link', file([{ ...rect, _link: 'javascript:alert(1)' }]), 'broken'],
    ['a diagram that loads a picture', file([{ type: 'Image', _isMermaid: true, _mermaidCode: 'graph TD\n A@{ img: "https://x" }' }]), 'broken'],
    ['a coordinate far away', file([{ ...rect, left: 1e9 }]), 'broken'],
    ['a text that is too long', file([{ type: 'IText', text: 'x'.repeat(10_001) }]), 'broken'],
    ['too many objects', file(Array.from({ length: MAX_FILE_OBJECTS + 1 }, () => rect)), 'tooMany'],
    ['a file that is too large', 'x'.repeat(MAX_FILE_BYTES + 1), 'tooBig'],
    ['no objects', file([]), 'empty'],
  ])('refuses %s', (_name, text, problem) => {
    expect(problemOf(() => parseDrawingFile(text))).toBe(problem);
  });
});
