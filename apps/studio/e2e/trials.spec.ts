import { expect, test, type Page } from "@playwright/test";
import { axe, prefs } from "./helpers";

const KEY = "parergon.trials.v1";
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
interface Kept {
  person: string;
  answers: { order: number; session: number; ended: string; arm: string; answer?: string; seconds?: number; sure?: string; layout: string }[];
}
const kept = (page: Page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "null") as Kept | null, KEY);
const open = async (page: Page, view = "take-part") => {
  await page.goto(`/#t=${view}`);
  await expect(page.getByRole("heading", { level: 2, name: "Trials" })).toBeVisible();
};
const show = (page: Page) => page.getByRole("button", { name: "Show the figures" }).click();
const options = (page: Page) => page.getByRole("group", { name: "Your answer" }).getByRole("button");
const answer = async (page: Page, sure = "Fairly sure") => {
  await show(page);
  await options(page).first().click();
  await page.getByRole("button", { name: sure, exact: true }).click();
};

test.describe("trials", () => {
  test("a round: eight questions, each answer kept once, and nothing sent", async ({ page }) => {
    await open(page);
    const sent: string[] = [];
    page.on("request", (r) => r.method() !== "GET" && sent.push(r.url()));
    expect(await kept(page)).toBeNull();
    await page.getByRole("button", { name: "Start" }).click();
    for (let i = 0; i < 8; i++) {
      await expect(page.getByText(`${i + 1} of 8`)).toBeVisible();
      // The figures are not there to be studied before the clock starts.
      await expect(page.locator(".trials-stage")).toHaveCount(0);
      await show(page);
      await expect(page.locator(".trials-stage")).not.toContainText("could not be shown");
      await expect(page.locator(".trials-stage .prg-surface")).toBeVisible();
      await options(page).first().click();
      await page.getByRole("button", { name: "A guess" }).click();
    }
    await expect(page.getByRole("heading", { name: /^\d+ of 8 right$/ })).toBeFocused();
    const { person, answers } = (await kept(page))!;
    expect(person).toMatch(/^[0-9a-f-]{36}$/);
    expect(answers.map((a) => a.order)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(answers.filter((a) => a.arm === "control").length).toBe(4);
    for (const a of answers) expect(a).toMatchObject({ ended: "answered", sure: "guess", session: 0, layout: expect.stringMatching(/^[0-9a-f]{64}$/) });
    expect(sent).toEqual([]);

    await page.getByRole("button", { name: "See the results" }).click();
    await expect(page.getByRole("heading", { name: "8 answers from 1 person" })).toBeVisible();
    await expect(page.getByText("Pilot, no result")).toHaveCount(4);
    await page.getByRole("button", { name: "Take part" }).click();
    await page.getByRole("button", { name: "Answer eight more" }).click();
    await answer(page);
    expect((await kept(page))!.answers.at(-1)).toMatchObject({ session: 1, order: 0 });
  });

  test("a question that was opened and left is not asked again", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: "Start" }).click();
    const first = await page.locator(".trials-question").textContent();
    await page.reload();
    // Not yet opened, so it is still to come.
    await page.getByRole("button", { name: "Start" }).click();
    await expect(page.locator(".trials-question")).toHaveText(first!);
    await show(page);
    await page.reload();
    await page.getByRole("button", { name: "Carry on, 7 left" }).click();
    await expect(page.getByText("2 of 8")).toBeVisible();
    expect((await kept(page))!.answers).toEqual([expect.objectContaining({ order: 0, ended: "left" })]);
    await show(page);
    await page.getByRole("button", { name: "I can’t tell" }).click();
    await expect(page.getByText("3 of 8")).toBeVisible();
    expect((await kept(page))!.answers[1]).toMatchObject({ ended: "gave-up" });
  });

  test("the narrowest page that may take part names every bar", async ({ page }) => {
    await page.setViewportSize({ width: 720, height: 900 });
    await open(page);
    await page.getByRole("button", { name: "Start" }).click();
    for (let i = 0; i < 8; i++) {
      await show(page);
      const stage = page.locator(".trials-stage");
      await expect(stage.locator(".prg-surface")).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      // Every name that can be an answer can be read beside its bar or its row, with nothing pressed.
      const names = (await options(page).allTextContents()).filter((o) => !/can’t tell|%/.test(o));
      for (const n of names) await expect(stage.getByText(MONTHS.includes(n) ? n.slice(0, 3) : n, { exact: true }).filter({ visible: true }).first(), `${i} ${n}`).toBeVisible();
      for (const b of await options(page).all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await options(page).first().click();
      await page.getByRole("button", { name: "A guess" }).click();
    }
  });

  test("time runs out with a word before it and a word after", async ({ page }) => {
    await page.clock.install();
    await open(page);
    await page.getByRole("button", { name: "Start" }).click();
    await show(page);
    await page.clock.runFor(60_000);
    await expect(page.locator(".trials-hurry")).toHaveText("");
    await page.clock.runFor(32_000);
    await expect(page.locator(".trials-hurry")).toHaveText("30 seconds left");
    await page.clock.runFor(32_000);
    await expect(page.getByRole("heading", { name: "Time ran out" })).toBeFocused();
    expect((await kept(page))!.answers).toEqual([expect.objectContaining({ order: 0, ended: "late" })]);
    await page.getByRole("button", { name: "Next question" }).click();
    await expect(page.getByText("2 of 8")).toBeVisible();
    await expect(page.locator(".trials-hurry")).toHaveText("");
  });

  test("a double click answers one thing and opens nothing", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: "Start" }).dblclick();
    await expect(page.locator(".trials-stage")).toHaveCount(0);
    await page.getByRole("button", { name: "Show the figures" }).dblclick();
    await expect(page.locator(".trials-stage")).toBeVisible();
    // Where the figures are now is where the button was.
    await options(page).first().dblclick();
    await expect(page.getByText(/How sure are you\?$/)).toBeVisible();
    const [only] = (await kept(page))!.answers;
    expect(only).toMatchObject({ ended: "answered" });
    expect(only).not.toHaveProperty("sure");
    expect(only).not.toHaveProperty("opened");
  });

  test("two tabs cannot answer one question twice", async ({ page, context }) => {
    await open(page);
    await page.getByRole("button", { name: "Start" }).click();
    const other = await context.newPage();
    await open(other);
    await other.getByRole("button", { name: "Start" }).click();
    await show(page);
    await options(page).first().click();
    // The other tab had the first question before it. That one is over, so it is moved on.
    await expect(other.getByText("2 of 8")).toBeVisible();
    await page.getByRole("button", { name: "Sure", exact: true }).click();
    await answer(other, "A guess");
    const { answers } = (await kept(page))!;
    expect(answers.map((a) => [a.order, a.sure])).toEqual([[0, "sure"], [1, "guess"]]);
    await expect(page.getByText("3 of 8")).toBeVisible();
  });

  test("stopping gives the focus back, and a browser that keeps nothing says so first", async ({ page }) => {
    await page.addInitScript(() => {
      Storage.prototype.setItem = () => {
        throw new DOMException("off", "QuotaExceededError");
      };
    });
    await open(page);
    await expect(page.locator(".trials-intro")).toContainText("This browser keeps nothing for this page");
    await page.getByRole("button", { name: "Start" }).click();
    await answer(page);
    await page.getByRole("button", { name: "Stop for now" }).click();
    await expect(page.getByRole("button", { name: "Carry on, 7 left" })).toBeFocused();
    await page.getByRole("button", { name: "Results" }).click();
    await expect(page.getByRole("heading", { name: "1 answer from 1 person" })).toBeVisible();
  });

  test("by keyboard alone", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: "Start" }).focus();
    await page.keyboard.press("Enter");
    await expect(page.locator(".trials-question")).toBeFocused();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("group", { name: "Figures" })).toBeFocused();
    await options(page).first().focus();
    await page.keyboard.press("Enter");
    await expect(page.getByText(/How sure are you\?$/)).toBeFocused();
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await expect(page.getByText("2 of 8")).toBeVisible();
    await expect(page.locator(".trials-question")).toBeFocused();
  });

  test("answers can be exported, added and deleted", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: "Start" }).click();
    await answer(page);
    await answer(page);
    await page.getByRole("button", { name: "Stop for now" }).click();
    await page.getByRole("button", { name: "Results" }).click();
    const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export my answers" }).click()]);
    const path = await file.path();
    await page.getByRole("button", { name: "Delete my answers" }).click();
    await page.getByRole("button", { name: "Keep them" }).click();
    expect((await kept(page))!.answers.length).toBe(2);
    await page.getByRole("button", { name: "Delete my answers" }).click();
    await page.getByRole("button", { name: "Delete 2 answers for good" }).click();
    await expect(page.getByRole("heading", { name: "No answers yet" })).toBeVisible();
    expect(await kept(page)).toBeNull();

    await page.locator('input[type="file"]').setInputFiles(path);
    await expect(page.locator(".trials-said")).toHaveText("2 answers added");
    await expect(page.getByRole("heading", { name: "2 answers from 1 person" })).toBeVisible();
    await page.locator('input[type="file"]').setInputFiles(path);
    await expect(page.locator(".trials-said")).toHaveText("0 answers added. 2 answers left out. It is here twice");
    await page.locator('input[type="file"]').setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from("<b>") });
    await expect(page.locator(".trials-said")).toHaveText("0 answers added. 1 file could not be read");
  });

  test("layouts: each is drawn, and says where it came from", async ({ page }) => {
    await open(page, "layouts");
    const layouts = page.locator(".trials-graph button");
    for (const kind of ["Finding one", "Comparing two seasons", "Following a change", "Judging a share", "Choosing by two measures"]) {
      await page.getByRole("button", { name: kind }).click();
      await expect(layouts.first()).toHaveAttribute("aria-pressed", "true");
      for (let i = 0, n = await layouts.count(); i < n; i++) {
        await layouts.nth(i).click();
        await expect(page.locator(".trials-stage .prg-surface")).toBeVisible();
        await expect(page.locator(".trials-stage")).not.toContainText("could not be shown");
        await expect(page.locator(".trials-checks li")).toHaveCount(4);
      }
      expect(await layouts.count()).toBeGreaterThan(2);
    }
    await page.reload();
    await expect(page.getByRole("button", { name: "Layouts" })).toHaveAttribute("aria-pressed", "true");
  });

  for (const theme of ["light", "dark"] as const) {
    test(`accessible in every view, ${theme}`, async ({ page }) => {
      await prefs(page, { theme });
      await open(page, "layouts");
      await expect(page.locator(".trials-stage .prg-surface")).toBeVisible();
      await page.locator(".trials-graph button").last().click();
      expect(await axe(page)).toEqual([]);
      await page.getByRole("button", { name: "Results" }).click();
      expect(await axe(page)).toEqual([]);
      await page.getByRole("button", { name: "Take part" }).first().click();
      expect(await axe(page)).toEqual([]);
      await page.getByRole("button", { name: "Start" }).click();
      await show(page);
      expect(await axe(page)).toEqual([]);
      await options(page).first().click();
      expect(await axe(page)).toEqual([]);
      await page.getByRole("button", { name: "Sure", exact: true }).click();
      for (let i = 1; i < 8; i++) await answer(page);
      await expect(page.getByRole("heading", { name: /right$/ })).toBeVisible();
      expect(await axe(page)).toEqual([]);
    });
  }

  for (const width of [320, 412]) {
    test(`fits a phone, ${width} wide @responsive`, async ({ page }) => {
      await page.setViewportSize({ width, height: 780 });
      await open(page, "layouts");
      await expect(page.locator(".trials-stage .prg-surface")).toBeVisible();
      const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll(".trials-page button, .top button")].every((b) => !b.checkVisibility() || (b.getBoundingClientRect().right <= innerWidth + 1 && b.getBoundingClientRect().left >= -1)));
      expect(await fits()).toBe(true);
      await page.getByRole("button", { name: "Results" }).click();
      expect(await fits()).toBe(true);
      // Bars lose their names here, so it would be a trial of that.
      await page.getByRole("button", { name: "Take part" }).first().click();
      await expect(page.locator(".trials-room")).toContainText("need a wider page");
      await expect(page.getByRole("button", { name: "Start" })).toHaveCount(0);
      expect(await fits()).toBe(true);
    });
  }
});
