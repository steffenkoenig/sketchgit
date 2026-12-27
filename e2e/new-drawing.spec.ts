/** "New drawing" opens an empty one, and the one that was left is still there. */
import { test, expect, type Page } from '@playwright/test';
import { openApp } from './openApp';

const room = (page: Page) => new URL(page.url()).searchParams.get('room');

async function drawRectangle(page: Page): Promise<void> {
  const box = (await page.locator('#canvas-wrap').boundingBox())!;
  await page.locator('#trect').click();
  await page.mouse.move(box.x + 100, box.y + 120);
  await page.mouse.down();
  await page.mouse.move(box.x + 200, box.y + 190, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator('#dirty')).not.toHaveClass('hide');
}

test('starts an empty drawing and keeps the old one', async ({ page }) => {
  await openApp(page);
  await expect.poll(() => room(page)).not.toBeNull();
  const first = room(page);
  await drawRectangle(page);

  const button = page.getByRole('link', { name: 'New drawing' });
  await button.click();
  const dialog = page.getByRole('dialog', { name: /confirm action/i });
  await expect(dialog).toContainText('find this drawing again only by its link');
  await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await expect(dialog.getByRole('button', { name: 'Copy link' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(button).toBeFocused();
  expect(room(page)).toBe(first);

  await button.press('Enter');
  await dialog.getByRole('button', { name: 'New drawing' }).click();
  await expect.poll(() => room(page)).not.toBe(first);
  await expect(page.locator('#canvas-wrap')).toHaveAttribute('aria-busy', 'false');
  await expect(page.locator('#dirty')).toHaveClass('hide');
  expect(new URL(page.url()).searchParams.has('new')).toBe(false);

  await page.goBack();
  await expect.poll(() => room(page)).toBe(first);
  await expect(page.locator('#dirty')).not.toHaveClass('hide');
});

test('goes on without a question from an empty drawing, with a finger-sized button on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 700 });
  await openApp(page);
  await expect.poll(() => room(page)).not.toBeNull();
  const first = room(page);
  const button = page.getByRole('link', { name: 'New drawing' });
  const box = (await button.boundingBox())!;
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  await button.click();
  await expect.poll(() => room(page)).not.toBe(first);
});
