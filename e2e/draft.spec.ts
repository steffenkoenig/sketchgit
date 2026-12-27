/** What is drawn and not committed is kept on the device and comes back. */
import { test, expect, type Browser, type Page } from '@playwright/test';
import { openApp } from './openApp';

async function drawRectangle(page: Page, x: number): Promise<void> {
  const box = (await page.locator('#canvas-wrap').boundingBox())!;
  await page.locator('#trect').click();
  await page.mouse.move(box.x + x, box.y + 120);
  await page.mouse.down();
  await page.mouse.move(box.x + x + 90, box.y + 190, { steps: 4 });
  await page.mouse.up();
}

const draftCount = (page: Page) => page.evaluate(() => new Promise<number>((resolve) => {
  const open = indexedDB.open('sketchgit-offline');
  open.onsuccess = () => {
    const req = open.result.transaction('drafts').objectStore('drafts').count();
    req.onsuccess = () => { open.result.close(); resolve(req.result); };
  };
}));

async function open(browser: Browser, path: string, { withoutWebSocket = false } = {}): Promise<Page> {
  const context = await browser.newContext();
  await context.addInitScript((isBlocked) => {
    localStorage.setItem('sketchgit_prefs', JSON.stringify({ name: 'Tester', color: '#7c6eff' }));
    if (!isBlocked) return;
    window.WebSocket = new Proxy(window.WebSocket, {
      construct: (target, args: [string]) => new target(args[0].includes('/ws?') ? 'ws://localhost:1/' : args[0]),
    });
  }, withoutWebSocket);
  const page = await context.newPage();
  await openApp(page, path);
  return page;
}

async function committedObjects(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const room = new URL(location.href).searchParams.get('room');
    const res = await fetch(`/api/rooms/${room}/commits?canvas=true&take=1`);
    const { commits } = await res.json() as { commits: { canvas: string }[] };
    return (JSON.parse(commits[0].canvas) as { objects: unknown[] }).objects.length;
  });
}

for (const withoutWebSocket of [false, true]) {
  test(`unsaved changes come back after closing the tab${withoutWebSocket ? ' without a live connection' : ''}`, async ({ browser }) => {
    test.setTimeout(90_000);
    const room = `draft-${Date.now()}-${Number(withoutWebSocket)}`;
    const first = await open(browser, `/?room=${room}`, { withoutWebSocket });
    await drawRectangle(first, 80);
    await expect.poll(() => draftCount(first)).toBe(1);
    const context = first.context();
    await first.close();

    // A room without commits.
    const page = await context.newPage();
    await openApp(page, `/?room=${room}`);
    const bar = page.locator('#draftBar');
    await expect(bar).toContainText('are back', { timeout: 20_000 });
    await bar.getByRole('button', { name: 'Commit' }).click();
    await page.locator('#commitMsg').fill('one');
    const saved = page.waitForResponse((res) => res.request().method() === 'POST' && res.url().endsWith('/commits'));
    await page.getByRole('button', { name: 'Save a new commit with the' }).click();
    expect((await saved).status()).toBe(201);
    await expect(bar).toHaveCount(0);
    expect(await committedObjects(page)).toBe(1);
    await expect.poll(() => draftCount(page)).toBe(0);

    await page.reload();
    await expect(page.getByText('one', { exact: true })).toBeVisible({ timeout: 20_000 });
    await expect(bar).toHaveCount(0);

    // On top of a commit, closed right away.
    await drawRectangle(page, 250);
    await page.reload();
    await expect(bar).toContainText('are back', { timeout: 20_000 });
    await expect(page.locator('#dirty')).not.toHaveClass(/hide/);
    await bar.getByRole('button', { name: 'Discard' }).click();
    await page.locator('#confirmModalOkBtn').click();
    await expect(page.locator('#dirty')).toHaveClass(/hide/);
    await expect.poll(() => draftCount(page)).toBe(0);
    await context.close();
  });
}

test('signing out removes the draft, and a viewer gets none', async ({ browser }) => {
  test.setTimeout(90_000);
  const room = `draft-private-${Date.now()}`;
  const owner = await (await browser.newContext()).newPage();
  await owner.goto('/auth/register');
  await owner.getByLabel(/name/i).fill('Owner');
  await owner.getByLabel(/email/i).fill(`draft+${Date.now()}@example.com`);
  await owner.getByLabel(/password/i).fill('E2EPassword123!');
  await owner.getByRole('button', { name: /create|register|sign up/i }).click();
  await expect(owner).not.toHaveURL(/auth/, { timeout: 20_000 });
  await openApp(owner, `/?room=${room}`);

  const visitor = await open(browser, `/?room=${room}`);
  await drawRectangle(visitor, 80);
  await expect.poll(() => draftCount(visitor)).toBe(1);

  expect((await owner.request.patch(`/api/rooms/${room}`, { data: { isPublic: false } })).status()).toBe(200);
  const created = await owner.request.post(`/api/rooms/${room}/share-links`, { data: { scope: 'ROOM', permission: 'VIEW' } });
  const { pathname, search } = new URL(((await created.json()) as { url: string }).url);
  await visitor.request.get(pathname + search, { maxRedirects: 0 });
  await openApp(visitor, `/?room=${room}`);
  await expect(visitor.locator('#readOnlyBadge')).toBeVisible();
  await expect(visitor.locator('#draftBar')).toHaveCount(0);

  await drawRectangle(owner, 80);
  await expect.poll(() => draftCount(owner)).toBe(1);
  await owner.getByRole('button', { name: 'Sign out of SketchGit' }).click();
  await expect.poll(() => draftCount(owner).catch(() => -1), { timeout: 20_000 }).toBe(0);
});
