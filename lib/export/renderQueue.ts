/**
 * renderQueue – limits how many canvases one process renders at a time.
 *
 * A render holds tens of megabytes of pixels, so a burst of requests has to
 * wait in line, and is turned away when the line gets too long.
 */
const MAX_ACTIVE = 2;
const MAX_WAITING = 20;

export class RenderQueueFullError extends Error {}

let active = 0;
const waiting: Array<() => void> = [];

export async function runInRenderQueue<T>(render: () => Promise<T>): Promise<T> {
  if (active < MAX_ACTIVE) {
    active += 1;
  } else {
    if (waiting.length >= MAX_WAITING) throw new RenderQueueFullError("Too many exports at the same time");
    // The finishing render hands its place over, so `active` stays unchanged.
    await new Promise<void>((resolve) => waiting.push(resolve));
  }
  try {
    return await render();
  } finally {
    const next = waiting.shift();
    if (next) next();
    else active -= 1;
  }
}
