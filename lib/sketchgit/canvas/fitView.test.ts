import { describe, it, expect } from 'vitest';
import { clampZoom, viewportThatShows } from './fitView';

const canvas = { width: 1000, height: 800 };

/** Where the corners of `content` are on the screen. */
function onScreen(content: { left: number; top: number; width: number; height: number }, size = canvas) {
  const [zoom, , , , x, y] = viewportThatShows(content, size);
  return {
    left: content.left * zoom + x,
    top: content.top * zoom + y,
    right: (content.left + content.width) * zoom + x,
    bottom: (content.top + content.height) * zoom + y,
  };
}

describe('viewportThatShows', () => {
  it('shrinks a wide drawing until it fits between the margins', () => {
    const screen = onScreen({ left: -3000, top: 200, width: 6000, height: 500 });
    expect(screen.left).toBeCloseTo(80);
    expect(screen.right).toBeCloseTo(920);
    expect((screen.top + screen.bottom) / 2).toBeCloseTo(400);
  });

  it('shrinks a tall drawing until it fits between the margins', () => {
    const screen = onScreen({ left: 0, top: -100, width: 50, height: 4000 });
    expect(screen.top).toBeCloseTo(80);
    expect(screen.bottom).toBeCloseTo(720);
  });

  it('centres a small drawing without enlarging it', () => {
    expect(viewportThatShows({ left: 100, top: 100, width: 20, height: 10 }, canvas)).toEqual([1, 0, 0, 1, 390, 295]);
  });

  it('uses smaller margins on a small screen', () => {
    const screen = onScreen({ left: 0, top: 0, width: 5000, height: 10 }, { width: 200, height: 300 });
    // 0.1 is the smallest zoom, so an extremely large drawing is centred and cut off at the edges.
    expect(screen.right - screen.left).toBeCloseTo(500);
    const fits = onScreen({ left: 0, top: 0, width: 1000, height: 10 }, { width: 200, height: 300 });
    expect(fits.left).toBeCloseTo(30);
  });
});

it('clampZoom keeps the zoom between 10 % and 1000 %', () => {
  expect([0.01, 0.5, 50].map(clampZoom)).toEqual([0.1, 0.5, 10]);
});

it('shows even a huge drawing as a whole when the picture is only looked at', () => {
  const huge = { left: 0, top: 0, width: 100_000, height: 100 };
  expect(viewportThatShows(huge, { width: 1000, height: 1000 })[0]).toBe(0.1);
  expect(viewportThatShows(huge, { width: 1000, height: 1000 }, 0)[0]).toBeCloseTo(0.0084, 4);
});
