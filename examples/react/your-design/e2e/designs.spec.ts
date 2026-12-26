import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { readdirSync, readFileSync } from "node:fs";

const TOOLS = ["Invoices", "Temperatures", "Jobs"];
const pick = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click();
const answer = (page: Page) => page.getByRole("article", { name: "Answer" });

for (const width of [1280, 390]) {
  test(`every design draws every tool, ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.goto("/");
    for (const tool of TOOLS) {
      await pick(page, tool);
      const numbers = [...(await page.locator("#json").inputValue()).matchAll(/: (-?\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]).toLocaleString("en-US"));
      for (const design of ["Meadow", "Ledger"]) {
        await pick(page, design);
        // A line's points are said in its label, as a reader who cannot see it would have them.
        const said = await answer(page).evaluate((a) => a.textContent + [...a.querySelectorAll("[aria-label]")].map((e) => e.getAttribute("aria-label")).join(" "));
        for (const n of numbers) expect(said, `${design}, ${tool}`).toContain(n);
        expect(await answer(page).innerHTML()).not.toContain("prg-");
        expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
        expect((await new AxeBuilder({ page }).analyze()).violations.map((v) => v.id)).toEqual([]);
      }
    }
    expect(errors).toEqual([]);
  });
}

test("a result nobody has seen is drawn in each design, and broken JSON is said to be", async ({ page }) => {
  await page.goto("/");
  await page.locator("#json").fill('{ "shipments": [{ "port": "Hull", "containers": 41 }, { "port": "Leith", "containers": 17 }] }');
  for (const design of ["Meadow", "Ledger", "Parergon"]) {
    await pick(page, design);
    await expect(answer(page)).toContainText("Leith");
    await expect(answer(page)).toContainText("17");
  }
  await page.locator("#json").fill("{ nope");
  await expect(answer(page)).toContainText("That is not JSON yet");
});

test("no adapter is long, and none knows a tool", () => {
  const adapters = readdirSync("src").filter((f) => f.endsWith(".adapter.tsx"));
  expect(adapters.length).toBe(2);
  for (const file of adapters) {
    const code = readFileSync(`src/${file}`, "utf8");
    expect(code.split("\n").length).toBeLessThan(100);
    expect(code).not.toMatch(/invoice|celsius|jobs|customer/i);
  }
});
