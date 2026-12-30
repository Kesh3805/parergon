import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const PAGES = ["", "quick-start/", "how-it-works/", "data/", "streaming/", "automatic/", "business-cards/", "follow-ups/", "agent-cards/", "hard-cases/", "actions/", "gated-actions/", "custom-components/", "your-design-system/", "theming/", "models-and-agents/", "components/", "components/choices/", "api/", "protocol/", "security/", "accessibility/", "status/", "charts-in-ai-chat/", "ai-sdk-tool-results/", "mcp-tool-results/", "agents/", "compare/openui/", "compare/assistant-ui/", "compare/copilotkit/", "compare/a2ui/", "compare/json-render/"];

/** Page errors and console errors are failures, whatever the test is about. */
test.beforeEach(({ page }) => {
  // Recording a trace can interrupt a page turn, and the browser reports that as an error. With the trace off it never happens.
  const recorder = "Transition was aborted because of invalid state. ViewTransition opt-in disabled";
  page.on("pageerror", (e) => e.message !== recorder && expect(e.message, "page error").toBe(""));
  page.on("console", (m) => m.type() === "error" && expect(m.text(), "console error").toBe(""));
});

const ready = async (page: Page) => {
  const live = page.locator("[data-live]").first();
  await live.scrollIntoViewIfNeeded();
  await expect(live).toHaveAttribute("data-ready", "");
  return live;
};
async function axe(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  return violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
}

/** Split, so that a slow computer has time for each part. */
const PARTS = [PAGES.slice(0, 10), PAGES.slice(10, 19), PAGES.slice(19)];

for (const scheme of ["light", "dark"] as const)
  for (const [part, pages] of PARTS.entries())
    test(`no page has an accessibility violation, in ${scheme}, part ${part + 1}`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      for (const path of pages) {
        await page.goto(path);
        if (await page.locator("[data-live]").count()) await ready(page);
        expect.soft(await axe(page), `/${path}`).toEqual([]);
      }
    });

