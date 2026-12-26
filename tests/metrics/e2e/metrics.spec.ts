import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import type { Metrics } from "../src/main";

declare const window: { metrics: Metrics; innerWidth: number };

/** Keeps the measured numbers, not only pass or fail: results/<browser>/<metric>.json. */
function report(info: TestInfo, page: Page, name: string, value: object) {
  const dir = `results/${info.project.name}`;
  mkdirSync(dir, { recursive: true });
  const out = { browser: `${info.project.name} ${page.context().browser()?.version()}`, ...value };
  writeFileSync(`${dir}/${name}.json`, JSON.stringify(out, null, 2) + "\n");
  console.log(`${info.project.name} · ${name}: ${JSON.stringify(value)}`);
}
const quantile = (xs: number[], q: number) => [...xs].sort((a, b) => a - b)[Math.min(xs.length - 1, Math.ceil(q * xs.length) - 1)]!;
const round = (n: number) => Math.round(n * 100) / 100;

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => "metrics" in window);
});

for (const throttle of [1, 4]) {
  test(`stream responsiveness: p95 event-to-commit under 50 ms, 100 nodes at 10 events/s (CPU ${throttle}x slower)`, async ({ page, browserName }, info) => {
    test.skip(throttle > 1 && browserName !== "chromium", "CPU throttling needs Chromium");
    test.skip(throttle > 1 && !!process.env.CI, "a slowdown of a shared CI machine says nothing about a known one");
    if (throttle > 1) await (await page.context().newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: throttle });
    expect(await page.evaluate(() => window.metrics.nodeCount())).toBe(100);
    const { samples, eventsPerSecond, equalsFreshMount, lastValueShown } = await page.evaluate(() => window.metrics.responsiveness(300, 100));
    expect(samples).toHaveLength(300);
    type Sample = (typeof samples)[number];
    const spread = (xs: number[]) => ({ p50: round(quantile(xs, 0.5)), p95: round(quantile(xs, 0.95)), max: round(Math.max(...xs)) });
    const stats = (of: (s: Sample) => number) => spread(samples.map(of));
    const byKind = Object.fromEntries([...new Set(samples.map((s) => s.kind))].map((kind) => {
      const xs = samples.filter((s) => s.kind === kind);
      return [kind, { reactCommitP95Ms: round(quantile(xs.map((s) => s.commit), 0.95)), componentRenders: round(xs.reduce((a, b) => a + b.renders, 0) / xs.length) }];
    }));
    // Beside the slowed figures, not instead of them: if this spreads as far, the spread is the machine's.
    const control = throttle > 1 ? { controlMs: spread(await page.evaluate(() => window.metrics.control(150))) } : {};
    const result = {
      ...control,
      events: samples.length,
      eventsPerSecond: round(eventsPerSecond),
      startedOver20msLate: samples.filter((s) => s.late > 20).length,
      reducerCommitMs: stats((s) => s.reducer),
      frameMs: stats((s) => s.frame),
      reactCommitMs: stats((s) => s.commit),
      nextPaintMs: stats((s) => s.paint),
      byKind,
      equalsFreshMount,
    };
    report(info, page, `responsiveness-${throttle}x`, result);
    expect(result.reducerCommitMs.p95).toBeLessThan(50);
    expect(result.reactCommitMs.p95).toBeLessThan(50);
    // Each kind of event meets it too at full speed. Slowed 4x, the PRD's overall p95 is the bar and the kinds are reported.
    if (throttle === 1) for (const [kind, k] of Object.entries(byKind)) expect.soft(k.reactCommitP95Ms, kind).toBeLessThan(50);
    // Fast but stale would be worthless: what was patched in must equal what a fresh mount shows.
    expect(lastValueShown).toBe(true);
    expect(equalsFreshMount).toBe(true);
    expect(eventsPerSecond).toBeGreaterThan(9.5);
  });
}

