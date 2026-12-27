/**
 * Pictures in a drawing.
 */
import { test, expect, type Page } from '@playwright/test';
import { openApp } from './openApp';

/** A picture with noise, which is as hard to compress as a photo. */
async function photo(page: Page): Promise<string> {
  return page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 1500, height: 1000 });
    const context = canvas.getContext('2d')!;
    const pixels = context.createImageData(1500, 1000);
    for (let i = 0; i < pixels.data.length; i++) pixels.data[i] = i % 4 === 3 ? 255 : Math.random() * 256;
    context.putImageData(pixels, 0, 0);
    return canvas.toDataURL('image/png').split(',')[1];
  });
}

async function paste(page: Page, base64: string): Promise<void> {
  await page.evaluate((data) => {
    const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    const clipboardData = new DataTransfer();
    clipboardData.items.add(new File([bytes], 'photo.png', { type: 'image/png' }));
    document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
  }, base64);
}

const dirty = (page: Page) => page.locator('#dirty');

test('a large picture can be inserted, committed and is still there after a reload', async ({ page }) => {
  test.setTimeout(90_000);
  await openApp(page);
  const large = await photo(page);

  const chooser = page.waitForEvent('filechooser');
  await page.locator('#timage').click();
  await (await chooser).setFiles({ name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from(large, 'base64') });
  await expect(dirty(page)).not.toHaveClass(/hide/, { timeout: 15_000 });

  await page.locator('#commitBtn').click();
  await page.locator('#commitMsg').fill('photo');
  await page.getByRole('button', { name: 'Save a new commit with the' }).click();
  await expect(dirty(page)).toHaveClass(/hide/);
  const room = new URL(page.url()).searchParams.get('room');
  await expect.poll(async () => (await page.request.get(`/api/rooms/${room}/commits`)).text()).toContain('"photo"');

  // At some point the drawing is full.
  for (let i = 0; i < 6; i++) await paste(page, large);
  await expect(page.getByText('no room for another picture')).toBeVisible({ timeout: 20_000 });

  page.on('dialog', (dialog) => void dialog.accept());
  await page.reload();
  await expect(page.getByText('photo', { exact: true })).toBeVisible({ timeout: 20_000 });
  // The pictures pasted after the commit are back as unsaved changes; without them it is the commit.
  const bar = page.locator('#draftBar');
  await expect(bar).toContainText('are back', { timeout: 20_000 });
  await bar.getByRole('button', { name: 'Discard' }).click();
  await page.locator('#confirmModalOkBtn').click();
  await expect(dirty(page)).toHaveClass(/hide/);
  const request = page.waitForRequest((r) => r.url().endsWith('/export'));
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /export/i }).first().click();
  await page.getByText('Export as PNG').click();
  const { canvasJson } = (await request).postDataJSON() as { canvasJson: { objects: { type: string; src: string }[] } };
  expect(canvasJson.objects.map((o) => o.type)).toEqual(['Image']);
  expect(canvasJson.objects[0].src).toMatch(/^data:image\/jpeg;base64,/);
  await download;
});