test("every page is whole before any script runs, and links only to pages that exist", async ({ browser, request, baseURL }) => {
  const page = await browser.newPage({ javaScriptEnabled: false, baseURL: baseURL! });
  await page.goto("");
  await expect(page.locator(".prg-kpi-value")).toHaveText("$2,747,000");
  await expect(page.getByRole("img", { name: /^Line chart/ })).toBeVisible();
  const links = await page.locator('a[href]:not([href^="http"]):not([href^="#"])').evaluateAll((all) => all.map((a) => (a as HTMLAnchorElement).href));
  for (const url of new Set(links)) expect((await (await request.get(url)).text()).includes("<h1>"), url).toBe(true);
  await page.goto("components/ranking/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ranking");
  await page.getByRole("link", { name: "All docs" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Turn AI responses into interfaces");
  await page.close();
});

test("an example works: the streamed answer plays again and ends the same", async ({ page }) => {
  await page.goto("");
  const live = await ready(page);
  await live.getByRole("button", { name: "Stream it again" }).click();
  await expect(live.locator(".prg-kpi-value")).toHaveCount(0);
  await expect(live.locator(".prg-kpi-value")).toHaveText("$2,747,000");
});

test("one control moves every figure that reads it", async ({ page }) => {
  await page.goto("data/");
  const live = page.locator('[data-live="planned"]');
  await live.scrollIntoViewIfNeeded();
  await expect(live).toHaveAttribute("data-ready", "");
  await expect(live.locator(".prg-kpi-value")).toHaveText("$1,482,000");
  await live.getByRole("radio", { name: "Q1" }).check();
  await expect(live.locator(".prg-kpi-value")).toHaveText("$1,265,000");
  await expect(live.locator(".prg-ranking-name").first()).toHaveText("North");
});

test("the refused figure is nowhere on the page, and the reason is", async ({ page }) => {
  await page.goto("how-it-works/");
  const live = await ready(page);
  await expect(live.getByText("$1,482,000")).toBeVisible();
  await expect(live.getByText("9,999,999")).toHaveCount(0);
  await expect(live.getByText("binding.required")).toBeVisible();
});

test("an action asks first, then reports what the app said", async ({ page }) => {
  await page.goto("actions/");
  const live = await ready(page);
  await live.getByRole("button", { name: /increase|more/i }).click();
  await live.getByRole("button", { name: "Change seats" }).click();
  await expect(live.getByText("Change to 13 seats?")).toBeVisible();
  await live.getByRole("button", { name: /confirm|yes|continue/i }).click();
  await expect(live.getByText("Changed to 13 seats.")).toBeVisible();
});

test("an approval is passed on, and the card says approved only once the app has", async ({ page }) => {
  await page.goto("agent-cards/");
  const live = await ready(page);
  await expect(live).toContainText("Needs an answer");
  await live.getByRole("button", { name: "Approve" }).click();
  await expect(live).toContainText("Approved");
  await expect(live.getByRole("button", { name: "Approve" })).toHaveCount(0);
});

test("search finds what only the text of a page says, and Quick start for install", async ({ page }) => {
  await page.goto("./");
  await page.keyboard.press("Control+k");
  const first = page.locator("#hits a").first();
  await page.keyboard.type("install");
  await expect(first).toHaveAttribute("href", /quick-start\/#install$/);
  for (const word of ["next.js", "tailwind", "onDiagnostic"]) {
    await page.locator("dialog.search input").fill(word);
    await expect(first, word).toBeVisible();
  }
});

test("a reset such as Tailwind's leaves lists, headings and links in an answer as they are", async ({ page }) => {
  const reset = "@layer base { ol, ul { list-style: none; padding: 0; } h1, h2, h3, h4 { font-size: inherit; } a { text-decoration: inherit; } }";
  const style = (selector: string, name: "listStyleType" | "paddingLeft" | "fontSize") => page.locator(selector).first().evaluate((el, n) => getComputedStyle(el)[n], name);
  await page.goto("components/markdown/");
  await ready(page); // The working example takes the place of the drawn one.
  await page.addStyleTag({ content: reset });
  expect(await style(".prg-markdown ul", "listStyleType")).toBe("disc");
  expect(await style(".prg-markdown ul", "paddingLeft")).toBe("40px");
  await page.goto("components/heading/");
  await ready(page); // The working example takes the place of the drawn one.
  await page.addStyleTag({ content: reset });
  expect(await style(".prg-heading", "fontSize")).not.toBe(await style(".prg-message", "fontSize"));
});

for (const [name, part] of [["receipt", ".prg-x"], ["table", ".prg-table"], ["linechart", ".prg-chart"], ["keyvalue", ".prg-keyvalue"]] as const)
  test(`an app's rules for plain elements stop at our ${name}`, async ({ page }) => {
    await page.goto(`components/${name}/`);
    await ready(page); // The working example takes the place of the drawn one.
    const looks = () => page.locator(part).first().evaluate((el) => [el, ...el.querySelectorAll("*")].filter((e) => !e.closest("svg")).map((e) => { const c = getComputedStyle(e); return [e.tagName, c.margin, c.padding, c.border, c.background, c.color, c.fontSize, c.letterSpacing, c.textTransform, c.maxWidth].join(" | "); }));
    const before = await looks();
    expect(before.length).toBeGreaterThan(3);
    // Rules come last and first: which stylesheet an app loads first must not matter.
    for (const place of ["append", "prepend"] as const)
      await page.evaluate((at) => {
        const style = document.createElement("style");
        style.textContent = "section, header, div > figure, details, summary { margin: 0 0 24px; padding: 16px; background: pink; } main h2, main h3, h4 { font-size: 30px; margin: 20px 0; text-transform: uppercase; } p, ul, li, dl, dt, dd { margin: 1em 0; padding: 4px; max-width: 20ch; color: purple; } button { border: 3px solid; padding: 8px 16px; background: purple; color: white; } table { margin: 20px; } th, td { padding: 20px; border: 1px solid; } span, small, strong, bdi { letter-spacing: 1px; color: teal; }";
        document.head[at](style);
      }, place);
    expect(await looks()).toEqual(before);
  });

test("search opens from the keyboard, finds a component and goes there", async ({ page }) => {
  await page.goto("data/");
  await page.keyboard.press("Control+k");
  const box = page.getByRole("combobox", { name: "Search the docs" });
  await expect(box).toBeFocused();
  await box.fill("rank");
  await expect(page.getByRole("option").first()).toContainText("Ranking");
  expect(await axe(page)).toEqual([]);
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/components\/ranking\/$/);
  await page.keyboard.press("Control+k");
  await page.getByRole("combobox").fill("zzz");
  await expect(page.getByText("Nothing found for “zzz”.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a theme is kept from page to page, and examples wear it", async ({ page }) => {
  await page.goto("");
  await ready(page);
  await page.getByRole("button", { name: "Dark" }).click();
  await expect(page.locator(".prg-message").first()).toHaveAttribute("data-parergon-theme", "dark");
  await page.goto("data/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("button", { name: "Dark" })).toHaveAttribute("aria-pressed", "true");
  const live = await ready(page);
  await expect(live.locator(".prg-message")).toHaveAttribute("data-parergon-theme", "dark");
});

test("a phone: the menu opens, and no page scrolls sideways @responsive", async ({ page }) => {
  test.setTimeout(120_000);
  for (const width of [320, 412])
    for (const path of PAGES) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `/${path} at ${width}`).toBeLessThanOrEqual(0);
    }
  await page.goto("");
  const menu = page.getByRole("button", { name: "Menu" });
  await expect(page.getByRole("link", { name: "Theming" })).toBeHidden();
  await menu.click();
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await page.getByRole("link", { name: "Theming" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Theming");
});

test("bars become the line they stand for, and the line ends whole with its gaps", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("charts/");
  const live = page.locator('[data-live="morph"]');
  await live.scrollIntoViewIfNeeded();
  await expect(live).toHaveAttribute("data-ready", "");
  const svg = live.locator(".prg-viz-svg");
  await expect(svg.locator("rect")).toHaveCount(6);
  const before = await svg.locator("rect").evaluateAll((rs) => rs.map((r) => Number(r.getAttribute("height"))));
  // Every frame of the move is recorded in the page, so a busy machine cannot make the check miss it.
  await svg.evaluate((el) => {
    const w = window as unknown as { frames: { kind: string | null; heights: number[] }[] };
    w.frames = [];
    const tick = () => {
      w.frames.push({ kind: el.getAttribute("data-transition"), heights: [...el.querySelectorAll("rect")].map((r) => Number(r.getAttribute("height"))) });
      if (w.frames.length < 600) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await live.getByRole("button", { name: "Line", exact: true }).click();
  await expect(svg).not.toHaveAttribute("data-transition");
  const frames = await page.evaluate(() => (window as unknown as { frames: { kind: string | null; heights: number[] }[] }).frames.filter((f) => f.kind === "morph"));
  expect(frames.length).toBeGreaterThan(0);
  // On the way the bars are shorter than they were, and all still there.
  expect(frames.some((f) => f.heights.length === 6 && f.heights.some((h, i) => h < before[i]! && h > 0))).toBe(true);
  await expect(svg.locator("rect")).toHaveCount(0);
  await expect(svg.locator("g[data-series] path")).toHaveCount(1);
  await page.screenshot({ path: "test-results/morph-line.png" });
  await live.getByRole("button", { name: "Bars", exact: true }).click();
  await expect(svg).not.toHaveAttribute("data-transition");
  await expect(svg.locator("rect")).toHaveCount(6);
  expect(await svg.locator("rect").evaluateAll((rs) => rs.map((r) => Number(r.getAttribute("height"))))).toEqual(before);
});

test("with reduced motion the chart switches at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("charts/");
  const live = page.locator('[data-live="morph"]');
  await live.scrollIntoViewIfNeeded();
  await expect(live).toHaveAttribute("data-ready", "");
  await live.getByRole("button", { name: "Line", exact: true }).click();
  const svg = live.locator(".prg-viz-svg");
  await expect(svg.locator("rect")).toHaveCount(0);
  expect(await svg.getAttribute("data-transition")).toBeNull();
});

test("new values move each bar to its new height, and the chart ends on the real values", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("charts/");
  const live = page.locator('[data-live="morph"]');
  await live.scrollIntoViewIfNeeded();
  await expect(live).toHaveAttribute("data-ready", "");
  const svg = live.locator(".prg-viz-svg");
  await expect(svg.locator("rect")).toHaveCount(6);
  await expect(svg).not.toHaveAttribute("data-first", "", { timeout: 3000 });
  await svg.evaluate((el) => {
    new MutationObserver(() => {
      if (el.getAttribute("data-transition")) (window as unknown as { moved: string }).moved = el.getAttribute("data-transition")!;
    }).observe(el, { attributes: true });
  });
  await live.getByRole("button", { name: "Last year", exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { moved?: string }).moved)).toBe("move");
  await expect(svg).not.toHaveAttribute("data-transition");
  await expect(svg.locator("rect")).toHaveCount(6);
  // The table already says what the bars now show.
  await live.getByRole("button", { name: "Table", exact: true }).click();
  await expect(live.getByRole("cell", { name: "1,020" })).toBeVisible();
});

test("the row read in the chart is the row the table is on, and the new view fades in", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("charts/");
  const live = page.locator('[data-live="morph"]');
  await live.scrollIntoViewIfNeeded();
  await expect(live).toHaveAttribute("data-ready", "");
  const plot = live.getByRole("group", { name: /Arrow keys/ });
  await plot.focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await expect(live.getByRole("status")).toContainText("Feb");
  // Record the transition as it happens rather than racing a 200 ms attribute.
  await live.locator(".prg-viz-view").evaluate((el) => {
    new MutationObserver(() => {
      if (el.getAttribute("data-view-transition")) (window as unknown as { saw: string }).saw = el.getAttribute("data-view-transition")!;
    }).observe(el, { attributes: true });
  });
  await live.getByRole("button", { name: "Table", exact: true }).click();
  await expect(live.locator('tr[aria-current="true"]')).toHaveAttribute("data-datum", "feb");
  expect(await page.evaluate(() => (window as unknown as { saw?: string }).saw)).toBe("crossfade");
  await expect(live.locator(".prg-viz-view")).not.toHaveAttribute("data-view-transition");
  await live.locator('tr[data-datum="apr"]').click();
  await live.getByRole("button", { name: "Chart", exact: true }).click();
  await expect(live.getByRole("status")).toContainText("Apr");
});

test("an artifact pinned to the dock opens in the drawer, and the pin says when a newer revision arrives", async ({ page }) => {
  await page.goto("workspace/");
  const live = page.locator('[data-live="dock"]');
  await live.scrollIntoViewIfNeeded();
  await expect(live).toHaveAttribute("data-ready", "");
  await live.getByRole("button", { name: "Pin Quarter revenue" }).click();
  const dock = live.getByRole("navigation", { name: "Pinned" });
  await expect(dock).toContainText("Current");
  await live.getByRole("button", { name: "A correction arrives" }).click();
  await expect(dock).toContainText("Revision 1; 2 is newer");
  await dock.getByRole("button", { name: /^Quarter revenue/ }).click();
  const drawer = live.getByRole("complementary", { name: "Quarter revenue" });
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole("heading", { name: "Quarter revenue" })).toBeFocused();
  await page.waitForTimeout(400);
  await page.screenshot({ path: process.env.SHOT_DIR ? `${process.env.SHOT_DIR}/dock-wide.png` : "test-results/dock-wide.png" });
  await drawer.getByRole("tab", { name: "Data & lineage" }).click();
  await expect(drawer).toContainText("Finance warehouse");
  await drawer.getByRole("tab", { name: "Compare" }).click();
  await expect(drawer).toContainText("revision 2 beside the pinned revision 1");
  await page.screenshot({ path: process.env.SHOT_DIR ? `${process.env.SHOT_DIR}/dock-compare.png` : "test-results/dock-compare.png" });
  await page.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 800 });
  await live.getByRole("button", { name: "Open Revenue by month" }).click();
  await expect(live.getByRole("complementary", { name: "Revenue by month" })).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: process.env.SHOT_DIR ? `${process.env.SHOT_DIR}/dock-phone.png` : "test-results/dock-phone.png" });
});