test("responsiveness: a streamed part restyles itself, not the whole answer", async ({ page, browser, browserName }, info) => {
  test.skip(browserName !== "chromium", "the trace is Chromium's");
  await browser.startTracing(page, { categories: ["devtools.timeline", "disabled-by-default-devtools.timeline", "blink.user_timing"] });
  await page.evaluate(() => window.metrics.responsiveness(40, 100));
  const { traceEvents } = JSON.parse((await browser.stopTracing()).toString()) as { traceEvents: { name: string; ts: number; args: { elementCount?: number } }[] };
  // Loading and updating are held to limits of their own: as it loads, the axes of every chart arrive at once.
  const from = traceEvents.find((e) => e.name === "updates-start")!.ts;
  const counts = (when: (ts: number) => boolean) => traceEvents.filter((e) => e.name === "UpdateLayoutTree" && when(e.ts)).map((e) => e.args.elementCount ?? 0);
  const restyled = counts((ts) => ts >= from);
  const loading = Math.max(...counts((ts) => ts < from));
  expect(restyled.length).toBeGreaterThan(40);
  report(info, page, "restyle", { loadingAtOnce: loading, elementsAtOnce: Math.max(...restyled), elementsPerEvent: round(restyled.reduce((a, b) => a + b, 0) / 40) });
  // One selector that asks a whole message about its contents took this from 100 to 718, and paint from 46 ms to 110 on a slow machine.
  expect(Math.max(...restyled)).toBeLessThan(150);
  expect(loading).toBeLessThan(300);
});

test("stability: input state, focus and DOM survive 100 appends, and the log replays exactly", async ({ page }, info) => {
  await page.evaluate(() => window.metrics.openForAppends(100));
  await page.evaluate(() => window.metrics.append(10));
  await page.getByLabel("Region").selectOption({ label: "West" });
  await page.getByRole("checkbox", { name: "Notify me" }).check();
  await page.getByRole("tab", { name: "Second" }).click();
  await expect(page.getByRole("tab", { name: "Second" }), "the click landed").toHaveAttribute("aria-selected", "true");
  await page.locator("summary").first().click();
  const slider = page.getByRole("slider", { name: "Target" });
  await slider.focus();
  for (let i = 0; i < 5; i++) await page.keyboard.press("ArrowRight");
  const handle = (await slider.elementHandle())!;
  await page.evaluate(() => window.metrics.append(45));
  await page.keyboard.press("ArrowRight"); // typing mid-stream still lands
  await page.evaluate(() => window.metrics.append(45));
  await expect(page.getByText("Appended 98", { exact: true })).toBeAttached();
  await expect(slider).toHaveValue("46");
  await expect(slider).toBeFocused();
  expect(await slider.evaluate((el, before) => el === before, handle)).toBe(true);
  await expect(page.getByLabel("Region").locator("option:checked")).toHaveText("West");
  await expect(page.getByRole("checkbox", { name: "Notify me" })).toBeChecked();
  await expect(page.getByRole("tab", { name: "Second" })).toHaveAttribute("aria-selected", "true");
  expect(await page.locator("details").first().evaluate((d) => (d as HTMLDetailsElement).open)).toBe(true);
  report(info, page, "stability", { appends: 100, keptState: await page.evaluate(() => window.metrics.localState()) });
});

// A click was lost in Firefox when the page moved between press and release as Markdown finished loading.
test("stability: nothing moves when the Markdown module replaces the plain text", async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(/markdown[^/]*\.js/, async (route) => {
    await held;
    await route.continue();
  });
  await page.reload();
  await page.waitForFunction(() => "metrics" in window);
  await page.evaluate(() => window.metrics.openForAppends(100));
  await expect(page.locator(".prg-plain").first()).toBeVisible();
  const top = () => page.getByRole("tab", { name: "Second" }).evaluate((el) => Math.round(el.getBoundingClientRect().top + scrollY));
  const before = await top();
  release();
  await expect(page.locator(".prg-plain")).toHaveCount(0);
  expect(await top()).toBe(before);
});

