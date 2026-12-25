/**
 * Copying, cutting, pasting and duplicating objects.
 */
import { test, expect, type Page } from '@playwright/test';
import { openApp } from './openApp';

/** Positions of all objects, read from what an export sends to the server. */
async function objectsOf(page: Page): Promise<{ left: number; top: number }[]> {
  const request = page.waitForRequest((r) => r.url().endsWith('/export'));
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /export/i }).first().click();
  await page.getByText('Export as SVG').click();
  const { canvasJson } = (await request).postDataJSON() as { canvasJson: { objects: { left: number; top: number }[] } };
  // The next export can only start when this one is done.
  await download;
  return canvasJson.objects.map(({ left, top }) => ({ left: Math.round(left), top: Math.round(top) }));
}

async function drawRectangle(page: Page, x: number, y: number): Promise<void> {
  await page.locator('#trect').click();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 80, y + 60, { steps: 4 });
  await page.mouse.up();
}

test('objects can be copied, cut, duplicated and pasted into another room', async ({ page, context }) => {
  test.setTimeout(90_000);
  await openApp(page);
  await drawRectangle(page, 200, 200);
  await drawRectangle(page, 400, 250);
  const [first, second] = await objectsOf(page);
  const beside = (o: { left: number; top: number }, by: number) => ({ left: o.left + by, top: o.top + by });

  await page.locator('#tselect').click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.press('ControlOrMeta+c');
  await page.keyboard.press('ControlOrMeta+v');
  const pasted = [first, second, beside(first, 24), beside(second, 24)];
  expect(await objectsOf(page)).toEqual(pasted);

  // The copies are selected now.
  await page.keyboard.press('ControlOrMeta+d');
  await expect.poll(() => objectsOf(page), { timeout: 20_000 }).toEqual([...pasted, beside(first, 48), beside(second, 48)]);

  await page.keyboard.press('ControlOrMeta+x');
  expect(await objectsOf(page)).toEqual(pasted);

  // Without a click first: the keys work as soon as the page is open.
  const other = await context.newPage();
  await openApp(other);
  await other.keyboard.press('ControlOrMeta+v');
  await expect.poll(() => objectsOf(other), { timeout: 20_000 }).toEqual([beside(first, 48), beside(second, 48)]);
});
