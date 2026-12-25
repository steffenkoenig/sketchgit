/**
 * P087 – Visual regression: toolbar appearance, light and dark theme.
 */
import { test, expect } from "@playwright/test";

test.describe("Visual – toolbar", () => {
  for (const theme of ["dark", "light"] as const) {
    test(`toolbar default (${theme})`, async ({ page, context, baseURL }) => {
      // Without a cookie the page follows the browser, which prefers light.
      await context.addCookies([{ name: "THEME", value: theme, url: baseURL! }]);
      await page.goto("/");
      // Shown once the app runs and is connected; before that, only the static shell is there.
      await expect(page.locator("#liveInd")).toBeVisible({ timeout: 20_000 });
      const toolbar = page.getByRole("toolbar").first();
      await expect(toolbar).toBeVisible({ timeout: 10_000 });
      await expect(toolbar).toHaveScreenshot(`toolbar-default-${theme}.png`, { maxDiffPixelRatio: 0.01 });
    });
  }
});
