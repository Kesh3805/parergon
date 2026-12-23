import { expect, test } from "@playwright/test";
import { ask, axe, prefs, settled } from "./helpers";

const TABS = ["source", "nodes", "events", "data", "diagnostics", "export"];

for (const theme of ["light", "dark"] as const) {
  test(`chat and every devtools tab have no axe violations (${theme})`, async ({ page }) => {
    test.setTimeout(120_000);
    await prefs(page, { speed: "instant", theme });
    await page.goto("/");
    await settled(page);
    await page.getByRole("button", { name: "Summarize revenue growth with a source link" }).click();
    await settled(page);
    await ask(page, "what is the weather in Paris");
    await settled(page);
    // Neither of those answers can call an action, so there is no tab about them.
    await expect(page.locator("#tab-actions")).toHaveCount(0);
    for (const tab of TABS) {
      await page.locator(`#tab-${tab}`).click();
      expect(await axe(page), tab).toEqual([]);
    }
  });
}

test("the Actions tab is there for an answer that can call one", async ({ page }) => {
  await page.goto("/#s=agent&p=999");
  await page.locator("#tab-actions").click();
  expect(await axe(page)).toEqual([]);
});

test("the inspector, palette and shortcuts sheet have no axe violations", async ({ page }) => {
  await prefs(page, { speed: "instant" });
  await page.goto("/");
  await settled(page);
  await page.getByRole("button", { name: "Inspect", exact: true }).click();
  await page.locator(".answer .prg-kpi").first().click();
  expect(await axe(page), "inspector").toEqual([]);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Control+k");
  expect(await axe(page), "palette").toEqual([]);
  await page.keyboard.press("Escape");
  await page.locator("body").press("?");
  await expect(page.locator(".shortcuts")).toBeVisible();
  expect(await axe(page), "shortcuts").toEqual([]);
});
