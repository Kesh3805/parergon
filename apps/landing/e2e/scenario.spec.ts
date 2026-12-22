/**
 * The answer on the first screen. The figures expected here are worked out by hand:
 * $3,200 + $450 is $3,650 a month; six months off and two to find work are 8; $30,000 less $29,200 leaves $800.
 */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const CLIENT = "What if I keep one client?";
const LIMITS = "How close is it?";
const COVER = "Health cover a month";

const axe = async (page: Page) => (await new AxeBuilder({ page }).analyze()).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`);
const verdict = (page: Page) => page.locator(".work .runway-said");
const slider = (page: Page, name: string) => page.locator(".work").getByRole("slider", { name, exact: true });
/** One number with its slider, its label and whose it is. */
const row = (page: Page, name: string) => page.locator(".assume").filter({ has: page.getByRole("slider", { name, exact: true }) });
const whose = (page: Page, name: string) => row(page, name).locator(".whose");
const ask = (page: Page, question: string) => page.locator(".next").getByRole("button", { name: question }).click();
const limit = (page: Page, name: string) => page.locator(".limits li").filter({ hasText: name }).locator("b");

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
});

test("the first answer adds up, and shows its sums", async ({ page }) => {
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Answers you can change.");
  await expect(page.locator(".asked .ask")).toHaveCount(1);
  await expect(verdict(page)).toHaveText("Yes, with $800 to spare.");
  await expect(page.locator(".runway-why")).toHaveText("$30,000 has to last 8 months at $3,650 a month.");
  await page.locator(".work").getByText("Show the sums").click();
  const need = page.locator(".prg-calculation").filter({ hasText: "What it takes" }).filter({ hasText: "$29,200" });
  await expect(need.first()).toBeVisible();
});

test("every number says whose it is, and can go back", async ({ page }) => {
  for (const name of ["Spending a month", "Time off"]) await expect(whose(page, name), name).toHaveText("You said");
  for (const name of [COVER, "Finding work after"]) await expect(whose(page, name), name).toHaveText("My guess");
  await slider(page, COVER).fill("500");
  await expect(whose(page, COVER)).toHaveText("You set this");
  await expect(verdict(page)).toHaveText("Yes, with $400 to spare.");
  // The others are still whose they were.
  await expect(whose(page, "Finding work after")).toHaveText("My guess");
  await expect(whose(page, "Time off")).toHaveText("You said");
  await row(page, COVER).getByRole("button", { name: "Back to $450" }).click();
  await expect(slider(page, COVER)).toHaveValue("450");
  await expect(whose(page, COVER)).toHaveText("My guess");
  await expect(verdict(page)).toHaveText("Yes, with $800 to spare.");
});

test("when the money runs out, it says no and in which month", async ({ page }) => {
  await slider(page, COVER).fill("550"); // $3,750 for 8 months is all of it
  await expect(verdict(page)).toHaveText("Yes, to the last dollar.");
  await slider(page, COVER).fill("575"); // $30,000 at $3,775 lasts 7.9 months
  await expect(verdict(page)).toHaveText("No, it runs out in month 8.");
  await expect(page.locator(".runway")).toHaveAttribute("data-short", "true");
  await slider(page, COVER).fill("1500"); // at $4,700, 6.4 months
  await expect(verdict(page)).toHaveText("No, it runs out in month 7.");
  await expect(page.locator(".runway").getByRole("img")).toHaveAccessibleName(/to \u2212\$7,600 over 8 months/);
});

test("it works from the keyboard", async ({ page }) => {
  const cover = slider(page, COVER);
  await cover.focus();
  await page.keyboard.press("ArrowRight");
  await expect(cover).toHaveAttribute("aria-valuetext", "$475");
  await expect(verdict(page)).toHaveText("Yes, with $600 to spare.");
  await page.keyboard.press("End");
  await expect(verdict(page)).toHaveText("No, it runs out in month 7.");
  await page.keyboard.press("Tab");
  await expect(row(page, COVER).getByRole("button", { name: "Back to $450" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(verdict(page)).toHaveText("Yes, with $800 to spare.");
  await page.locator(".next").getByRole("button", { name: CLIENT }).focus();
  await page.keyboard.press("Enter");
  await expect(verdict(page)).toHaveText("Yes, with $10,400 to spare.");
  // The button pressed is gone; the next Tab must not start again from the top of the page.
  expect(await page.evaluate(() => document.activeElement === document.body)).toBe(false);
});

for (const order of [[CLIENT, LIMITS], [LIMITS, CLIENT]]) {
  test(`follow-ups grow the same answer and keep what was changed: ${order.join(" then ")}`, async ({ page }) => {
    await slider(page, COVER).fill("500");
    for (const question of order) {
      await ask(page, question);
      await expect(page.locator(".asked .ask").last()).toHaveText(question);
      await expect(page.locator(".next").getByRole("button", { name: question })).toHaveCount(0);
      await expect(slider(page, COVER)).toHaveValue("500");
      await expect(whose(page, COVER)).toHaveText("You set this");
    }
    await expect(page.locator(".asked .ask")).toHaveCount(3);
    await expect(page.locator(".work .prg-message")).toHaveCount(1);
    // $3,700 less the client's $1,200 is $2,500; for 8 months, $20,000.
    await expect(whose(page, "Client pays a month")).toHaveText("My guess");
    await expect(verdict(page)).toHaveText("Yes, with $10,000 to spare.");
    await expect(limit(page, "One client")).toHaveText("nothing at all");
    await expect(page.locator(".work")).not.toContainText("could not be shown");
    await page.getByRole("button", { name: "Start again" }).click();
    await expect(page.locator(".asked .ask")).toHaveCount(1);
    await expect(page.locator(".limits")).toHaveCount(0);
    await expect(slider(page, "Client pays a month")).toHaveCount(0);
    await expect(slider(page, COVER)).toHaveValue("450");
    await expect(verdict(page)).toHaveText("Yes, with $800 to spare.");
    for (const question of order) await expect(page.locator(".next").getByRole("button", { name: question })).toBeVisible();
  });
}

test("a limit is where the answer changes", async ({ page }) => {
  await ask(page, LIMITS);
  for (const [name, short, text, past] of [
    ["Spending a month", "Spending", "$3,300 or less", 50],
    [COVER, "Health cover", "$550 or less", 25],
    ["Time off", "Time off", "6 months or less", 1],
    ["Finding work after", "Finding work", "2 months or less", 1],
  ] as const) {
    await expect(limit(page, short)).toHaveText(text);
    const at = Number(text.replace(/\D/g, ""));
    const start = await slider(page, name).inputValue();
    await slider(page, name).fill(String(at));
    await expect(verdict(page), `${name} at its limit`).toHaveText(/^Yes/);
    await slider(page, name).fill(String(at + past));
    await expect(verdict(page), `${name} past its limit`).toHaveText(/^No/);
    await expect(page.locator(".limits h3")).toHaveText("It would work if");
    await slider(page, name).fill(start);
    await expect(verdict(page)).toHaveText("Yes, with $800 to spare.");
  }
});

test("the page shows what a follow-up sends", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "A follow-up changes the answer. It doesn’t start over." })).toBeVisible();
  // Before one is asked, the first is shown: its slider, the two sums it alters, and the parts that list them.
  const sent = page.getByRole("region", { name: "What the follow-up sends" }).locator("code");
  await expect(sent).toHaveCount(6);
  for (const id of ["note", "numbers", "client", "cost", "net", "sums"]) await expect(sent.filter({ hasText: `{"id":"${id}"` }), id).toHaveCount(1);
  await expect(sent.filter({ hasText: "Client pays a month" })).toHaveCount(1);
  // This one adds a part, says so, and lists it. The numbers are not sent again.
  await ask(page, LIMITS);
  await expect(sent).toHaveCount(3);
  await expect(sent.filter({ hasText: '{"id":"limits"' })).toHaveCount(1);
  await expect(sent.filter({ hasText: '"Assumption"' })).toHaveCount(0);
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`reads well to everyone at every stage, ${colorScheme}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.goto("/");
    await expect(verdict(page)).toBeVisible();
    expect(await axe(page), "opening").toEqual([]);
    await slider(page, COVER).fill("1500");
    await expect(verdict(page)).toHaveText(/^No/);
    expect(await axe(page), "failing").toEqual([]);
    await ask(page, LIMITS);
    expect(await axe(page), "failing, with limits").toEqual([]);
    await ask(page, CLIENT);
    await page.locator(".work").getByText("Show the sums").click();
    await expect(page.locator(".prg-calculation").first()).toBeVisible();
    expect(await axe(page), "everything asked, sums open").toEqual([]);
    expect(errors).toEqual([]);
  });
}

