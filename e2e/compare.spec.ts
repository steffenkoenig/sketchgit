/**
 * Seeing what a commit changed.
 */
import { test, expect, type Page } from '@playwright/test';
import { openApp } from './openApp';

async function drawRectangle(page: Page, x: number, y: number): Promise<void> {
  await page.locator('#trect').click();
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 120, y + 80, { steps: 4 });
  await page.mouse.up();
  await page.locator('#tselect').click();
}

async function commit(page: Page, message: string): Promise<void> {
  await page.locator('#commitBtn').click();
  await page.locator('#commitMsg').fill(message);
  await page.getByRole('button', { name: 'Save a new commit with the' }).click();
  await expect(page.locator('#commitModal')).toBeHidden();
}

/** True when the picture has pixels of about this colour. */
const hasColor = (img: HTMLImageElement, [red, green, blue]: number[]) => {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [img.naturalWidth, img.naturalHeight];
  const context = canvas.getContext('2d')!;
  context.drawImage(img, 0, 0);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < data.length; i += 4) {
    if (Math.abs(data[i] - red) + Math.abs(data[i + 1] - green) + Math.abs(data[i + 2] - blue) < 12) return true;
  }
  return false;
};
const GREEN = [0x16, 0xa3, 0x4a];

test('shows what a commit added and what changed since', async ({ page }) => {
  await openApp(page);
  await drawRectangle(page, 200, 200);
  await commit(page, 'first');
  await drawRectangle(page, 500, 300);
  await commit(page, 'second');

  const openComparison = async () => {
    await page.getByText('second', { exact: true }).first().click();
    await page.getByRole('button', { name: 'What changed' }).click();
  };
  const dialog = page.getByRole('dialog', { name: 'What changed' });

  await openComparison();
  await expect(dialog.getByText('1 new object')).toBeVisible();
  const before = dialog.getByRole('img', { name: 'Before' });
  const after = dialog.getByRole('img', { name: 'After' });
  await expect(after).toBeVisible();
  expect(await after.evaluate(hasColor, GREEN)).toBe(true);
  expect(await before.evaluate(hasColor, GREEN)).toBe(false);

  await dialog.getByRole('button', { name: 'Compared with the canvas now' }).click();
  await expect(dialog.getByText('There is no difference.')).toBeVisible();

  // After Escape the dialog can be opened again.
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await openComparison();
  await expect(dialog.getByText('1 new object')).toBeVisible();
});