// These are drawn by a part that loads after the page. Until it is here each holds its place in its own shape.
test("stability: nothing moves when a component's part arrives late", async ({ browser }) => {
  // Wide and narrow, in two fonts: a line's height comes from the font, and one that happens to fit can hide a shift.
  for (const [width, font] of [[360, "Verdana, DejaVu Sans"], [1200, "Georgia, DejaVu Serif"], [360, ""], [1200, ""]] as const) {
    for (const name of ["Slider", "Stepper", "Choices", "Ranking", "Gauge", "Steps", "Calculation"]) {
      // A browser that has kept nothing: on a reload WebKit may use its copy of the part without asking, and then nothing is held.
      const context = await browser.newContext({ viewport: { width, height: 900 } });
      const page = await context.newPage();
      let release = () => {};
      const held = new Promise<void>((resolve) => (release = resolve));
      await page.route(/dynamic-parts[^/]*\.js/, async (route) => {
        await held;
        await route.continue();
      });
      await page.goto("/");
      await page.waitForFunction(() => "metrics" in window);
      if (font) await page.addStyleTag({ content: `.prg-message { --prg-font: ${font}; }` });
      await page.evaluate((n) => void window.metrics.render("catalog", n), name);
      const node = page.locator(`[data-prg-type="${name}"]`).first();
      const size = () => node.evaluate((el) => { const r = el.firstElementChild!.getBoundingClientRect(); return [r.width, r.height]; });
      const shape = node.locator("[data-prg-shape]");
      await expect(shape, `${name} waits`).toHaveCount(1);
      await page.evaluate(() => document.fonts.ready);
      const before = await size();
      release();
      await expect(shape).toHaveCount(0);
      // Under a pixel is rounding between text baselines, not a move.
      const after = await size();
      for (const i of [0, 1]) expect(Math.abs(after[i]! - before[i]!), `${name} at ${width}px ${font}: ${before} became ${after}`).toBeLessThan(1);
      await context.close();
    }
  }
});

test("stability: a recorded stream replays to the same state and DOM", async ({ page }, info) => {
  await page.evaluate(() => window.metrics.openForAppends(100));
  await page.evaluate(() => window.metrics.append(100));
  const result = await page.evaluate(() => window.metrics.replayMatches());
  report(info, page, "replay", result);
  expect(result).toMatchObject({ state: true, dom: true });
});

test("validation: every invalid fixture is refused and the prose stays", async ({ page }, info) => {
  const { invalid, control } = await page.evaluate(() => window.metrics.cases());
  await page.evaluate((n) => window.metrics.renderInvalid(n), control);
  await expect(page.locator(".prg-surface"), "a valid surface renders").toHaveText("Valid.");
  await expect(page.locator(".prg-omitted")).toHaveCount(0);
  expect(invalid.length).toBeGreaterThan(0);
  const refused: Record<string, string> = {};
  for (const name of invalid) {
    const { expected, codes } = await page.evaluate((n) => window.metrics.renderInvalid(n), name);
    refused[name] = codes.join(", ");
    await expect(page.locator("#root"), name).toContainText("The prose stays.");
    expect.soft(codes, `${name} is refused for its own fault`).toContain(expected);
    expect.soft(await page.locator(".prg-surface").count(), `${name} renders no surface`).toBe(0);
    await expect.soft(page.getByText("Part of this answer could not be shown."), `${name} tells the reader`).toHaveCount(1);
  }
  report(info, page, "validation", { fixtures: invalid.length, refused });
});

type Json = null | string | number | boolean | Json[] | { [k: string]: Json };
interface Shown {
  readonly kpis: Record<string, string>;
  readonly tables: Record<string, Record<string, string[]>>;
  readonly fields: Record<string, string>;
}
/**
 * What a reader should see for each golden fixture, written by hand from the fixture's host data:
 * KPIs by label, table rows by caption and first cell, record fields by name.
 */
