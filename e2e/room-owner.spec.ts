/** Whoever creates a room signed in manages it. */
import { test, expect } from '@playwright/test';
import { openApp } from './openApp';

test('the creator of a new room sees its members and shares it', async ({ page }) => {
  await page.goto('/auth/register');
  await page.getByLabel(/name/i).fill('Owner');
  await page.getByLabel(/email/i).fill(`owner+${Date.now()}@example.com`);
  await page.getByLabel(/password/i).fill('E2EPassword123!');
  await page.getByRole('button', { name: /create|register|sign up/i }).click();
  await expect(page).not.toHaveURL(/auth/, { timeout: 20_000 });

  await openApp(page, `/?room=owner-${Date.now()}`);

  await page.getByRole('button', { name: 'Open room members dialog' }).click();
  const members = page.getByRole('dialog', { name: 'Room Members' });
  await expect(members.getByRole('combobox')).toHaveValue('OWNER');
  await expect(members.getByRole('combobox')).toBeDisabled();
  await members.getByRole('button', { name: 'Close' }).click();

  await page.getByRole('button', { name: 'Open share links dialog' }).click();
  const share = page.locator('.overlay.open');
  await expect(share.getByRole('note')).toContainText('In a public room');
  const created = page.waitForResponse((res) => res.url().endsWith('/share-links') && res.request().method() === 'POST');
  await share.getByText('Create Link').click();
  expect((await created).status()).toBe(201);
});
