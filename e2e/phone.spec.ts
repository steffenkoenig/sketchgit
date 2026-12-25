/**
 * The editor on a small screen: nothing may cover the controls.
 */
import { test, expect } from '@playwright/test';
import { openApp } from './openApp';

test.use({ viewport: { width: 390, height: 844 } });

test('the cookie notice can be closed, and the minimap can be opened', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Got it' }).click({ timeout: 5_000 });
  await expect(page.getByRole('button', { name: 'Got it' })).toBeHidden();

  await expect(page.getByTestId('minimap-surface')).toBeHidden();
  await page.getByRole('button', { name: 'Show minimap' }).click({ timeout: 5_000 });
  await expect(page.getByTestId('minimap-surface')).toBeVisible();
});
