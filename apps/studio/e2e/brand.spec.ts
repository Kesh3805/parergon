import { expect, test } from "@playwright/test";
import { axe, lastAnswer, prefs, settled } from "./helpers";

const BRANDS = ["Gallery", "Harbor", "Ember", "Graphite"];
const SAMPLES = ["Kpi", "Table", "LineChart", "Select", "Button", "Form", "Callout", "Tabs", "Checklist"];

test.describe("branded themes (PRD §12)", () => {
  test("a brand applies to answers and persists", async ({ page }) => {
    await prefs(page, { speed: "instant" });
    await page.goto("/");
    await settled(page);
    await page.locator("#chat-brand").selectOption({ label: "Ember" });
    const root = lastAnswer(page).locator(".prg-message");
    await expect(root).toHaveAttribute("data-parergon-brand", "Ember");
    await expect.poll(() => root.evaluate((el) => getComputedStyle(el).getPropertyValue("--prg-accent").trim())).toBe("#b23c17");
    await page.reload();
    await settled(page);
    await expect(lastAnswer(page).locator(".prg-message")).toHaveAttribute("data-parergon-brand", "Ember");
    await page.locator("#chat-brand").selectOption({ label: "Parergon" });
    await expect(lastAnswer(page).locator(".prg-message")).not.toHaveAttribute("data-parergon-brand");
  });

  for (const theme of ["light", "dark"] as const) {
    test(`every brand passes axe in the chat and the catalog (${theme})`, async ({ page }) => {
      test.setTimeout(180_000);
      await prefs(page, { speed: "instant", theme });
      await page.goto("/");
      await settled(page);
      for (const brand of BRANDS) {
        await page.locator("#chat-brand").selectOption({ label: brand });
        // A brand changes the answers and nothing around them; the rest is scanned in a11y.spec.ts.
        expect(await axe(page, ".chat-log"), `chat · ${brand}`).toEqual([]);
      }
      await page.getByRole("navigation", { name: "Studio spaces" }).getByRole("button", { name: "Catalog" }).click();
      for (const brand of BRANDS) {
        await page.locator("#catalog-brand").selectOption({ label: brand });
        for (const name of SAMPLES) {
          await page.locator(`[data-type="${name}"]`).click();
          await expect(page.locator(".catalog-stage .prg-message")).toHaveAttribute("data-parergon-brand", brand);
          expect(await axe(page, ".catalog-stage"), `${theme} · ${brand} · ${name}`).toEqual([]);
        }
      }
    });
  }
});
