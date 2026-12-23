/** The answers a visitor can ask for, the layout picked from data, and the follow-ups. Totals are summed by hand from the rows in asks.ts. */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const axe = async (page: Page) => (await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`);
const QUESTIONS = { "How did sales do?": "$2,747,000", "Plan a Lisbon trip": "2 h 45 min", "Find me a tent": "Save $36", "Is everything up?": "99.94%" };
const work = (page: Page) => page.locator(".work");
const press = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click();

test("each question is answered as an interface, as text and as JSON", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  for (const [question, drawn] of Object.entries(QUESTIONS)) {
    await press(page, question);
    await press(page, "Parergon");
    await expect(work(page)).toContainText(drawn);
    await expect(work(page)).not.toContainText("could not be shown");
    await press(page, "Plain text");
    await expect(work(page).locator(".prg-surface")).toHaveCount(0);
    await expect(work(page).locator("strong").first()).toBeVisible();
    await press(page, "JSON");
    await expect(work(page).getByRole("region", { name: "This answer as JSON" })).toContainText('"path"');
  }
});

test("an answer arrives a piece at a time, and a new question stops the last", async ({ page }) => {
  await page.goto("/");
  await press(page, "Plan a Lisbon trip");
  // The words come before the plan does.
  await expect(work(page)).toContainText("Fly out");
  await expect(work(page)).toContainText("MD 218");
  await press(page, "Find me a tent");
  await press(page, "Is everything up?");
  await expect(work(page)).toContainText("Payments had two bad days early on and has been steady since.");
  await expect(work(page)).toContainText("99.94%");
  await expect(work(page)).not.toContainText("tent");
});

test("the layout follows the shape of the data, and says why", async ({ page }) => {
  await page.goto("/");
  const picks = page.locator(".picks");
  for (const [name, says, drawn] of [
    ["Six months", "It draws a line chart", ".prg-surface svg path"],
    ["Months out of order", "It draws a table", "table:visible"],
    ["Three regions", "It draws a donut", ".prg-surface svg"],
    ["Eight stores", "It draws bars and a table", "table:visible"],
    ["A to-do list", "It draws a checklist", ".prg-surface li"],
    ["One figure", "It draws a figure", ".prg-surface"],
  ] as const) {
    await press(page, name);
    await expect(picks.getByRole("status")).toContainText(says);
    await expect(picks.locator(`.live ${drawn}`).first()).toBeVisible();
  }
});

for (const order of [["Compare with last year", "Break June down by product"], ["Break June down by product", "Compare with last year"]]) {
  test(`follow-ups keep the region that was picked: ${order[0]} first`, async ({ page }) => {
    await page.goto("/");
    const answer = page.locator(".grows .live");
    await expect(answer).toContainText("$1,061,000");
    await answer.getByRole("radio", { name: "South" }).click();
    await expect(answer).toContainText("$731,000");
    for (const question of order) {
      await page.getByRole("button", { name: question }).focus();
      await page.keyboard.press("Enter");
      await expect(page.locator(".grows > figure > figcaption")).toContainText(question);
      // The button is gone, and the keyboard is not sent back to the top of the page.
      expect(await page.evaluate(() => document.activeElement === document.body)).toBe(false);
    }
    await expect(answer).toContainText("$731,000");
    await expect(answer).toContainText("$56,000");
    await expect(answer).toContainText("$61,000"); // Backpacks in the South, in June
    await press(page, "Start again");
    await expect(answer).toContainText("$1,061,000");
    await expect(answer).not.toContainText("June, by product");
  });
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`every state reads well to everyone, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.goto("/");
    await press(page, "Compare with last year");
    await press(page, "Break June down by product");
    for (const view of ["Plain text", "JSON", "Parergon"]) {
      for (const question of Object.keys(QUESTIONS)) await press(page, question);
      await press(page, view);
      expect(await axe(page), view).toEqual([]);
    }
  });
}

test("every answer fits, from the narrowest phone up", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    for (const question of Object.keys(QUESTIONS)) {
      await press(page, question);
      const wide = await page.evaluate(() => [...document.querySelectorAll(".work, .shown, .work .prg-surface, .work .switch button, .live")].filter((el) => el.getBoundingClientRect().right > innerWidth + 0.5 || el.scrollWidth > el.clientWidth + 1).map((el) => el.className));
      expect(wide, `${question} at ${width}px`).toEqual([]);
    }
  }
});

test("the code on the page is what draws the first answer", async ({ page }) => {
  await page.goto("/");
  const types = (within: string) => page.locator(`${within} .prg-surface [class^="prg-"]`).evaluateAll((all) => all.map((el) => el.className));
  expect((await types(".work")).length).toBeGreaterThan(5);
  expect(await types(".start .live")).toEqual(await types(".work"));
  await expect(page.locator(".work")).toContainText("Parergon picked this layout from the data.");
  await press(page, "Plan a Lisbon trip");
  await expect(page.locator(".work")).toContainText("This layout is a plan, as a model would write it.");
});