const EXPECTED: Record<string, Partial<Shown>> = {
  "01-text-only": {},
  "02-single-metric": { kpis: { "Monthly revenue": "$1,200,000" } },
  "03-multi-metrics": { kpis: { Revenue: "$1,200,000", Orders: "3,400", Churn: "2.1%" } },
  "04-trend": { tables: { "Revenue by month": { "Jan 2026": ["$10"], "Feb 2026": ["$12"], "Mar 2026": ["$11"], "Apr 2026": ["$15"] } } },
  "05-single-row-series": { tables: { "Revenue by month": { "Jan 2026": ["$10"] } } }, // One row makes a table. Its field is called month, so this is a month and not a code.
  "06-comparison": { tables: { "Revenue and cost by region": { North: ["$120", "$80"], South: ["$90", "$70"], East: ["$150", "$95"], West: ["$60", "$40"] } } },
  "07-breakdown-valid": { tables: { "Traffic share by channel": { Search: ["45%"], Social: ["25%"], Email: ["20%"], Direct: ["10%"] } } },
  "08-breakdown-invalid-negative": { tables: { "Profit by business unit": { A: ["$45"], B: ["-$5"], C: ["$20"] } } },
  "09-breakdown-invalid-mixed-units": { tables: { Usage: { Storage: ["40", "GB"], Compute: ["12", "hours"], Egress: ["5", "GB"] } } },
  "10-breakdown-invalid-too-many-categories": { tables: { "Share by language": { ts: ["30%"], py: ["20%"], go: ["15%"], rs: ["10%"], java: ["10%"], c: ["5%"], rb: ["5%"], php: ["5%"] } } },
  "11-evidence-section": { kpis: { "Net promoter score": "42" }, tables: { "Survey responses": { SMB: ["40", "120"], Enterprise: ["48", "45"] } } },
  "12-duplicate-factid": { kpis: { Revenue: "$100", Orders: "7" } },
  "13-plan-checklist": {},
  "14-record-detail": { fields: { ID: "A-17", Total: "42.5", Placed: "Mar 1, 2026", Paid: "Yes" } },
  "15-zero-metric": { kpis: { "Open incidents": "0" } },
  "16-explain-evidence-only": { tables: { "p95 latency": { api: ["120"], web: ["180"] } } },
  "17-missing-metric": {},
};
/** Reads what is on the page. A chart and its table can share a caption; both must then agree. */
const readPage = (page: Page) =>
  page.evaluate(() => {
    const text = (el: Element | null | undefined) => (el?.textContent ?? "").trim().replaceAll("\u2212", "-");
    const kpis = Object.fromEntries([...document.querySelectorAll(".prg-kpi")].map((k) => [text(k.querySelector(".prg-kpi-label")), text(k.querySelector(".prg-kpi-value"))]));
    const tables = [...document.querySelectorAll(".prg-surface table")].map((t) => ({ caption: text(t.querySelector("caption")), rows: Object.fromEntries([...t.querySelectorAll("tbody tr")].map((r) => [text(r.children[0]), [...r.children].slice(1).map(text)])) }));
    const fields = Object.fromEntries([...document.querySelectorAll(".prg-surface dt")].map((dt) => [text(dt), text(dt.nextElementSibling)]));
    return { kpis, tables, fields };
  });
