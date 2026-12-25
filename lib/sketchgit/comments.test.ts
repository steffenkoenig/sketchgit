import { describe, expect, it } from 'vitest';
import { cardPosition, threadsOf, type RoomComment } from './comments';

const comment = (id: string, parentId: string | null = null): RoomComment => ({
  id, parentId, x: 0, y: 0, text: id, author: 'Anna', isGuest: false, isResolved: false, ts: 0,
});

it('threadsOf puts the answers below their comment', () => {
  const threads = threadsOf([comment('a'), comment('b'), comment('a1', 'a'), comment('a2', 'a')]);
  expect(threads.map(({ id, answers }) => [id, answers.map((answer) => answer.id)])).toEqual([['a', ['a1', 'a2']], ['b', []]]);
});

describe('cardPosition', () => {
  const card = { width: 280, height: 200 };
  const canvas = { width: 1000, height: 600 };

  it('is to the right of the pin, or to the left when there is no room', () => {
    expect(cardPosition({ x: 100, y: 300 }, card, canvas)).toEqual({ left: 138, top: 270 });
    expect(cardPosition({ x: 900, y: 300 }, card, canvas)).toEqual({ left: 612, top: 270 });
  });

  it('stays inside the canvas, even when the pin is outside', () => {
    expect(cardPosition({ x: 5000, y: 5000 }, card, canvas)).toEqual({ left: 712, top: 392 });
    expect(cardPosition({ x: -5000, y: -5000 }, card, canvas)).toEqual({ left: 8, top: 8 });
    expect(cardPosition({ x: 100, y: 300 }, card, { width: 300, height: 600 }).left).toBe(8);
  });
});
