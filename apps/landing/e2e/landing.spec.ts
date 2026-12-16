import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const axe = async (page: Page) => (await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`);

for (const colorScheme of ["light", "dark"] as const) {
  test(`reads well to everyone, ${colorScheme}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(await axe(page)).toEqual([]);
    await page.getByRole("button", { name: "It types its own" }).click();
    expect(await axe(page)).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test("dragging June changes the answer and not the plan", async ({ page }) => {
  await page.goto("/");
  const total = page.locator(".work .prg-kpi-value");
  await expect(total).toHaveText("$2,747,000");
  const slider = page.getByRole("slider", { name: "June revenue, in your database" });
  await slider.press("End");
  await expect(total).toHaveText("$3,125,000");
  await expect(slider).toHaveAttribute("aria-valuetext", "$900,000");
});

test("a typed figure is refused by the engine, and the reason is the engine's", async ({ page }) => {
  await page.goto("/");
  const framed = page.locator(".framed");
  await expect(framed.getByText("$1,520,000")).toBeVisible();
  await page.getByRole("button", { name: "It types its own" }).click();
  await expect(framed.getByText("Part of this answer could not be shown.")).toBeVisible();
  await expect(framed.getByText("Next quarter should come in a little higher.")).toBeVisible();
  await expect(framed).not.toContainText("9,000,000");
  await expect(page.locator(".verdict code").last()).toContainText(/bind|data/i);
  // And what it does not check is said, not left to be found out.
  await page.getByRole("button", { name: "It says it in a sentence" }).click();
  await expect(framed).toContainText("$9,000,000");
  await expect(page.locator(".verdict")).toContainText("does not check");
});

test("a receipt whose total is wrong says so", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".wall")).toContainText("The lines here add up to $239.82, not $259.82.");
});

test("every business shows its own cards, each drawn", async ({ page }) => {
  await page.goto("/");
  const trades = page.getByRole("group", { name: "Business" }).getByRole("button");
  for (const trade of await trades.all()) {
    await trade.click();
    await expect(trade).toHaveAttribute("aria-pressed", "true");
    expect(await page.locator(".wall .prg-surface").count()).toBeGreaterThan(0);
    await expect(page.locator(".wall")).not.toContainText("could not be shown");
  }
});

test("the same answer is there twice, as text and as an interface", async ({ page }) => {
  await page.goto("/");
  const before = page.getByRole("figure", { name: "Before" });
  const after = page.getByRole("figure", { name: "After" });
  await expect(before).toContainText("Team costs $760 a month");
  await expect(before.locator(".prg-surface")).toHaveCount(0);
  await expect(after.getByRole("table", { name: "What each plan includes" })).toBeVisible();
  // Beside each other where there is room, one above the other where there is not.
  const [left, right] = [(await before.boundingBox())!, (await after.boundingBox())!];
  expect(right.x).toBeGreaterThan(left.x + left.width);
  await page.setViewportSize({ width: 390, height: 844 });
  expect((await after.boundingBox())!.y).toBeGreaterThan((await before.boundingBox())!.y);
});

test("an old link to a conversation still finds it", async ({ page }) => {
  await page.goto("/#c=analysis");
  await page.waitForURL(/showcase\/#c=analysis$/);
});

test("nothing is cut off from a phone to a wide screen", async ({ page }) => {
  for (const width of [320, 390, 768, 1024, 1440, 2200]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${width}px`).toBeLessThanOrEqual(0);
  }
});

test("it reads without script", async ({ browser }) => {
  const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("The model makes the frame. The numbers are yours.");
  await expect(page.locator(".work .prg-kpi-value")).toHaveText("$2,747,000");
  await page.close();
});
