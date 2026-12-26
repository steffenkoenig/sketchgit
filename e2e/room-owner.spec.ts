/** Whoever creates a room signed in manages it. */
import { test, expect, type Page } from '@playwright/test';
import { openApp } from './openApp';

async function register(page: Page) {
  await page.goto('/auth/register');
  await page.getByLabel(/name/i).fill('Owner');
  await page.getByLabel(/email/i).fill(`owner+${Date.now()}@example.com`);
  await page.getByLabel(/password/i).fill('E2EPassword123!');
  await page.getByRole('button', { name: /create|register|sign up/i }).click();
  await expect(page).not.toHaveURL(/auth/, { timeout: 20_000 });
}

test('the creator of a new room sees its members and shares it', async ({ page }) => {
  await register(page);
  await openApp(page, `/?room=owner-${Date.now()}`);

  await page.getByRole('button', { name: 'Open room members dialog' }).click();
  const members = page.getByRole('dialog', { name: 'Room Members' });
  await expect(members.getByRole('combobox')).toHaveValue('OWNER');
  await expect(members.getByRole('combobox')).toBeDisabled();
  await members.getByRole('button', { name: 'Close' }).click();

  await page.getByRole('button', { name: 'Open share links dialog' }).click();
  const share = page.locator('.overlay.open');
  await expect(share.getByRole('note')).toContainText('This room is public');
  const created = page.waitForResponse((res) => res.url().endsWith('/share-links') && res.request().method() === 'POST');
  await share.getByText('Create Link').click();
  expect((await created).status()).toBe(201);
});

test('the owner makes a room private: visitors have to leave, guests of a link may look', async ({ page, browser }) => {
  await register(page);
  const room = `private-${Date.now()}`;
  await openApp(page, `/?room=${room}`);
  const visitor = await (await browser.newContext()).newPage();
  await openApp(visitor, `/?room=${room}`);

  await page.getByRole('button', { name: 'Open room settings' }).click();
  const settings = page.getByRole('dialog', { name: 'Room Settings' });
  await settings.getByRole('radio', { name: /Private/ }).check();
  await settings.getByRole('group').locator('..').getByRole('button', { name: 'Save' }).click();
  await expect(settings.getByRole('status')).toHaveText('The room is private now.');

  const notice = visitor.locator('#accessNotice');
  await expect(notice).toContainText('This room is private');
  await expect(notice.getByRole('link')).toHaveAttribute('href', new RegExp(`callbackUrl=.*${room}`));

  const created = await page.request.post(`/api/rooms/${room}/share-links`, { data: { scope: 'ROOM', permission: 'VIEW' } });
  const { pathname, search } = new URL(((await created.json()) as { url: string }).url);
  expect((await visitor.request.get(pathname + search, { maxRedirects: 0 })).status()).toBe(307);
  await openApp(visitor, `/?room=${room}`);
  await expect(visitor.locator('#readOnlyBadge')).toBeVisible();
  await expect(notice).toHaveCount(0);
});
