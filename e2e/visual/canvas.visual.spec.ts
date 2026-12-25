/**
 * P087 – Visual regression: empty canvas area, light and dark theme.
 */
import { test, expect } from "@playwright/test";

test.describe("Visual – canvas", () => {
  for (const theme of ["dark", "light"] as const) {
    test(`empty canvas (${theme})`, async ({ page, context, baseURL }) => {
      // Without a cookie the page follows the browser, which prefers light.
      await context.addCookies([{ name: "THEME", value: theme, url: baseURL! }]);
      await page.goto("/");
      // Shown once the app runs and is connected; before that, only the static shell is there.
      await expect(page.locator("#liveInd")).toBeVisible({ timeout: 20_000 });
      const canvas = page.locator("canvas").first();
      await expect(canvas).toBeVisible({ timeout: 10_000 });
      await expect(canvas).toHaveScreenshot(`canvas-empty-${theme}.png`, { maxDiffPixelRatio: 0.01 });
    });
  }
});
