import { expect, test } from "@playwright/test";
import { axe } from "./helpers";

test.describe("catalog", () => {
  test("every component renders a valid example, with no axe violations (PRD §14)", async ({ page }) => {
    test.setTimeout(240_000);
    await page.goto("/#c=Kpi");
    const items = page.getByRole("navigation", { name: "Components" }).getByRole("listitem");
    await expect(items).toHaveCount(30);
    const names = await items.locator("b").allTextContents();
    for (const theme of ["Light theme", "Dark theme"]) {
      await page.getByRole("button", { name: theme, exact: true }).click();
      for (const name of names) {
        await page.locator(`[data-type="${name}"]`).click();
        await expect(page.getByRole("heading", { level: 2, name, exact: true })).toBeVisible();
        await expect(page.locator(".validity"), name).toHaveText("Valid");
        await expect(page.locator(".catalog-stage .prg-message"), name).not.toBeEmpty();
        expect(await axe(page), `${theme} · ${name}`).toEqual([]);
      }
    }
  });

  test("filters components and keeps a permalink", async ({ page }) => {
    await page.goto("/#c=Table");
    await expect(page.getByRole("heading", { level: 2, name: "Table" })).toBeVisible();
    await page.getByRole("searchbox", { name: "Filter components" }).fill("chart");
    await expect(page.getByRole("navigation", { name: "Components" }).getByRole("listitem")).toHaveCount(3);
    await page.locator('[data-type="BarChart"]').click();
    await expect(page).toHaveURL(/#c=BarChart$/);
  });

  test("lists props from the schema and the engine's contract", async ({ page }) => {
    await page.goto("/#c=Kpi");
    const value = page.getByRole("row", { name: /^value/ });
    await expect(value).toContainText("number | null");
    await expect(value).toContainText("Must bind");
    await expect(page.locator(".contract")).toContainText("From label");
  });

  test("calls the host action from an example", async ({ page }) => {
    await page.goto("/#c=Button");
    await page.locator(".catalog-stage").getByRole("button", { name: "Export report" }).click();
    await expect(page.getByRole("status").filter({ hasText: "catalog.demo" })).toContainText('{"from":"Button"}');
  });

  test("switching spaces keeps the chat", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("navigation", { name: "Studio spaces" }).getByRole("button", { name: "Catalog" }).click();
    await expect(page.getByRole("navigation", { name: "Components" })).toBeVisible();
    await page.getByRole("navigation", { name: "Studio spaces" }).getByRole("button", { name: "Chat" }).click();
    await expect(page.getByRole("article", { name: "Answer to: Show revenue by region" })).toBeVisible();
  });
});
