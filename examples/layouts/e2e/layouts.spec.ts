import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { questions } from "../src/questions.ts";

const watch = (page: Page) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  return errors;
};

for (const width of [390, 768, 1440]) {
  test(`every answer now, ${width}px`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width, height: 900 });
    const errors = watch(page);
    for (const [i, q] of questions.entries()) {
      await page.goto(`/after.html?q=${q.id}&theme=${i % 2 ? "dark" : "light"}`);
      // Its first words come before any figure of it.
      const lead = q.text.replace(/\*\*/g, "").slice(0, 24);
      await expect.poll(async () => (await page.locator("#root").innerText()).trimStart().slice(0, 24), q.id).toBe(lead);
      await expect(page.locator(".prg-surface"), q.id).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), q.id).toBeLessThanOrEqual(0);
      expect((await new AxeBuilder({ page }).disableRules(["page-has-heading-one"]).analyze()).violations.map((v) => `${q.id}: ${v.id} ${v.nodes[0]?.html}`)).toEqual([]);
    }
    expect(errors).toEqual([]);
  });
}

test("the page shows both answers at each width and theme, with no sideways scroll", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = watch(page);
  for (const wide of [390, 1440]) {
    await page.setViewportSize({ width: wide, height: 900 });
    await page.goto("/");
    for (const width of ["390 px", "768 px", "1440 px"]) {
      await page.getByRole("radio", { name: width }).check();
      await expect(page.frameLocator(`iframe[title^="Now"]`).first().locator("strong").first()).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    }
    await page.getByRole("radio", { name: "Dark" }).check();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    expect((await new AxeBuilder({ page }).exclude("iframe").analyze()).violations.map((v) => v.id)).toEqual([]);
  }
  expect(errors).toEqual([]);
});

test("a table, a chart or facts alone fill a column of an app, and are held narrower only on a wide page", async ({ page }) => {
  await page.setViewportSize({ width: 1500, height: 900 });
  const found = { narrow: 0, broad: 0 };
  for (const q of questions) {
    await page.goto(`/after.html?q=${q.id}`);
    await expect(page.locator(".prg-surface"), q.id).toBeVisible();
    const alone = page.locator(".prg-surface > .prg-node > :is(.prg-scroll, .prg-chart, .prg-keyvalue, .prg-card, .prg-checklist, .prg-timeline)");
    if ((await alone.count()) === 0) continue;
    const widthIn = async (width: number) => {
      await page.locator("#root").evaluate((root, w) => (root.style.width = `${w}px`), width);
      return page.evaluate(() => {
        const surface = document.querySelector(".prg-surface")!;
        return { its: surface.querySelector(":scope > .prg-node > *")!.getBoundingClientRect().width, room: surface.getBoundingClientRect().width };
      });
    };
    for (const width of [664, 692, 780]) {
      const { its, room } = await widthIn(width);
      expect(room - its, `${q.id} at ${width}`).toBeLessThanOrEqual(1);
    }
    const { its, room } = await widthIn(1000);
    const narrow = its < 700;
    found[narrow ? "narrow" : "broad"]++;
    if (narrow) expect(its, q.id).toBe(640);
    else expect(room - its, q.id).toBeLessThanOrEqual(1);
    expect((await widthIn(1300)).its, q.id).toBe(narrow ? 640 : 960);
  }
  expect(found.narrow).toBeGreaterThan(0);
  expect(found.broad).toBeGreaterThan(0);
});

test("a chart's axes are drawn as soon as they are loaded, not held back", async ({ page }) => {
  await page.addInitScript(() => {
    new MutationObserver((_, watch) => {
      if (!document.querySelector(".prg-axes")) return;
      watch.disconnect();
      (window as never as { axes: number }).axes = performance.now();
    }).observe(document, { childList: true, subtree: true });
  });
  const waits: number[] = [];
  for (const id of ["stock", "weekend", "stock"]) {
    await page.goto(`/after.html?q=${id}`);
    await expect(page.locator(".prg-axes").first()).toBeAttached();
    waits.push(await page.evaluate(() => (window as never as { axes: number }).axes - (performance.getEntriesByType("resource") as PerformanceResourceTiming[]).find((r) => r.name.includes("dynamic-parts"))!.responseEnd));
  }
  // React holds back what waits in a Suspense boundary for 300 ms and more. The best of three, as the computer may be busy.
  expect(Math.min(...waits)).toBeLessThan(250);
});
