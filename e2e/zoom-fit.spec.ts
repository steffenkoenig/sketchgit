/**
 * Finding the drawing again after moving far away from it.
 */
import { test, expect } from '@playwright/test';
import { openApp } from './openApp';

/** Screen area of the ink on the canvas, as shares of its size; null when nothing is visible. */
const inkOnScreen = (canvas: HTMLCanvasElement) => {
  const { width, height } = canvas;
  const { data } = canvas.getContext('2d')!.getImageData(0, 0, width, height);
  let [left, top, right, bottom] = [width, height, -1, -1];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0 || (data[i] === data[0] && data[i + 1] === data[1] && data[i + 2] === data[2])) continue;
    const x = (i / 4) % width;
    const y = Math.floor(i / 4 / width);
    left = Math.min(left, x); right = Math.max(right, x);
    top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  return right < 0 ? null : { x: (left + right) / 2 / width, y: (top + bottom) / 2 / height };
};

test('Shift+1 and the toolbar button bring the drawing back into view', async ({ page }) => {
  await openApp(page);
  await page.locator('#trect').click();
  await page.mouse.move(200, 200);
  await page.mouse.down();
  await page.mouse.move(320, 280, { steps: 4 });
  await page.mouse.up();
  await page.locator('#tselect').click();
  const canvas = page.locator('canvas.lower-canvas');
  await expect.poll(() => canvas.evaluate(inkOnScreen)).not.toBeNull();

  const bringBack = [() => page.keyboard.press('Shift+Digit1'), () => page.getByRole('button', { name: 'Show the whole drawing' }).click()];
  for (const action of bringBack) {
    // Zoom in close to the opposite corner: the rectangle leaves the screen.
    await page.mouse.move(1000, 480);
    await page.mouse.wheel(0, -2000);
    await expect.poll(() => canvas.evaluate(inkOnScreen)).toBeNull();
    await action();
    await expect.poll(async () => (await canvas.evaluate(inkOnScreen))?.x).toBeCloseTo(0.5, 1);
    expect((await canvas.evaluate(inkOnScreen))?.y).toBeCloseTo(0.5, 1);
  }
});
