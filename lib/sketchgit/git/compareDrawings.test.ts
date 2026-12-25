import { describe, it, expect } from 'vitest';
import { compareDrawings, isSame } from './compareDrawings';

const rect = (id: string, props: object = {}) => ({ type: 'rect', _id: id, left: 0, top: 0, width: 10, height: 10, ...props });
const drawing = (objects: object[], background = '#ffffff') => JSON.stringify({ objects, background });

describe('compareDrawings', () => {
  it('finds new, removed and changed objects', () => {
    const changes = compareDrawings(
      drawing([rect('stays'), rect('moves'), rect('goes')]),
      drawing([rect('stays'), rect('moves', { left: 50 }), rect('comes')]),
    );
    expect(changes).toEqual({
      added: ['comes'], removed: ['goes'], changed: ['moves'], hasNewBackground: false, hasNewOrder: false,
    });
    expect(isSame(changes)).toBe(false);
  });

  it('ignores properties nobody can see', () => {
    expect(isSame(compareDrawings(drawing([rect('a')]), drawing([rect('a', { selectable: false })])))).toBe(true);
  });

  it('notices another picture and changes inside a group', () => {
    const group = (left: number) => rect('group', { type: 'group', objects: [rect('child', { left })] });
    const { changed } = compareDrawings(
      drawing([rect('picture', { src: 'data:1' }), group(1)]),
      drawing([rect('picture', { src: 'data:2' }), group(2)]),
    );
    expect(changed).toEqual(['picture', 'group']);
  });

  it('notices another background and another order', () => {
    expect(compareDrawings(drawing([]), drawing([], '#000000')).hasNewBackground).toBe(true);
    const changes = compareDrawings(drawing([rect('a'), rect('b')]), drawing([rect('b'), rect('a')]));
    expect(changes).toMatchObject({ changed: [], hasNewOrder: true });
    expect(isSame(changes)).toBe(false);
  });
});