test("the grid filters from its header and a column widens from its edge", async ({ page }) => {
  await page.goto("workspace/");
  const live = page.locator('[data-live="workspace"]');
  await live.scrollIntoViewIfNeeded();
  await expect(live).toHaveAttribute("data-ready", "");
  await live.getByRole("button", { name: "Filter", exact: true }).click();
  await live.getByRole("searchbox", { name: "Region contains" }).fill("north");
  await expect(live.locator(".prg-dgrid-count")).toHaveText("4,000 of 20,000 rows");
  await live.getByRole("textbox", { name: "Revenue, lowest" }).fill("150,000");
  await expect(live.locator(".prg-dgrid-count")).toContainText("of 20,000 rows");
  const edge = live.getByRole("separator", { name: "Store column width" });
  const before = (await live.getByRole("columnheader", { name: "Store" }).boundingBox())!.width;
  const box = (await edge.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + box.height / 2, { steps: 6 });
  await page.mouse.up();
  const after = (await live.getByRole("columnheader", { name: "Store" }).boundingBox())!.width;
  expect(after).toBeGreaterThan(before + 60);
  await page.screenshot({ path: process.env.SHOT_DIR ? `${process.env.SHOT_DIR}/grid.png` : "test-results/grid.png" });
});

test("a grid keeps what its reader did, their focus and their place while its data changes", async ({ page }) => {
  await page.goto("workspace/");
  const live = page.locator('[data-live="live-grid"]');
  await live.scrollIntoViewIfNeeded();
  await expect(live).toHaveAttribute("data-ready", "");
  const box = (id: string) => live.getByRole("checkbox", { name: `Select ${id}` });
  const next = live.getByRole("button", { name: "Next update" });
  await box("L-4").check();
  await live.getByRole("button", { name: "Details for L-3" }).click();
  await live.getByRole("button", { name: "Cost", exact: true }).click();
  await expect(live.getByText("Sum of 2 of 4 rows, 1 not reported, 1 withheld")).toBeVisible();
  // A click would take the focus, so the updates are sent without one.
  await box("L-4").focus();
  const at = async () => (await box("L-4").boundingBox())!.y;
  const before = await at();
  await next.dispatchEvent("click");
  await expect(live.getByText("Sum of 3 of 4 rows, 1 withheld")).toBeVisible();
  await expect(box("L-4")).toBeFocused();
  await next.dispatchEvent("click");
  await expect(box("L-5")).toBeVisible();
  await next.dispatchEvent("click");
  // The row above went. What the reader is on is where it was, in the page as well as in the table.
  await expect(box("L-1")).toHaveCount(0);
  await expect(live.getByText("Sum of 3 of 4 rows, 1 withheld")).toBeVisible();
  await expect(box("L-4")).toBeFocused();
  await expect(box("L-4")).toBeChecked();
  expect(Math.abs((await at()) - before)).toBeLessThanOrEqual(1);
  await expect(live.getByText("Rate under dispute.")).toBeVisible();
  expect(await axe(page)).toEqual([]);
});

test("what loads on demand is drawn as soon as it is loaded, not held back", async ({ page }) => {
  await page.addInitScript(() => {
    const held = window as never as { drawn?: number };
    let waited = false;
    new MutationObserver(() => {
      const waits = document.querySelector("[data-ready] [data-prg-shape]") !== null;
      if (waited && !waits) held.drawn = performance.now();
      waited = waits;
    }).observe(document, { childList: true, subtree: true, attributes: true });
  });
  for (const id of ["donutchart", "sparkline", "ranking"]) {
    const late: number[] = [];
    for (let i = 0; i < 3; i++) {
      await page.goto(`components/${id}/`);
      await page.waitForFunction(() => (window as never as { drawn?: number }).drawn !== undefined);
      late.push(await page.evaluate(() => (window as never as { drawn: number }).drawn - (performance.getEntriesByType("resource") as PerformanceResourceTiming[]).find((r) => r.name.includes("dynamic-parts"))!.responseEnd));
    }
    // React holds back what waits in a Suspense boundary for 300 ms. The best of three, as the computer may be busy.
    expect(Math.min(...late), id).toBeLessThan(200);
  }
});
