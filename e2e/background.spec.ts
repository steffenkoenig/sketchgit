/** The background belongs to the drawing: everybody in the room sees it, whatever their theme is. */
import { test, expect, type Page } from '@playwright/test';
import { openApp } from './openApp';

async function openRoom(page: Page, room: string) {
  await openApp(page, `/?room=${room}`);
  await expect(page.locator('#liveInd')).toBeVisible({ timeout: 20_000 });
}

/** The colour the drawing area really shows, near its lower right corner. */
function shownBackground(page: Page): Promise<string> {
  return page.evaluate(() => {
    const canvas = document.querySelector<HTMLCanvasElement>('canvas.lower-canvas')!;
    const [red, green, blue] = canvas.getContext('2d')!.getImageData(canvas.width - 5, canvas.height - 5, 1, 1).data;
    return `${red},${green},${blue}`;
  });
}

test('a new drawing follows the theme, a chosen background reaches the room', async ({ page, browser, baseURL }) => {
  const room = `background-${Date.now()}`;
  await page.context().addCookies([{ name: 'THEME', value: 'light', url: baseURL! }]);
  await openRoom(page, room);
  await expect.poll(() => shownBackground(page)).toBe('255,255,255');

  const guestContext = await browser.newContext();
  await guestContext.addCookies([{ name: 'THEME', value: 'dark', url: baseURL! }]);
  const guest = await guestContext.newPage();
  await openRoom(guest, room);

  await page.getByRole('button', { name: 'Background' }).click();
  await page.getByRole('radio', { name: 'Paper' }).click();
  await expect.poll(() => shownBackground(page)).toBe('253,246,227');
  await expect.poll(() => shownBackground(guest), { timeout: 10_000 }).toBe('253,246,227');
  await guestContext.close();
});
