/**
 * P038 – E2E test: Anonymous user draws on the canvas and creates a commit.
 */
import { test, expect } from '@playwright/test';
import { openApp } from './openApp';

test.describe('Canvas – draw and commit', () => {
  test('anonymous user can draw and create a commit', async ({ page }) => {
    await openApp(page);
    // Wait for the app to be ready (canvas visible)
    await expect(page.locator('canvas').first()).toBeVisible({ timeout: 10_000 });

    // Select the pen tool. Match by id, not an aria-label substring — /pen/i
    // also matches "Open merge branch dialog" ("O-pen" contains "pen").
    const penBtn = page.locator('#tpen');
    await penBtn.click();

    // Draw a stroke on the canvas
    const canvas = page.locator('canvas').first();
    const box = await canvas.boundingBox();
    if (box) {
      await page.mouse.move(box.x + box.width / 3, box.y + box.height / 3);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.up();
    }

    // Commit it
    await page.locator('#commitBtn').click();
    await page.locator('#commitMsg').fill('E2E first stroke');
    await page.getByRole('button', { name: 'Save a new commit with the' }).click();

    // Exact, so that it is the timeline and not the notification
    await expect(page.getByText('E2E first stroke', { exact: true })).toBeVisible();
    // Wait a moment for the commit to be processed
    await page.waitForTimeout(1_000);
    // Verify the toolbar is still visible (app did not crash)
    await expect(page.locator('canvas').first()).toBeVisible();
  });

  test('the keys select a tool right after loading and after a dialog', async ({ page }) => {
    await openApp(page);
    await page.keyboard.press('r');
    await expect(page.locator('#trect')).toHaveAttribute('aria-pressed', 'true');

    await page.mouse.move(300, 200);
    await page.mouse.down();
    await page.mouse.move(380, 260, { steps: 4 });
    await page.mouse.up();
    await page.locator('#commitBtn').click();
    await page.locator('#commitMsg').fill('text');
    await page.getByRole('dialog').getByRole('button', { name: /cancel/i }).click();
    await page.keyboard.press('l');
    await expect(page.locator('#tline')).toHaveAttribute('aria-pressed', 'true');
  });
});
