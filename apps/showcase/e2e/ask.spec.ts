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

test("the figure, the grouping and the month are changed above the answer", async ({ page }) => {
  const errors = await open(page);
  await page.getByRole("button", { name: "Orders", exact: true }).click();
  const [figure, by] = ["Figure", "Grouped by"].map((name) => reply(page).getByRole("combobox", { name }));
  await by!.selectOption("by market");
  await figure!.selectOption("Gross sales");
  await reply(page).getByRole("combobox", { name: "Time" }).selectOption("Oct 2026");
  await expect(reply(page).locator(".prg-markdown").first()).toContainText("Germany is highest");
  await expect(reply(page).locator(".prg-ask-choice > span")).toHaveText(["Gross sales", "by market", "Oct 2026"]);
  expect(errors).toEqual([]);
});

test("a word with two meanings says if it matters, and shows both", async ({ page }) => {
  const errors = await open(page);
  await page.getByRole("button", { name: "Orders", exact: true }).click();
  await page.getByRole("button", { name: "Which market has the highest sales, leaving out Germany?" }).click();
  await expect(reply(page)).toContainText("It changes the answer: Poland is highest by net sales, and Spain is highest by gross sales.");
  await reply(page).getByRole("button", { name: "Show both" }).click();
  await expect(reply(page)).toContainText("By net sales, Poland is highest");
  await expect(reply(page)).toContainText("By gross sales, it is Spain instead");
  // Taking a part away changes both.
  await reply(page).getByRole("button", { name: "Take away: without Germany" }).click();
  await expect(reply(page)).toContainText("By gross sales, Germany is highest too");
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

test("keeps its width in a bubble that is as wide as what it holds, and gives way in a narrow one", async ({ page }) => {
  await page.goto("ask/");
  const answer = page.locator(".prg-ask").last();
  await expect(answer).toBeVisible();
  const widths = await answer.evaluate((el) =>
    ["900px", "300px"].map((room) => {
      const [outer, bubble] = [document.createElement("div"), document.createElement("div")];
      outer.style.width = room;
      bubble.style.cssText = "width: fit-content";
      bubble.append(el.cloneNode(true));
      outer.append(bubble);
      document.body.append(outer);
      return Math.round(bubble.getBoundingClientRect().width);
    }),
  );
  expect(widths[0]).toBeGreaterThanOrEqual(600);
  expect(widths[1]).toBeLessThanOrEqual(300);
});

test("at its published address, the links out lead to the site and not into the showcase", async ({ page, baseURL }) => {
  const site = "https://parergon.ostriumlabs.org/";
  // The page works its links out from its own address, which only a page over https does.
  // This build keeps its files at the root, so everything of the site is answered from here.
  await page.route(`${site}**`, async (route) => {
    const path = new URL(route.request().url()).pathname.replace("/showcase/", "/");
    await route.fulfill({ response: await route.fetch({ url: `${baseURL}${path}` }) });
  });
  for (const at of ["showcase/ask/", "showcase/"]) {
    await page.goto(site + at);
    await expect(page.getByRole("link", { name: "Docs", exact: true }).first()).toHaveAttribute("href", `${site}docs/`);
    await expect(page.getByRole("link", { name: "Parergon home" }).first()).toHaveAttribute("href", site);
  }
});
