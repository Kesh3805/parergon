import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const PREFS = "parergon.showcase.v1";
const IDS = ["analysis", "learning", "decision", "technical", "compatibility"] as const;

async function open(page: Page, id: string, opts: { theme?: string; instant?: boolean } = {}) {
  await page.addInitScript(([key, theme]) => {
    if (!sessionStorage.getItem("seeded")) {
      localStorage.setItem(key!, JSON.stringify({ theme: theme ?? "light" }));
      sessionStorage.setItem("seeded", "1");
    }
  }, [PREFS, opts.theme] as const);
  if (opts.instant !== false) await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(`/#c=${id}`);
}

const reply = (page: Page) => page.locator(".turn").last().locator(".reply");
const settled = (page: Page) => expect(page.locator(".reply[data-streaming]")).toHaveCount(0, { timeout: 20_000 });

async function axe(page: Page) {
  await page.evaluate(() => document.getAnimations().forEach((a) => { try { a.finish(); } catch { /* infinite */ } }));
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
}

test.describe("flagship experiences (PRD §4)", () => {
  test("business analysis: one period filter updates the KPIs and the table", async ({ page }) => {
    await open(page, "analysis");
    await settled(page);
    const r = reply(page);
    await expect(r.getByText("$1,482,000")).toBeVisible();
    await expect(r.getByRole("table", { name: "Revenue by region" }).locator("tbody tr").first()).toContainText("West");
    await r.getByLabel("Period").selectOption({ label: "Q1 2026" });
    await expect(r.getByText("$1,265,000")).toBeVisible();
    await expect(r.getByRole("table", { name: "Revenue by region" }).locator("tbody tr").first()).toContainText("North");
  });

  test("learning: the calculator follows its sliders and the quiz answers at once", async ({ page }) => {
    await open(page, "learning");
    await settled(page);
    const r = reply(page);
    await expect(r.locator(".prg-kpi-value").first()).toHaveText("$2,653");
    await r.getByRole("slider", { name: "Years" }).focus();
    await page.keyboard.press("Home");
    await expect(r.locator(".prg-kpi-value").first()).toHaveText("$1,050");
    await r.getByLabel("About 7 years").check();
    await expect(r.getByRole("status").filter({ hasText: "Not quite." })).toBeVisible();
    await r.getByLabel("About 14 years").check();
    await expect(r.getByRole("status").filter({ hasText: "Correct." })).toBeVisible();
  });

  test("decision: the choice dispatches a host action with confirmation and its errors", async ({ page }) => {
    await open(page, "decision");
    await settled(page);
    const r = reply(page);
    await expect(r.locator(".prg-kpi-value")).toHaveText("$560");
    await r.getByRole("button", { name: "Switch plan" }).click();
    await expect(r.getByRole("alertdialog")).toContainText("Switch to Team for 40 seats?");
    await r.getByRole("button", { name: "Confirm" }).click();
    await expect(r.getByRole("status").filter({ hasText: "Done" })).toBeVisible();
    await r.getByLabel("Plan", { exact: true }).selectOption("Starter");
    await r.getByRole("button", { name: "Switch plan" }).click();
    await r.getByRole("button", { name: "Confirm" }).click();
    await expect(r.getByRole("status").filter({ hasText: "Starter allows up to 10 seats." })).toBeVisible();
  });

  test("technical: a finished block keeps its state while later text streams", async ({ page }) => {
    await open(page, "technical", { instant: false });
    const r = reply(page);
    await r.getByRole("tab", { name: "Before" }).click();
    await expect(page.locator(".reply[data-streaming]")).toHaveCount(1);
    await settled(page);
    await expect(r.getByText("backs off exponentially")).toBeVisible();
    await expect(r.getByRole("tab", { name: "Before" })).toHaveAttribute("aria-selected", "true");
    await expect(r.getByText("while (true)")).toBeVisible();
    await expect(r.getByText("src/net/errors.ts, lines 8–21")).toBeVisible();
  });

  test("compatibility: Markdown keeps the prose, Rich adds the tool result, and the choice persists", async ({ page }) => {
    await open(page, "compatibility");
    await settled(page);
    const r = reply(page);
    await expect(r.getByRole("table")).toBeVisible();
    await page.getByRole("button", { name: "Markdown", exact: true }).click();
    await expect(r.getByRole("table")).toHaveCount(0);
    await expect(r.getByText("Four orders are late")).toBeVisible();
    await page.reload();
    await settled(page);
    await expect(page.getByRole("button", { name: "Markdown", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(reply(page).getByRole("table")).toHaveCount(0);
    await page.getByRole("button", { name: "Rich", exact: true }).click();
    await expect(reply(page).getByRole("table")).toBeVisible();
  });
});

test("typed questions route to a recorded answer, or get the honest offline reply", async ({ page }) => {
  await open(page, "analysis");
  await settled(page);
  const box = page.getByRole("textbox", { name: "Your question" });
  await box.fill("What do the plans cost per seat?");
  await box.press("Enter");
  await expect(page.locator(".turn")).toHaveCount(2);
  await settled(page);
  await expect(reply(page).getByRole("table", { name: "Plans compared" })).toBeVisible();
  await box.fill("Write me a poem");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(reply(page)).toContainText("runs offline and calls no model");
});

for (const theme of ["light", "dark"]) {
  test(`every conversation has no axe violations (${theme})`, async ({ page }) => {
    test.setTimeout(90_000);
    await open(page, IDS[0], { theme });
    for (const id of IDS) {
      await page.evaluate((i) => (location.hash = `c=${i}`), id);
      await settled(page);
      expect(await axe(page), `${theme} · ${id}`).toEqual([]);
    }
  });
}

test.describe("phone @responsive", () => {
  test("fits the width, keeps targets usable, and has no axe violations", async ({ page }) => {
    await open(page, "learning");
    await settled(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole("button", { name: "Display" }).click();
    await expect(page.getByRole("button", { name: "Dark", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Dark", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.getByRole("button", { name: /Decision-making/ }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Which plan fits a 40-person team?");
    await expect(page.locator("#settings")).toBeHidden();
    await settled(page);
    const small = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("button, input, select, textarea, [tabindex='0']")]
        .filter((el) => el.offsetParent && !el.closest(".prg-message"))
        .map((el) => el.getBoundingClientRect())
        .filter((b) => b.width < 24 || b.height < 24).length,
    );
    expect(small).toBe(0);
    expect(await axe(page)).toEqual([]);
  });
});