test("nothing is cut off with everything asked and open", async ({ page }) => {
  await slider(page, COVER).fill("1500");
  await ask(page, CLIENT);
  await ask(page, LIMITS);
  await page.locator(".work").getByText("Show the sums").click();
  for (const width of [320, 390, 768, 1024, 1440, 2200]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${width}px`).toBeLessThanOrEqual(0);
    // The page clips what is too wide, so ask the answer's own parts as well.
    const wide = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>(".talk :is(.ask, .work, .assume, .runway, .limits li, .next button)")]
        .filter((el) => el.getBoundingClientRect().right > innerWidth + 0.5 || (el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1))
        .map((el) => el.className || el.textContent),
    );
    expect(wide, `${width}px`).toEqual([]);
  }
});

test("a client who pays for everything leaves the savings whole, and one who pays more adds to them", async ({ page }) => {
  await page.goto("/");
  await page.locator(".next").getByRole("button", { name: "What if I keep one client?" }).click();
  const client = page.getByRole("slider", { name: "Client pays a month" });
  await client.fill("3650");
  await expect(page.locator(".runway-said")).toHaveText("Yes, and your savings stay whole.");
  await client.fill("3700");
  await expect(page.locator(".runway-said")).toHaveText("Yes, and you'd still be saving.");
});

test("a limit its slider cannot reach is said to be no way out", async ({ page }) => {
  await page.goto("/");
  await page.locator(".next").getByRole("button", { name: "How close is it?" }).click();
  await page.getByRole("slider", { name: "Spending a month" }).fill("8000");
  await page.getByRole("slider", { name: "Health cover a month" }).fill("1500");
  await page.getByRole("slider", { name: "Finding work after" }).fill("3");
  await expect(page.locator(".limits li").filter({ hasText: "Time off" })).toContainText("can't fix it alone");
});

test("changing a number moves nothing else on the page", async ({ page }) => {
  await page.goto("/");
  const height = async () => (await page.locator(".work").boundingBox())!.height;
  const before = await height();
  await page.getByRole("slider", { name: "Health cover a month" }).fill("500");
  await expect(page.getByRole("button", { name: "Back to $450" })).toBeVisible();
  expect(await height()).toBe(before);
});
