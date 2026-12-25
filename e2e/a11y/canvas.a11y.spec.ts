/**
 * P082 – Accessibility audit (axe-core, WCAG 2.1 AA) of the main canvas app
 * shell (toolbar, topbar, timeline) — the drawing surface itself is excluded.
 *
 * See auth.a11y.spec.ts for why the AxeBuilder setup is duplicated per file
 * rather than shared — a confirmed Playwright loader limitation.
 */
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

function buildAxe(page: import("@playwright/test").Page) {
  return new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .exclude("canvas");
}

/** Opens the app and waits until it runs; the server-rendered shell alone lacks most content. */
async function openApp(page: import("@playwright/test").Page, path = "/") {
  await page.goto(path);
  await expect(page.locator("#liveInd")).toBeVisible({ timeout: 20_000 });
}

test.describe("Accessibility – canvas app shell", () => {
  test("home page (anonymous room) has no WCAG 2.1 AA violations", async ({ page }) => {
    await openApp(page);
    const results = await buildAxe(page).analyze();
    expect(results.violations).toEqual([]);
  });

  test("commit modal has no WCAG 2.1 AA violations while open", async ({ page }) => {
    await openApp(page);

    // Without a change there is nothing to commit and the dialog stays closed.
    await page.locator("#trect").click();
    await page.mouse.move(300, 200);
    await page.mouse.down();
    await page.mouse.move(380, 260, { steps: 4 });
    await page.mouse.up();
    await page.locator("#commitBtn").click();
    await expect(page.locator("#commitModal")).toBeVisible();
    await expect(page.locator("#commitModal")).toHaveCSS("opacity", "1");

    const results = await buildAxe(page).analyze();
    expect(results.violations).toEqual([]);
  });

  test("background menu has no WCAG 2.1 AA violations while open", async ({ page }) => {
    await openApp(page);
    await page.getByRole("button", { name: "Background" }).click();
    await expect(page.getByRole("radio", { name: "Paper" })).toBeVisible();
    const results = await buildAxe(page).analyze();
    expect(results.violations).toEqual([]);
  });

  test("dark theme has no WCAG 2.1 AA violations", async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: "THEME", value: "dark", url: baseURL! }]);
    await openApp(page);
    const results = await buildAxe(page).analyze();
    expect(results.violations).toEqual([]);
  });

  test("room with another person has no WCAG 2.1 AA violations", async ({ page, context }) => {
    const path = `/?room=a11y-${Date.now()}`;
    await openApp(page, path);
    await openApp(await context.newPage(), path);
    await expect(page.locator("#avatarRow").getByRole("listitem")).toHaveText("E");
    const results = await buildAxe(page).analyze();
    expect(results.violations).toEqual([]);
  });

  test.describe("first visit", () => {
    test.use({ storageState: { cookies: [], origins: [] } });

    test("name dialog has no WCAG 2.1 AA violations", async ({ page }) => {
      await openApp(page);
      await expect(page.locator("#nameModal")).toBeVisible();
      const results = await buildAxe(page).analyze();
      expect(results.violations).toEqual([]);
    });
  });
});
