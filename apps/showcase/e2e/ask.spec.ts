import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const reply = (page: Page) => page.locator(".turn").last();
async function open(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/ask/");
  await expect(reply(page).locator(".prg-surface")).toBeVisible();
  return errors;
}

test("an answer is changed where it stands, and changed back", async ({ page }) => {
  const errors = await open(page);
  await page.getByRole("button", { name: "Leave out Storage" }).click();
  await expect(reply(page).getByRole("heading", { name: "Leave out Storage" })).toBeVisible();
  const text = reply(page).locator(".prg-markdown").first();
  const before = await text.innerText();
  await reply(page).getByRole("button", { name: "Take away: without Storage" }).click();
  await expect(text).toContainText("Storage rose the most");
  await reply(page).getByRole("button", { name: "Back" }).click();
  await expect(text).toHaveText(before);
  expect(errors).toEqual([]);
});

test("rows of your own open with an answer", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Your own JSON" }).click();
  await page.locator("#json").fill(JSON.stringify([{ city: "Lyon", trips: 12 }, { city: "Porto", trips: 30 }, { city: "Ghent", trips: 7 }]));
  await page.locator(".go").click();
  await expect(reply(page)).toContainText("Porto is highest at 30, then Lyon at 12. All together: 49.");
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`has no accessibility faults, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await open(page);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
  });
}

test("fits a phone @responsive", async ({ page }) => {
  await open(page);
  for (const name of ["Orders", "Support tickets"]) {
    await page.locator(".convo", { hasText: name }).click();
    await expect(reply(page).locator(".prg-surface")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});