type Page_ = Awaited<ReturnType<typeof readPage>>;
/** Every difference between the page and the expectation, in both directions. */
function differences(shown: Page_, want: Partial<Shown>): string[] {
  const out: string[] = [];
  const same = (where: string, a: unknown, b: unknown) => JSON.stringify(a) !== JSON.stringify(b) && out.push(`${where}: shows ${JSON.stringify(a)}, expected ${JSON.stringify(b)}`);
  same("KPIs", Object.entries(shown.kpis).sort(), Object.entries(want.kpis ?? {}).sort());
  same("fields", Object.entries(shown.fields).sort(), Object.entries(want.fields ?? {}).sort());
  const captions = new Set(shown.tables.map((t) => t.caption));
  same("captions", [...captions].sort(), Object.keys(want.tables ?? {}).sort());
  for (const t of shown.tables) same(`table ${t.caption}`, Object.entries(t.rows).sort(), Object.entries(want.tables?.[t.caption] ?? {}).sort());
  return out;
}
const numbersIn = (v: Json): number => (typeof v === "number" ? 1 : v && typeof v === "object" ? Object.values(v).reduce<number>((n, x) => n + numbersIn(x), 0) : 0);
/** The data with its first two different numbers swapped, or its last number removed. */
function tamper(data: Json, how: "swap" | "drop"): Json {
  const copy = structuredClone(data);
  const slots: { at: Record<string, Json>; key: string }[] = [];
  const walk = (v: Json) => {
    if (v && typeof v === "object") for (const [key, x] of Object.entries(v)) typeof x === "number" ? slots.push({ at: v as Record<string, Json>, key }) : walk(x);
  };
  walk(copy);
  if (how === "drop") delete slots.at(-1)!.at[slots.at(-1)!.key];
  else {
    const a = slots[0]!;
    const b = slots.find((s) => s.at[s.key] !== a.at[a.key])!;
    [a.at[a.key], b.at[b.key]] = [b.at[b.key]!, a.at[a.key]!];
  }
  return copy;
}

test("data grounding: every value in the golden fixtures is the one its host data holds", async ({ page }, info) => {
  const { compose } = await page.evaluate(() => window.metrics.cases());
  expect(Object.keys(EXPECTED).sort()).toEqual([...compose].sort());
  let values = 0;
  const caught = { swapped: 0, missing: 0 };
  for (const name of compose) {
    const want = EXPECTED[name]!;
    const data = (await page.evaluate((n) => window.metrics.render("compose", n), name)) as Json;
    expect.soft(differences(await readPage(page), want), name).toEqual([]);
    const listed = Object.values(want.kpis ?? {}).length + Object.values(want.fields ?? {}).length + Object.values(want.tables ?? {}).reduce((n, t) => n + Object.values(t).flat().length, 0);
    values += listed;
    // The check must fail when the page shows a wrong or missing value.
    if (listed === 0) continue;
    for (const [how, key] of [["swap", "swapped"], ["drop", "missing"]] as const) {
      if (numbersIn(data) < (how === "swap" ? 2 : 1) || name === "12-duplicate-factid") continue;
      await page.evaluate(({ n, json }) => void window.metrics.render("compose", n, JSON.parse(json)), { n: name, json: JSON.stringify(tamper(data, how)) });
      const noticed = differences(await readPage(page), want).length > 0;
      expect.soft(noticed, `${name} with a ${key} value`).toBe(true);
      if (noticed) caught[key]++;
    }
  }
  report(info, page, "grounding", { fixtures: compose.length, valuesChecked: values, tamperedFixturesCaught: caught });
});

