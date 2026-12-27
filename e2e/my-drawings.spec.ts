/** Drawings get a name, can be told apart, and can be deleted or left. */
import { test, expect, type Browser, type BrowserContext, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { Client } from 'pg';
import { openApp } from './openApp';

async function signUp(browser: Browser, name: string): Promise<{ context: BrowserContext; page: Page; id: string }> {
  const context = await browser.newContext({ viewport: { width: 360, height: 740 } });
  await context.addInitScript(() => {
    localStorage.setItem('sketchgit_prefs', JSON.stringify({ name: 'E2E', color: '#7c6eff' }));
  });
  const page = await context.newPage();
  const email = `${name}-${Date.now()}@example.com`;
  const password = 'E2ePassword123!';
  expect((await page.request.post('/api/auth/register', { data: { email, password, name } })).status()).toBe(201);
  await page.goto('/auth/signin');
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/password/i).fill(password);
  await page.getByRole('button', { name: /^sign in$/i }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/auth'));
  const session = (await (await page.request.get('/api/auth/session')).json()) as { user: { id: string } };
  return { context, page, id: session.user.id };
}

async function addMember(room: string, userId: string): Promise<void> {
  const database = new Client({ connectionString: process.env.DATABASE_URL });
  await database.connect();
  try {
    await database.query(
      'INSERT INTO "RoomMembership" ("roomId", "userId", role) VALUES ($1, $2, \'EDITOR\')', [room, userId]);
  } finally {
    await database.end();
  }
}

const commit = (sha: string) => ({
  type: 'commit', clientId: 'old-tab', sha,
  commit: { parent: null, parents: [], branch: 'main', message: 'late', canvas: '{"objects":[]}' },
});

test('name, open, delete and leave drawings', async ({ browser }) => {
  test.setTimeout(120_000);
  const owner = await signUp(browser, 'owner');
  const member = await signUp(browser, 'member');
  const stranger = await signUp(browser, 'stranger');
  const signedOut = await browser.newContext();
  const [kitchen, garden] = [`e2e-kitchen-${Date.now()}`, `e2e-garden-${Date.now()}`];
  try {
    for (const room of [kitchen, garden]) {
      await openApp(owner.page, `/?room=${room}`);
      await expect.poll(async () => (await owner.page.request.get(`/api/rooms/${room}`)).status()).toBe(200);
    }
    await addMember(kitchen, member.id);
    for (const [room, name] of [[kitchen, 'Küche'], [garden, 'Garten']]) {
      expect((await owner.page.request.patch(`/api/rooms/${room}`, { data: { name } })).status()).toBe(200);
    }

    // Only the owner renames and deletes.
    for (const [request, status] of [[stranger.page.request, 403], [member.page.request, 403], [signedOut.request, 401]] as const) {
      expect((await request.patch(`/api/rooms/${kitchen}`, { data: { name: 'Mine' } })).status()).toBe(status);
      expect((await request.delete(`/api/rooms/${kitchen}`)).status()).toBe(status);
    }
    expect((await owner.page.request.delete(`/api/rooms/${kitchen}/members/me`)).status()).toBe(409);

    // The member has it open while it is deleted.
    await openApp(member.page, `/?room=${kitchen}`);
    await expect(member.page).toHaveTitle('Küche · SketchGit');

    await owner.context.addCookies([{ name: 'NEXT_LOCALE', value: 'de', url: owner.page.url() }]);
    await owner.page.goto('/dashboard');
    await expect(owner.page.getByRole('heading', { name: 'Küche' })).toBeVisible();
    // The page is laid out, and a long list can be scrolled.
    await expect(owner.page.locator('article').first()).toHaveCSS('padding-top', '20px');
    await expect(owner.page.locator('body')).toHaveCSS('overflow-y', 'auto');
    await owner.page.getByRole('button', { name: '„Garten“ umbenennen' }).click();
    await owner.page.getByLabel('Name').fill('Vorgarten');
    await owner.page.getByLabel('Name').press('Enter');
    await expect(owner.page.getByRole('heading', { name: 'Vorgarten' })).toBeVisible();
    await expect(owner.page.getByRole('button', { name: '„Vorgarten“ umbenennen' })).toBeFocused();
    await expect(owner.page.locator('body')).not.toContainText(/Delete|Rename|Sign out|Updated|Public/);

    await owner.page.getByRole('button', { name: '„Küche“ löschen' }).click();
    const dialog = owner.page.getByRole('dialog');
    await expect(dialog).toContainText('2 Personen haben Zugriff.');
    const axe = await new AxeBuilder({ page: owner.page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(axe.violations).toEqual([]);
    await dialog.getByRole('button', { name: 'Zeichnung löschen' }).click();
    await expect(owner.page.getByRole('heading', { name: 'Küche' })).toBeHidden();
    await expect(owner.page.getByRole('heading', { name: 'Vorgarten' })).toBeVisible();

    await expect(member.page.locator('#accessNotice')).toContainText('This drawing was deleted.');

    // Neither the open tab, nor a late change, nor the old link brings it back.
    for (const request of [owner.page.request, member.page.request, signedOut.request]) {
      expect((await request.post(`/api/rooms/${kitchen}/commits`, { data: commit('a1b2c3d4') })).status()).toBe(410);
    }
    expect((await owner.page.request.delete(`/api/rooms/${kitchen}`)).status()).toBe(404);
    await openApp(member.page, `/?room=${kitchen}`);
    await expect(member.page.locator('#accessNotice')).toContainText('This drawing was deleted.');
    expect((await owner.page.request.get(`/api/rooms/${kitchen}`)).status()).toBe(410);

    // A member leaves; the drawing stays with the owner.
    await addMember(garden, member.id);
    await member.page.goto('/dashboard');
    await member.page.getByRole('button', { name: 'Leave “Vorgarten”' }).click();
    await member.page.getByRole('button', { name: 'Leave drawing' }).click();
    await expect(member.page.getByRole('heading', { name: 'Vorgarten' })).toBeHidden();
    expect((await owner.page.request.get(`/api/rooms/${garden}`)).status()).toBe(200);
  } finally {
    for (const context of [owner.context, member.context, stranger.context, signedOut]) await context.close();
  }
});
