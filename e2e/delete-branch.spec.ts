/**
 * Deleting a branch: it disappears for everybody, its commits stay.
 */
import { test, expect, type Page } from '@playwright/test';
import { openApp } from './openApp';

/** As the timeline shortens it */
const COMMIT_ON_IDEA = "Branch 'idea' cr…";

const branches = async (page: Page) => {
  await page.locator('#currentBranchBtn').click();
  const names = await page.locator('#branchListEl .bname').allTextContents();
  return names;
};
const closeList = (page: Page) => page.getByRole('button', { name: 'Close the branches dialog' }).click();

test('a deleted branch is gone for everybody and its commits stay', async ({ page, browser }) => {
  const saving = () => page.waitForResponse((res) => res.request().method() === 'POST' && res.url().endsWith('/commits'));
  await openApp(page);
  await page.locator('#trect').click();
  await page.mouse.move(200, 200);
  await page.mouse.down();
  await page.mouse.move(320, 280, { steps: 4 });
  await page.mouse.up();
  await page.locator('#commitBtn').click();
  await page.locator('#commitMsg').fill('first');
  const first = saving();
  await page.getByRole('button', { name: 'Save a new commit with the' }).click();
  await first;

  await branches(page);
  await page.locator('#branchModal .mbtn.ok').click();
  await page.locator('#newBranchName').fill('idea');
  const saved = saving();
  await page.locator('#branchCreateModal .mbtn.ok').click();
  expect((await saved).status()).toBe(201);

  const context = await browser.newContext();
  await context.addInitScript(() => localStorage.setItem('sketchgit_prefs', JSON.stringify({ name: 'Bert', color: '#7c6eff' })));
  const other = await context.newPage();
  await openApp(other, `/?room=${new URL(page.url()).searchParams.get('room')}`);
  await expect(other.getByText(COMMIT_ON_IDEA, { exact: true })).toBeVisible({ timeout: 20_000 });

  // The branch that is open cannot be deleted.
  expect(await branches(page)).toEqual(['main', 'idea']);
  await expect(page.getByRole('button', { name: /^Delete branch/ })).toHaveCount(0);
  await page.locator('.branch-item', { hasText: 'main' }).click();
  await other.locator('#currentBranchBtn').click();
  await other.locator('.branch-item', { hasText: 'main' }).click();

  await branches(page);
  await page.getByRole('button', { name: "Delete branch 'idea'" }).click();
  const deleted = page.waitForResponse((res) => res.url().endsWith('/branch') && (res.request().postData() ?? '').includes('"isDeleted":true'));
  await page.locator('#confirmModalOkBtn').click();
  expect((await deleted).status()).toBe(204);

  for (const person of [page, other]) {
    await expect.poll(async () => {
      const names = await branches(person);
      await closeList(person);
      return names;
    }, { timeout: 15_000 }).toEqual(['main']);
    await expect(person.getByText(COMMIT_ON_IDEA, { exact: true })).toBeVisible();
  }
  await page.reload();
  await expect(page.getByText(COMMIT_ON_IDEA, { exact: true })).toBeVisible({ timeout: 20_000 });
  expect(await branches(page)).toEqual(['main']);
  await context.close();
});
