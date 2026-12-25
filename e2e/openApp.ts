import { expect, type Page } from '@playwright/test';

/** Open a drawing and wait until the editor is loaded: the page itself is visible earlier. */
export async function openApp(page: Page, path = '/'): Promise<void> {
  await page.goto(path);
  await expect(page.locator('#canvas-wrap')).toHaveAttribute('aria-busy', 'false', { timeout: 20_000 });
}
