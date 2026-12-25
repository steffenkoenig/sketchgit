import { test, expect, type Browser, type Page } from '@playwright/test';

/** Hosts such as Vercel provide no WebSocket. Saving and sharing commits has to work there too. */
async function openWithoutWebSocket(browser: Browser, path: string): Promise<Page> {
  const context = await browser.newContext();
  await context.addInitScript(() => {
    localStorage.setItem('sketchgit_prefs', JSON.stringify({ name: 'Tester', color: '#7c6eff' }));
    window.WebSocket = new Proxy(window.WebSocket, {
      construct: (target, args: [string]) => new target(args[0].includes('/ws?') ? 'ws://localhost:1/' : args[0]),
    });
  });
  const page = await context.newPage();
  await page.goto(path);
  await expect(page.locator('#peerStatus')).toContainText('Commits are saved', { timeout: 20_000 });
  return page;
}

async function commitRectangle(page: Page, x: number, message: string): Promise<void> {
  const box = (await page.locator('#canvas-wrap').boundingBox())!;
  await page.locator('#trect').click();
  await page.mouse.move(box.x + x, box.y + 80);
  await page.mouse.down();
  await page.mouse.move(box.x + x + 90, box.y + 150, { steps: 4 });
  await page.mouse.up();
  await page.locator('#commitBtn').click();
  await page.locator('#commitMsg').fill(message);
  const saved = page.waitForResponse((res) => res.request().method() === 'POST' && res.url().endsWith('/commits'));
  await page.getByRole('button', { name: 'Save a new commit with the' }).click();
  expect((await saved).status()).toBe(201);
}

test('commits survive a reload and reach the other person', async ({ browser }) => {
  test.setTimeout(90_000);
  const anna = await openWithoutWebSocket(browser, '/');
  await commitRectangle(anna, 60, 'first');
  await anna.reload();
  await expect(anna.getByText('first', { exact: true })).toBeVisible({ timeout: 20_000 });

  const bert = await openWithoutWebSocket(browser, anna.url());
  await expect(bert.getByText('first', { exact: true })).toBeVisible({ timeout: 20_000 });
  await commitRectangle(bert, 260, 'second');
  await expect(anna.getByText('second', { exact: true })).toBeVisible({ timeout: 20_000 });
  await anna.context().close();
  await bert.context().close();
});
