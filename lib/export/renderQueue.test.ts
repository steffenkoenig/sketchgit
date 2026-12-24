import { describe, expect, it } from "vitest";
import { RenderQueueFullError, runInRenderQueue } from "./renderQueue";

describe("runInRenderQueue", () => {
  it("runs two at a time, queues the rest and refuses what no longer fits", async () => {
    let running = 0;
    let most = 0;
    const releases: Array<() => void> = [];
    const job = () => runInRenderQueue(async () => {
      most = Math.max(most, ++running);
      await new Promise<void>((resolve) => releases.push(resolve));
      running -= 1;
    });

    const accepted = Array.from({ length: 22 }, job);
    await expect(job()).rejects.toThrow(RenderQueueFullError);

    let done = false;
    const all = Promise.all(accepted).then(() => { done = true; });
    while (!done) {
      releases.shift()?.();
      await new Promise((resolve) => setImmediate(resolve));
    }
    await all;
    expect(most).toBe(2);
    expect(running).toBe(0);
  });

  it("frees the place when a render fails", async () => {
    for (let i = 0; i < 5; i++) {
      await expect(runInRenderQueue(() => Promise.reject(new Error("broken")))).rejects.toThrow("broken");
    }
    await expect(runInRenderQueue(() => Promise.resolve("ok"))).resolves.toBe("ok");
  });
});
