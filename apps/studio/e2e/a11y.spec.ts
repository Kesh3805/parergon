import { expect, test } from "@playwright/test";
import { ask, axe, prefs, settled } from "./helpers";

const TABS = ["source", "nodes", "events", "data", "diagnostics", "actions", "export"];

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
    for (const tab of TABS) {
      await page.locator(`#tab-${tab}`).click();
      expect(await axe(page), tab).toEqual([]);
    }
  });
}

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
  await page.getByRole("button", { name: "Keyboard shortcuts" }).click();
  expect(await axe(page), "shortcuts").toEqual([]);
});