test("layout: no horizontal overflow at 320, 480, 768 and 1200 px", async ({ page }, info) => {
  const { catalog, compose, showcase } = await page.evaluate(() => window.metrics.cases());
  const all = [...catalog.map((n) => ["catalog", n] as const), ...compose.map((n) => ["compose", n] as const), ...showcase.map((n) => ["showcase", n] as const)];
  // Wider than most systems' own font, so that what fits here fits there.
  await page.addStyleTag({ content: ".prg-message { --prg-font: Verdana, 'DejaVu Sans', sans-serif !important; --prg-font-display: Verdana, 'DejaVu Sans', sans-serif !important }" });
  const failures: string[] = [];
  for (const width of [320, 480, 768, 1200]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [group, name] of [...all, ["stress", "long words and large numbers"] as const]) {
      if (group === "stress") expect(await page.evaluate(() => window.metrics.renderStress())).toEqual([]);
      else await page.evaluate(([g, n]) => window.metrics.render(g, n), [group, name] as const);
      // Fixtures 01 and 17 rightly show no surface; everything else must, or nothing was measured.
      if (!/^(01|17)-/.test(name)) expect(await page.locator(".prg-surface").count(), `${group}/${name} rendered`).toBeGreaterThan(0);
      if (group === "stress") await expect(page.locator(".prg-markdown table")).toBeVisible();
      const bad = await page.evaluate(() => {
        // Only these may scroll sideways. Anything else that scrolls hides an overflow.
        const MAY = ".prg-scroll, .prg-matrix-scroll, .prg-shelf-cards, .prg-board-lanes, pre, .prg-tablist, .katex:has(> math[display=block]), .prg-markdown :is(p, li, td):has(> .katex), .prg-markdown table";
        const scrolls = (el: Element | null): boolean => !!el && el.id !== "root" && ((el.matches(MAY) && /(auto|scroll)/.test(getComputedStyle(el).overflowX)) || scrolls(el.parentElement));
        // A ranking bar is full width and slid back under its track, and a flashcard is dealt from past its panel. Both must really be clipped.
        const slid = (el: Element) => /(hidden|clip)/.test(getComputedStyle(el.closest(".prg-ranking-track, .prg-flash") ?? document.body).overflowX) && el.matches(".prg-ranking-track > i, .prg-flash-in, .prg-flash-in *");
        const out = document.documentElement.scrollWidth > document.documentElement.clientWidth ? [`page is ${document.documentElement.scrollWidth}px wide`] : [];
        for (const el of document.querySelectorAll("#root .prg-message *")) {
          const box = el.getBoundingClientRect();
          // Screen-reader-only text is clipped on purpose; tables and code scroll on purpose.
          if (box.width > 1 && (box.right > document.documentElement.clientWidth + 1 || box.left < -1) && !el.closest(".prg-sr") && !slid(el) && !scrolls(el.parentElement)) out.push(`${el.tagName.toLowerCase()}.${el.getAttribute("class")} spans ${Math.round(box.left)} to ${Math.round(box.right)}px`);
        }
        return out.slice(0, 3);
      });
      if (bad.length) failures.push(`${width}px ${group}/${name}: ${bad.join("; ")}`);
    }
  }
  report(info, page, "layout", { widths: [320, 480, 768, 1200], cases: all.length + 1, failures });
  expect(failures).toEqual([]);
});

test("smoothness: layout shift and frame pacing while the showcase answers stream", async ({ page }, info) => {
  test.setTimeout(240_000);
  const { showcase } = await page.evaluate(() => window.metrics.cases());
  const answers: Record<string, { cumulativeLayoutShift: number | null; frameP50Ms: number; frameP95Ms: number; longestFrameMs: number; framesOver50Ms: number; frames: number; blocksArrived: number }> = {};
  for (const name of showcase) {
    const { shift, frames, arrived, left } = await page.evaluate((n) => window.metrics.playback(n), name);
    answers[name] = { cumulativeLayoutShift: shift === null ? null : Math.round(shift * 10_000) / 10_000, frameP50Ms: round(quantile(frames, 0.5)), frameP95Ms: round(quantile(frames, 0.95)), longestFrameMs: round(Math.max(...frames)), framesOver50Ms: frames.filter((f) => f > 50).length, frames: frames.length, blocksArrived: arrived };
    expect.soft(left, `${name}: arrival marks left behind`).toBe(0);
  }
  report(info, page, "smoothness", { answers });
  // 0.1 is the Core Web Vitals "good" threshold; the PRD sets none. Frame times are reported, not judged:
  // they depend on the machine and its display.
  for (const [name, a] of Object.entries(answers)) if (a.cumulativeLayoutShift !== null) expect.soft(a.cumulativeLayoutShift, name).toBeLessThan(0.1);
  expect(Object.values(answers).reduce((n, a) => n + a.blocksArrived, 0)).toBeGreaterThan(0);
});
