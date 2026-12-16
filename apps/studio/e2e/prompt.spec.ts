import { expect, test } from "@playwright/test";
import { axe } from "./helpers";

test.describe("prompt for a model", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/#c=Prompt");
    await expect(page.getByRole("heading", { level: 2, name: "Prompt", exact: true })).toBeVisible();
  });

  test("describes the data and never repeats it", async ({ page }) => {
    const prompt = page.getByRole("region", { name: "Prompt text" });
    await expect(prompt).toContainText("- Parcel { data: DATA");
    await page.getByRole("button", { name: "Question", exact: true }).click();
    await expect(prompt).toContainText('"/parcel/carrier": text');
    await expect(prompt).toContainText("Question: Where is my parcel?");
    await expect(prompt).not.toContainText("Northpost");
    await page.locator("#prompt-catalog").selectOption("travel");
    await expect(prompt).toContainText("Question: When do I fly?");
    await expect(prompt).toContainText('"/flight": a record');
  });

  for (const theme of ["Light theme", "Dark theme"]) {
    test(`draws a pasted reply, or says what to tell the model, ${theme.toLowerCase()}`, async ({ page }) => {
      await page.getByRole("button", { name: theme, exact: true }).click();
      const reply = page.getByRole("textbox", { name: "Reply" });
      await reply.fill('Sure:\n```json\n{"text":"Here is where it is.","show":{"type":"Parcel","props":{"data":{"path":"/parcel"}}}}\n```');
      await expect(page.locator(".validity")).toHaveText("Accepted");
      await expect(page.locator(".catalog-stage")).toContainText("Northpost");
      expect(await axe(page)).toEqual([]);
      await reply.fill('{"show":{"type":"Kpi","props":{"label":"Late","value":12}}}');
      await expect(page.locator(".validity")).toHaveText("Needs another try");
      await expect(page.getByRole("list", { name: "What to tell the model" })).toContainText('Prop "value" must be bound to host data');
      await expect(page.locator(".catalog-stage")).not.toContainText("12");
      expect(await axe(page)).toEqual([]);
    });
  }

  test("every catalog's sample is one the engine accepts", async ({ page }) => {
    const catalogs = page.locator("#prompt-catalog");
    for (const value of await catalogs.locator("option").evaluateAll((all) => all.map((o) => (o as HTMLOptionElement).value))) {
      await catalogs.selectOption(value);
      await page.getByRole("button", { name: "Use a sample" }).click();
      await expect(page.locator(".validity"), value).toHaveText("Accepted");
      await expect(page.locator(".catalog-stage .prg-surface"), value).not.toBeEmpty();
    }
  });
});
