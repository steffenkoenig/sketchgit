/** The activity view of a room. */
import { test, expect } from '@playwright/test';
import { openApp } from './openApp';

test('the owner sees who did what, newest first, and closes the view by keyboard', async ({ page }) => {
  await page.goto('/auth/register');
  await page.getByLabel(/name/i).fill('Owner');
  await page.getByLabel(/email/i).fill(`activity+${Date.now()}@example.com`);
  await page.getByLabel(/password/i).fill('E2EPassword123!');
  await page.getByRole('button', { name: /create|register|sign up/i }).click();
  await expect(page).not.toHaveURL(/auth/, { timeout: 20_000 });
  await openApp(page, `/?room=activity-${Date.now()}`);

  await page.getByRole('button', { name: 'Open room settings' }).click();
  const settings = page.getByRole('dialog', { name: 'Room Settings' });
  await settings.getByRole('radio', { name: /Private/ }).check();
  await settings.getByRole('group').locator('..').getByRole('button', { name: 'Save' }).click();
  await expect(settings.getByRole('status')).toHaveText('The room is private now.');
  await page.keyboard.press('Escape');

  const opener = page.getByRole('button', { name: 'Activity: open the room history' });
  await opener.focus();
  await page.keyboard.press('Enter');
  const activity = page.getByRole('dialog', { name: 'Room activity' });
  await expect(activity.getByRole('listitem').first()).toContainText('Owner made the room private');
  await expect(activity.getByRole('listitem').filter({ hasText: 'joined' })).not.toHaveCount(0);
  await expect(activity.locator('time').first()).toHaveAttribute('title', /\d{4}/);

  await page.keyboard.press('Escape');
  await expect(activity).toBeHidden();
  await expect(opener).toBeFocused();
});
