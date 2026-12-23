import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const PREFS = "parergon.showcase.v1";
const IDS = ["about", "analysis", "trip", "learning", "decision", "technical", "compatibility"] as const;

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
  test("business analysis: one period filter updates the KPIs, the trend and the table", async ({ page }) => {
    await open(page, "analysis");
    await settled(page);
    const r = reply(page);
    const total = r.locator(".prg-total .prg-figure");
    const sentence = r.locator(".prg-statement");
    await expect(total).toHaveText("$1,482,000");
    await expect(sentence).toHaveText("The second quarter brought in $1,482,000, a change of 17.2% on the quarter before, from 10,990 orders. West sold the most.");
    await expect(r.locator(".prg-ranking-name").first()).toHaveText("West");
    const chart = r.getByRole("img", { name: /^Line chart/ });
    await expect(chart).toHaveAttribute("aria-label", /from Apr to Jun/);
    await r.getByRole("radio", { name: "Q1 2026" }).check();
    await expect(chart).toHaveAttribute("aria-label", /from Jan to Mar/);
    await expect(total).toHaveText("$1,265,000");
    await expect(sentence).toContainText("The first quarter brought in $1,265,000, a change of 3.3%");
    await expect(r.locator(".prg-from")).toHaveText("Source: Sample sales data, as of Jun 30, 2026");
    await expect(r.locator(".prg-ranking-name").first()).toHaveText("North");
  });

  test("learning: the calculator follows its sliders and the quiz answers at once", async ({ page }) => {
    await open(page, "learning");
    await settled(page);
    const r = reply(page);
    await expect(r.locator(".prg-kpi-value").first()).toHaveText("$2,653");
    const years = r.getByRole("slider", { name: "Years" });
    await years.scrollIntoViewIfNeeded();
    const box = (await years.boundingBox())!;
    await page.mouse.move(box.x + box.width - 4, box.y + box.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(30);
    await page.mouse.up();
    await expect(years).toHaveValue((await years.getAttribute("max"))!); // a quick click lands where it was made
    await years.focus();
    await page.keyboard.press("Home");
    await expect(r.locator(".prg-kpi-value")).toHaveText("$1,050");
    await page.keyboard.press("End");
    await expect(r.locator(".prg-kpi-value")).toHaveText("$4,322");
    await expect(r.locator(".prg-kpi-change")).toContainText("$1,822");
    await expect(r.locator(".prg-legend-value")).toHaveText(["$4,322", "$2,500"]);
    await r.getByRole("slider", { name: "Annual rate" }).focus();
    await page.keyboard.press("ArrowRight");
    await expect(r.locator(".prg-kpi-value")).toHaveText("$5,743");
    await expect(r.locator(".prg-kpi-change")).toContainText("$2,943");
    await expect(r.locator(".prg-from")).toHaveText("Source: Calculated by this page from the rate and the years");
    await expect(r.getByRole("img", { name: /^Line chart/ })).toHaveAttribute("aria-label", /to \$5,743/);
    await r.getByLabel("About 7 years").check();
    await expect(r.getByRole("status").filter({ hasText: "Not quite." })).toBeVisible();
    await r.getByLabel("About 14 years").check();
    await expect(r.getByRole("status").filter({ hasText: "Correct." })).toBeVisible();
  });

  test("decision: a label goes to whoever the data says, as the seats change", async ({ page }) => {
    await open(page, "decision");
    await settled(page);
    const won = reply(page).locator(".prg-verdict-won");
    await expect(won).toHaveText("Team$560");
    const seats = reply(page).getByRole("slider", { name: "Seats" });
    await seats.focus();
    await page.keyboard.press("End");
    await expect(won).toHaveText("Business$2,400");
    await page.keyboard.press("Home");
    await expect(won).toContainText("Starter");
    await reply(page).getByRole("button", { name: "2 others" }).click();
    await expect(reply(page).locator(".prg-verdict li")).toHaveCount(2);
  });

  test("trip: a card needs only its name and where its record is", async ({ page }) => {
    await open(page, "trip");
    await settled(page);
    const r = reply(page);
    await expect(r.locator(".prg-flight")).toContainText("2 h 45 min");
    await expect(r.locator(".prg-stay")).toContainText("€736");
    await expect(r.locator(".prg-design")).toContainText("€310 of €450");
    await expect(r.locator("pre").first()).toContainText('{"type":"Flight","props":{"data":{"path":"/flight"}}}');
    await page.getByRole("radio", { name: "Markdown" }).or(page.getByRole("button", { name: "Markdown" })).first().click();
    await expect(r).toContainText("Origin city: London");
  });

  test("analysis: a figure in the sentence says how it was made", async ({ page }) => {
    await open(page, "analysis");
    await settled(page);
    await reply(page).locator(".prg-statement").getByRole("button", { name: "$1,482,000" }).click();
    await expect(reply(page).locator(".prg-trace")).toContainText("Sum of revenue in months, where quarter is Q2");
    await expect(reply(page).locator(".prg-trace")).toContainText("Sample sales data, as of Jun 30, 2026");
  });

  test("decision: the choice dispatches a host action with confirmation and its errors", async ({ page }) => {
    await open(page, "decision");
    await settled(page);
    const r = reply(page);
    await expect(r.locator(".prg-kpi-value")).toHaveText("$560");
    await r.getByRole("button", { name: "Switch plan" }).click();
    await expect(r.getByRole("alertdialog")).toContainText("Switch to Team for 40 seats?");
    await r.getByRole("button", { name: "Confirm" }).click();
    await expect(r.getByRole("status").filter({ hasText: "Switched to Team, 40 seats." })).toBeVisible();
    await r.getByRole("radio", { name: /^Starter/ }).check();
    // The old outcome goes, there is no price for a plan that cannot hold 40 people, and it is refused before asking.
    await expect(r.getByText("Switched to Team")).toHaveCount(0);
    await expect(r.locator(".prg-kpi-value")).toHaveText("No value");
    await r.getByRole("button", { name: "Switch plan" }).click();
    await expect(r.getByRole("alertdialog")).toHaveCount(0);
    await expect(r.getByRole("status").filter({ hasText: "Starter allows up to 10 seats." })).toBeVisible();
    await expect(r.getByText("it costs $960 a month for 40 seats against $560 for Team.")).toBeVisible();
  });

  test("technical: a finished block keeps its state while later text streams", async ({ page }) => {
    // Pressed by the page as the tab appears: on a busy machine the stream can end before a press from out here arrives.
    await page.addInitScript(() => {
      const seen = new MutationObserver(() => {
        const tab = [...document.querySelectorAll<HTMLElement>('.reply [role="tab"]')].find((t) => t.textContent === "Before");
        if (!tab) return;
        seen.disconnect();
        tab.click();
        (window as { during?: boolean }).during = document.querySelector(".reply[data-streaming]") !== null;
      });
      seen.observe(document, { childList: true, subtree: true });
    });
    await open(page, "technical", { instant: false });
    const r = reply(page);
    await expect.poll(() => page.evaluate(() => (window as { during?: boolean }).during)).toBe(true);
    await settled(page);
    await expect(r.getByText("backs off exponentially")).toBeVisible();
    await expect(r.getByRole("tab", { name: "Before" })).toHaveAttribute("aria-selected", "true");
    await expect(r.getByText("while (true)")).toBeVisible();
    await expect(r.getByText("src/net/errors.ts, lines 8–21")).toBeVisible();
  });

  test("compatibility: Markdown keeps the facts, Rich adds the interface, and the choice persists", async ({ page }) => {
    await open(page, "compatibility");
    await settled(page);
    const r = reply(page);
    await expect(r.locator(".prg-kpi")).toBeVisible();
    await page.getByRole("button", { name: "Markdown", exact: true }).click();
    await expect(r.locator(".prg-kpi")).toHaveCount(0);
    await expect(r.getByText("Four orders are late")).toBeVisible();
    await expect(r.locator(".prg-markdown td").filter({ hasText: "Ridgeway Florists" })).toBeVisible();
    await page.reload();
    await settled(page);
    await expect(page.getByRole("button", { name: "Markdown", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(reply(page).locator(".prg-kpi")).toHaveCount(0);
    await page.getByRole("button", { name: "Rich", exact: true }).click();
    await expect(reply(page).locator(".prg-kpi")).toBeVisible();
  });
});

test("a newcomer lands in a real answer, one step from what this is and from the code", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("How did the second quarter go?");
  await settled(page);
  await expect(page.getByRole("link", { name: "GitHub", exact: true })).toHaveAttribute("href", "https://github.com/Kesh3805/parergon");
  await page.getByRole("button", { name: "What is Parergon?" }).click();
  await settled(page);
  await reply(page).getByRole("tab", { name: "Model sends" }).click();
  await expect(reply(page).getByText('"type": "BarChart"')).toBeVisible();
});

test("everyday words do not route to an unrelated answer", async ({ page }) => {
  await open(page, "about");
  await settled(page);
  const box = page.getByRole("textbox", { name: "Your question" });
  for (const q of ["Why is the team upset about order of operations?", "Explain the weather"]) {
    await box.fill(q);
    await box.press("Enter");
    await settled(page);
    await expect(reply(page), q).toContainText("calls no model");
  }
  await box.fill("Why did our regional numbers move last month?");
  await box.press("Enter");
  await settled(page);
  await expect(reply(page)).toContainText("Closest recorded answer: How did the second quarter go?");
});

test("the line over the work says what the answer is made of, from the message itself", async ({ page }) => {
  await open(page, "analysis");
  await settled(page);
  const label = page.locator(".bar");
  await expect(label).toContainText("Text with a total to take apart, a switcher, 2 KPIs, a line chart, and a ranking");
  await expect(label).toContainText(/\d+\sevents, none refused/);
  await label.getByRole("button", { name: "Markdown", exact: true }).click();
  await expect(label).toContainText("Markdown, from the same message");
  await page.getByRole("button", { name: "Which orders are late?" }).click();
  await settled(page);
  await label.getByRole("button", { name: "Rich", exact: true }).click();
  await expect(label).toContainText("composed from 2 described values");
});

test("Stop ends an answer, and questions wait until it has ended", async ({ page }) => {
  // The answer lasts about a second, less than a busy machine takes to find Stop: stream it slower.
  await page.addInitScript(() => {
    const real = window.setTimeout;
    window.setTimeout = ((f: TimerHandler, ms = 0, ...rest: unknown[]) => real(f, ms * 8, ...rest)) as typeof window.setTimeout;
  });
  await open(page, "learning", { instant: false });
  const box = page.getByRole("textbox", { name: "Your question" });
  await expect(reply(page)).toContainText("Simple interest");
  await box.fill("late orders");
  await box.press("Enter");
  await expect(page.locator(".turn")).toHaveCount(1);
  await page.getByRole("button", { name: "Stop" }).click();
  await expect(page.locator(".reply[data-streaming]")).toHaveCount(0);
  await expect(reply(page).locator(".prg-kpi")).toHaveCount(0);
  await page.getByRole("button", { name: "Send" }).click();
  await expect(reply(page).getByText("Ridgeway Florists")).toBeVisible({ timeout: 20_000 });
});

test("Back returns to the previous conversation, and typed questions survive a reload", async ({ page }) => {
  await open(page, "analysis");
  await settled(page);
  await page.getByRole("button", { name: "How does compound interest work?" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Learning");
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Business analysis");
  await page.getByRole("textbox", { name: "Your question" }).fill("late orders");
  await page.keyboard.press("Enter");
  await settled(page);
  await page.reload();
  await expect(page.locator(".turn")).toHaveCount(2);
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
    // Nothing is cut off at the edge either, which a page that hides its overflow would not report.
    expect(await page.locator(".frame").evaluate((el) => el.getBoundingClientRect().right <= innerWidth)).toBe(true);
    await page.getByRole("button", { name: "Menu" }).click();
    await expect(page.getByRole("button", { name: "Dark", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Dark", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.getByRole("button", { name: /Decision-making/ }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Decision-making");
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

test("phone: the answer has the first screen, and the question box never covers its end @responsive", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, "analysis");
  await settled(page);
  const box = (await page.locator(".composer").boundingBox())!;
  const figure = (await reply(page).locator(".prg-total .prg-figure").boundingBox())!;
  const chart = (await reply(page).getByRole("img", { name: /^Line chart/ }).boundingBox())!;
  expect(figure.y + figure.height).toBeLessThan(box.y / 2);
  expect(box.y - chart.y).toBeGreaterThan(100); // enough of the chart to see its line
  await page.locator(".log").evaluate((el) => el.scrollTo({ top: el.scrollHeight, behavior: "instant" }));
  const frame = (await page.locator(".frame").boundingBox())!;
  expect(frame.y + frame.height).toBeLessThan(box.y);
});

test("streamed blocks arrive in order, charts draw, and a reopened answer simply appears", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addInitScript(() => {
    const played = new Set<string>();
    (window as unknown as { played: Set<string> }).played = played;
    document.addEventListener("animationstart", (e) => void played.add(e.animationName), true);
  });
  const played = () => page.evaluate(() => [...(window as unknown as { played: Set<string> }).played].filter((n) => n.startsWith("prg-")).sort());
  await page.goto("/#c=analysis");
  await expect(page.locator(".reply .prg-line")).toBeVisible();
  await expect.poll(played).toEqual(["prg-arrive", "prg-draw", "prg-slide-in"]);
  await expect(page.locator("[data-prg-arrive]")).toHaveCount(0);
  // Leave and come back: the finished answer is already on the wall.
  await page.locator(".convo").first().click();
  await expect(page.locator(".reply[data-streaming]")).toHaveCount(0);
  await expect(page.locator("[data-prg-arrive]")).toHaveCount(0);
  await page.evaluate(() => (window as unknown as { played: Set<string> }).played.clear());
  await page.locator(".convo", { hasText: "second quarter" }).click();
  await expect(page.locator(".reply .prg-line")).toBeVisible();
  expect(await played()).toEqual([]);
});
