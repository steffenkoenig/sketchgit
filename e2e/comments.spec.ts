/**
 * Comments on the drawing.
 */
import { test, expect, type Page } from '@playwright/test';
import { openApp } from './openApp';

const writeComment = async (page: Page, text: string) => {
  await page.getByRole('textbox', { name: /New comment|Answer/ }).fill(text);
  await page.getByRole('button', { name: 'Send' }).click();
};
const place = async (page: Page) => (await page.locator('.comment-pin').boundingBox())!;

test('two people talk about a place in the drawing', async ({ page, browser }) => {
  test.setTimeout(90_000);
  await openApp(page);
  await page.getByRole('button', { name: 'Add a comment' }).click();
  await page.mouse.click(500, 300);
  await writeComment(page, 'Is this right?');
  const pin = page.getByRole('button', { name: /^Comment by .*Is this right\?/ });
  await expect(pin).toHaveText('1');

  // The pin points to the place that was clicked and stays there when the view moves.
  const before = await place(page);
  expect(before.x).toBeCloseTo(500, -1);
  expect(before.y + before.height).toBeCloseTo(300, -1);
  await page.mouse.move(300, 300);
  await page.mouse.wheel(0, -200);
  await expect.poll(async () => (await place(page)).x).toBeGreaterThan(before.x + 10);

  const context = await browser.newContext();
  await context.addInitScript(() => localStorage.setItem('sketchgit_prefs', JSON.stringify({ name: 'Bert', color: '#7c6eff' })));
  const other = await context.newPage();
  await openApp(other, `/?room=${new URL(page.url()).searchParams.get('room')}`);
  await other.locator('.comment-pin').click();
  await writeComment(other, 'Yes!');

  await expect(pin).toHaveText('2', { timeout: 15_000 });
  await pin.click();
  await expect(page.getByText('Bert (Guest)')).toBeVisible();
  await expect(page.getByText('Yes!')).toBeVisible();

  await page.getByRole('button', { name: 'Resolve', exact: true }).click();
  await expect(page.locator('.comment-pin')).toHaveCount(0);
  await page.getByRole('button', { name: 'Show resolved comments (1)' }).click();
  await pin.click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: 'Delete for everybody?' }).click();
  await expect(page.locator('.comment-pin')).toHaveCount(0);
  await other.keyboard.press('Escape');
  await expect(other.locator('.comment-pin')).toHaveCount(0, { timeout: 15_000 });
  await context.close();
});

test('a comment can be written with the keyboard alone', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Add a comment' }).focus();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await page.keyboard.type('from the keyboard');
  await page.keyboard.press('Control+Enter');
  const pin = page.locator('.comment-pin');
  await expect(pin).toHaveCount(1);
  await pin.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('textbox', { name: 'Answer' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(pin).toBeFocused();
});
