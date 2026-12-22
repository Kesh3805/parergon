import { expect, test } from "@playwright/test";
import { GROUPS } from "../src/everything";
import { axe } from "./helpers";

const TYPES = GROUPS.flatMap((g) => g.types);

test.describe("catalog", () => {
  // In parts, so they are scanned side by side: every component in one test takes minutes on a slow machine.
  const PARTS = 4;
  for (const theme of ["Light theme", "Dark theme"]) for (let part = 0; part < PARTS; part++) {
    test(`every component renders a valid example, with no axe violations, ${theme.toLowerCase()}, part ${part + 1} of ${PARTS} (PRD §14)`, async ({ page }) => {
      test.setTimeout(180_000);
      await page.goto("/#c=Kpi");
      const items = page.getByRole("navigation", { name: "Components" }).locator("section").getByRole("listitem");
      await expect(items).toHaveCount(TYPES.length);
      const names = await items.locator("b").allTextContents();
      await page.getByRole("button", { name: theme, exact: true }).click();
      // The whole page once; after that only what a choice changes. The list is the same each time.
      expect(await axe(page)).toEqual([]);
      for (const name of names.filter((_, i) => i % PARTS === part)) {
        await page.locator(`[data-type="${name}"]`).click();
        await expect(page.getByRole("heading", { level: 2, name, exact: true })).toBeVisible();
        await expect(page.locator(".validity"), name).toHaveText("Valid");
        await expect(page.locator(".catalog-stage .prg-message"), name).not.toBeEmpty();
        expect(await axe(page, ".catalog-page"), name).toEqual([]);
      }
    });
  }

  test("filters components and keeps a permalink", async ({ page }) => {
    await page.goto("/#c=Table");
    await expect(page.getByRole("heading", { level: 2, name: "Table" })).toBeVisible();
    await page.getByRole("searchbox", { name: "Filter components" }).fill("chart");
    await expect(page.getByRole("navigation", { name: "Components" }).getByRole("listitem")).toHaveCount(4);
    await page.locator('[data-type="BarChart"]').click();
    await expect(page).toHaveURL(/#c=BarChart$/);
    // A link followed in the same tab opens what it names.
    await page.goto("/#c=DonutChart");
    await expect(page.getByRole("heading", { level: 2, name: "DonutChart" })).toBeVisible();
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

test("editing a component's spec re-renders it, and the engine refuses what a model may not send", async ({ page }) => {
  await page.goto("/#c=Kpi");
  const stage = page.locator(".catalog-stage");
  const editor = page.getByRole("textbox", { name: "Kpi example spec" });
  await expect(stage.locator(".prg-kpi")).toBeVisible();
  const original = await editor.innerText();
  await editor.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.insertText(JSON.stringify({ data: {}, surface: { id: "kpi", revision: 0, rootId: "r", nodes: { r: { id: "r", type: "Kpi", props: { label: "Margin", value: 42 } } } } }));
  await expect(stage.locator(".prg-kpi")).toHaveCount(0);
  await expect(page.locator(".validity")).toContainText("error");
  await page.getByRole("button", { name: "Reset" }).click();
  await expect(stage.locator(".prg-kpi")).toBeVisible();
  expect(await editor.innerText()).toBe(original);
});
