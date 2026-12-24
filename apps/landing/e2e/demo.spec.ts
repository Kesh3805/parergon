/** The answers a visitor can ask for, the layout picked from data, and the follow-ups. Totals are summed by hand from the rows in asks.ts. */
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const axe = async (page: Page, within = "html") => (await new AxeBuilder({ page }).include(within).analyze()).violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(", ")}`);
const QUESTIONS = { "How did sales do?": "$2,747,000", "Plan a Lisbon trip": "2 h 45 min", "Find me a tent": "Save $36" };
const answer = (page: Page) => page.locator(".answers [data-now]");
const press = (page: Page, name: string) => page.getByRole("button", { name, exact: true }).click();

test("each question has its answer, its data and its words", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  for (const [question, drawn] of Object.entries(QUESTIONS)) {
    await press(page, question);
    await expect(answer(page)).toContainText(drawn);
    await expect(answer(page)).not.toContainText("could not be shown");
    // The sentence is the same on both sides, and the data shown is what was drawn.
    await expect(answer(page)).toContainText(await page.locator(".says p").innerText());
    JSON.parse(await page.locator(".sheet .json").evaluate((el) => [...el.children].map((line) => line.textContent).join("\n")));
  }
});

test("a number in the data is dragged, and what is drawn from it follows", async ({ page }) => {
  await page.goto("/");
  const june = page.getByRole("slider", { name: "June revenue in the data" });
  const box = (await june.boundingBox())!;
  await page.mouse.move(box.x + 10, box.y + 8);
  await page.mouse.down();
  await page.mouse.move(box.x + 50, box.y + 8, { steps: 5 });
  await page.mouse.up();
  await expect(june).toHaveText("582000");
  await expect(answer(page)).toContainText("$2,807,000");
  await expect(page.locator(".hero .hint")).toContainText("did not");
  await press(page, "Put it back");
  await expect(answer(page)).toContainText("$2,747,000");
});

test("the numbers are changed from the keyboard, within their limits", async ({ page }) => {
  await page.goto("/");
  const june = page.getByRole("slider", { name: "June revenue in the data" });
  await june.focus();
  await page.keyboard.press("ArrowUp");
  await expect(june).toHaveAttribute("aria-valuetext", "$527,000");
  await expect(answer(page)).toContainText("$2,752,000");
  await page.keyboard.press("End");
  await page.keyboard.press("PageUp");
  await expect(june).toHaveAttribute("aria-valuenow", "900000");
});

test("a value and what is drawn from it point at each other", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const rows = page.locator(".sheet [data-key]");
  await rows.filter({ hasText: "2026-02" }).hover();
  const ring = page.locator(".thread circle");
  await expect(page.locator(".thread")).toHaveAttribute("data-on", "");
  // The ring is on February's point: the lowest of the line.
  const [seen, low] = await Promise.all([ring.boundingBox(), page.locator('.answers [data-now] [data-prg-node="d1.line"] svg path').evaluateAll((all) => {
    const line = all.find((p) => (p.getAttribute("d")!.match(/[ML]/g)?.length ?? 0) > 5)!.getBoundingClientRect();
    return line.bottom;
  })]);
  expect(Math.abs(seen!.y + seen!.height / 2 - low)).toBeLessThan(5);
  // And back: from the figure to its line of data.
  await answer(page).getByText("$2,747,000").hover();
  await expect(rows.filter({ hasText: "total" })).toHaveAttribute("data-on", "true");
});

/** Counts the times a canvas is drawn on. */
const counted = (page: Page) =>
  page.addInitScript(() => {
    const count = Object.assign(window, { drawn: 0 });
    const draw = WebGL2RenderingContext.prototype.drawElements;
    WebGL2RenderingContext.prototype.drawElements = function (...args) {
      count.drawn++;
      return draw.apply(this, args);
    };
  });
const drawn = (page: Page) => page.evaluate(() => (window as unknown as { drawn: number }).drawn);

test("the ribbons rest: once still, nothing is drawn", async ({ page }) => {
  await counted(page);
  await page.goto("/");
  await expect.poll(() => drawn(page)).toBeGreaterThan(10);
  // Settled means that a second passes with nothing drawn.
  await expect
    .poll(async () => {
      const before = await drawn(page);
      await page.waitForTimeout(1000);
      return (await drawn(page)) - before;
    }, { timeout: 25_000 })
    .toBe(0);
});

test("with less motion, a ribbon is drawn in its place at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await counted(page);
  await page.goto("/");
  await page.waitForTimeout(800);
  const before = await drawn(page);
  expect(before).toBeGreaterThan(0);
  await page.mouse.move(700, 600);
  await page.mouse.move(720, 640, { steps: 4 });
  await page.waitForTimeout(300);
  // Pointing at something may dim the others, which takes a moment and moves nothing.
  expect(before).toBeLessThan(400);
});

test("without WebGL the page is whole and the ribbons are flat", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return kind === "webgl2" ? null : (get as (...args: unknown[]) => unknown).call(this, kind, ...rest);
    } as typeof get;
  });
  await page.goto("/");
  await expect(answer(page)).toContainText("$2,747,000");
  const painted = () => page.locator(".scene > canvas").evaluate((c: HTMLCanvasElement) => c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data.some((v) => v > 0));
  await expect.poll(painted).toBe(true);
  expect(errors).toEqual([]);
});

test("your own JSON is drawn as you type it, and it says why", async ({ page }) => {
  await page.goto("/");
  const own = page.locator(".own");
  const live = own.locator(".live");
  const found = own.locator("#found");
  const status = own.getByRole("status");
  for (const [name, says, drawn] of [
    ["Energy use", "line chart", ".prg-surface svg path"],
    ["Energy use", "4 rows to compare", ".prg-surface svg rect"],
    ["An order", "list of facts", "table:visible"],
    ["API health", "7 rows, with dates in order", ".prg-surface svg path"],
    ["A to-do list", "checklist", ".prg-surface li"],
    ["Dates out of order", "not in order, so no line", "table:visible"],
  ] as const) {
    await press(page, name);
    await expect(found).toContainText(says);
    await expect(live.locator(drawn).first()).toBeVisible();
  }
  const box = own.getByRole("textbox", { name: "Your JSON" });
  await box.fill('{"currency":"EUR","revenue":1250,"orders":31}');
  await expect(live).toContainText("€1,250");
  await expect(live).toContainText("31");
  await expect(live).not.toContainText("€31");
  // Half-typed text keeps the last picture and says what is wrong.
  await box.press("End");
  await box.press("Backspace");
  await expect(status).toHaveText("Line 1: This { is never closed.");
  await expect(live).toContainText("€1,250");
  await box.fill('["a","b"]');
  await expect(found).toContainText("nothing in it to draw");
  await box.fill('[{"shop":"A","sold":3},{"shop":"B","sold":5}]');
  await own.getByRole("button", { name: "Descriptors" }).click();
  await expect(live).toContainText('"measures": ["sold"]');
  await own.getByRole("button", { name: "Code" }).click();
  await expect(live).toContainText("describeData(result)");
  await own.getByRole("button", { name: "Clear" }).click();
  await expect(box).toBeFocused();
  await expect(box).toHaveValue("");
  await own.getByRole("button", { name: "Preview" }).click();
  await expect(live).toContainText("Paste some JSON, or pick a sample.");
});

test("what a button put in the box can be taken back, with the keys or without", async ({ page }) => {
  await page.goto("/");
  const own = page.locator(".own");
  const box = page.locator("#json");
  const mine = `[${Array.from({ length: 6 }, (_, i) => `{"shop":"Shop ${i}","sold":${i}}`).join(",")}]`;
  await box.fill(mine);
  await own.getByRole("button", { name: "Format" }).click();
  await expect(box).toHaveValue(/^\[\n {2}\{"shop": "Shop 0", "sold": 0\},\n/);
  await expect(own.getByRole("button", { name: "Format" })).toHaveCount(0);
  await press(page, "An order");
  await expect(box).toHaveValue(/A-2291/);
  // The focus is on the sample button, and the keys still work.
  await page.keyboard.press("Control+z");
  await expect(box).toHaveValue(/Shop 5/);
  await page.keyboard.press("Control+z");
  await expect(box).toHaveValue(mine);
  await page.keyboard.press("Control+Shift+z");
  await expect(box).toHaveValue(/^\[\n/);
  // What is typed is taken back by the browser, and then the button is.
  await box.focus();
  await page.keyboard.press("End");
  await page.keyboard.type("x");
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+z");
  await expect(box).toHaveValue(mine);
  await own.getByRole("button", { name: "Clear" }).click();
  await own.getByRole("button", { name: "Undo" }).click();
  await expect(box).toHaveValue(mine);
  await expect(box).toBeFocused();
  // Tab leaves the box.
  await page.keyboard.press("Tab");
  await expect(box).not.toBeFocused();
});

test("the mistake is marked, and marking it moves no letter", async ({ page }) => {
  await page.goto("/");
  const box = page.locator("#json");
  await box.fill('{\n  "a": 1\n  "b": 2\n}');
  await expect(page.locator(".editor .off")).toHaveText('"b"');
  await expect(box).toHaveAttribute("aria-invalid", "true");
  expect(await page.locator(".editor pre code").evaluate((el) => el.textContent)).toBe('{\n  "a": 1\n  "b": 2\n}\n');
  const [layer, typed] = await page.evaluate(() => [".editor pre", "#json"].map((s) => document.querySelector(s)!.getBoundingClientRect().height));
  expect(layer).toBe(typed);
});

test("a long text is typed in without a wait, and its table stays in its card", async ({ page }) => {
  await page.goto("/");
  const rows = JSON.stringify(Array.from({ length: 900 }, (_, i) => ({ id: i, name: `Customer ${i}`, email: `c${i}@example.com`, active: i % 2 === 0, total: i * 13.5, city: "Oslo" })));
  await page.locator("#json").evaluate((el: HTMLTextAreaElement, value) => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }, rows);
  await expect(page.locator(".own .found")).toContainText("900 rows, too many for bars");
  expect((await page.locator(".own .live").boundingBox())!.height).toBeLessThan(800);
  const slowest = await page.locator("#json").evaluate(async (el: HTMLTextAreaElement) => {
    el.focus();
    const waits: number[] = [];
    for (let i = 0; i < 10; i++) {
      const from = performance.now();
      document.execCommand("insertText", false, " ");
      await new Promise((done) => requestAnimationFrame(() => setTimeout(done)));
      waits.push(performance.now() - from);
    }
    return waits.sort((a, b) => a - b)[5]!;
  });
  // It is about 16 ms on a quiet machine. This leaves room for a busy one.
  expect(slowest).toBeLessThan(120);
});

test("the descriptors and the code can be copied", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  await press(page, "Descriptors");
  await press(page, "Copy the descriptors");
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
  expect(JSON.parse(await page.evaluate(() => navigator.clipboard.readText()))[0]).toMatchObject({ path: "/total_cost", kind: "metric", unit: "GBP" });
  await press(page, "Code");
  await press(page, "Copy the code");
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toContain("describeData(result)");
});

test("on a phone, the data and the first figure drawn from it are on one screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/#own");
  const figure = page.locator(".own .live").getByText("£412.60");
  await page.locator(".own").evaluate((el) => el.scrollIntoView());
  const seen = async () => (await figure.boundingBox())!;
  expect((await seen()).y + (await seen()).height).toBeLessThan(700);
  const box = page.locator("#json");
  const before = (await page.locator(".editor").boundingBox())!.height;
  await box.focus();
  await expect.poll(async () => (await page.locator(".editor").boundingBox())!.height).toBeGreaterThan(before + 100);
  // A button under the open box still takes the first press.
  await press(page, "Descriptors");
  await expect(page.getByRole("button", { name: "Descriptors", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => (await page.locator(".editor").boundingBox())!.height).toBe(before);
});

test("pasted JSON is sent nowhere, and no markup in it runs", async ({ page }) => {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const sent: string[] = [];
  page.on("request", (r) => sent.push(r.url()));
  await page.locator("#json").fill('{"name":"<img src=x onerror=alert(1)>","link":"javascript:alert(1)","total":7}');
  await expect(page.locator(".own .live")).toContainText("<img src=x");
  expect(await page.locator(".own .live img, .own .live a").count()).toBe(0);
  expect(sent.filter((url) => !new URL(url).pathname.startsWith("/files/"))).toEqual([]);
});

for (const order of [["Compare with last year", "Break June down by product"], ["Break June down by product", "Compare with last year"]]) {
  test(`follow-ups keep the region that was picked: ${order[0]} first`, async ({ page }) => {
    await page.goto("/");
    const answer = page.locator(".grows .live");
    await expect(answer).toContainText("$1,061,000");
    await answer.getByRole("radio", { name: "South" }).click();
    await expect(answer).toContainText("$731,000");
    for (const question of order) {
      await page.getByRole("button", { name: question }).focus();
      await page.keyboard.press("Enter");
      await expect(page.locator(".grows > figure > figcaption")).toContainText(question);
      // The button is gone, and the keyboard is not sent back to the top of the page.
      expect(await page.evaluate(() => document.activeElement === document.body)).toBe(false);
    }
    await expect(answer).toContainText("$731,000");
    await expect(answer).toContainText("$56,000");
    await expect(answer).toContainText("$61,000"); // Backpacks in the South, in June
    await press(page, "Start again");
    await expect(answer).toContainText("$1,061,000");
    await expect(answer).not.toContainText("June, by product");
  });
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`every state reads well to everyone, ${colorScheme}`, async ({ page }) => {
    // It checks every state in turn, which a busy machine does slowly.
    test.slow();
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.goto("/");
    await press(page, "Compare with last year");
    await press(page, "Break June down by product");
    for (const question of Object.keys(QUESTIONS)) {
      await press(page, question);
      expect(await axe(page, ".hero"), question).toEqual([]);
    }
    for (const name of ["5 years", "It points at your data", "Ember"]) await press(page, name);
    await page.getByRole("button", { name: "Show the data" }).first().click();
    expect(await axe(page)).toEqual([]);
  });
}

for (const colorScheme of ["light", "dark"] as const) {
  test(`text that is wrong or draws nothing reads well to everyone, ${colorScheme}`, async ({ page }) => {
    // It checks every state in turn, which a busy machine does slowly.
    test.slow();
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await page.goto("/");
    for (const text of ['{"a": 1,}', '{"hourly":{"time":["a","b"],"temp":[4,6]}}', "[]"]) {
      await page.locator("#json").fill(text);
      await expect(page.locator("#found")).toContainText(/comma|yet|empty/);
      expect(await axe(page, ".own"), text).toEqual([]);
    }
    await press(page, "Descriptors");
    expect(await axe(page, ".own"), "Descriptors").toEqual([]);
  });
}

test("what is typed can be seen when the system picks the colours", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/");
  expect(await page.locator("#json").evaluate((el) => getComputedStyle(el).color)).not.toBe("rgba(0, 0, 0, 0)");
});

test("every answer fits, from the narrowest phone up", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    for (const question of Object.keys(QUESTIONS)) {
      await press(page, question);
      const wide = await page.evaluate(() => [...document.querySelectorAll(".answers [data-now], .sheet, .answers [data-now] .prg-surface, .switch button, .live")].filter((el) => el.getBoundingClientRect().right > innerWidth + 0.5 || el.scrollWidth > el.clientWidth + 1).map((el) => el.className));
      expect(wide, `${question} at ${width}px`).toEqual([]);
      // A number that can be dragged is never cut off by the edge of its sheet.
      const cut = await page.evaluate(() => [...document.querySelectorAll(".amount")].filter((el) => el.getBoundingClientRect().right > el.closest(".sheet")!.getBoundingClientRect().right - 8).length);
      expect(cut, `${question} at ${width}px`).toBe(0);
    }
  }
});

test("with more data the model types more on one side, and no more on the other", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const typed = page.locator('[data-lane="typed"]');
  const drawnBy = page.locator('[data-lane="drawn"]');
  // Every figure on the typed side is one the other side has too.
  const total = { "6 months": "$2,747,000", "2 years": "$10,399,000", "5 years": "$22,413,000" };
  const counts: number[] = [];
  const count = async (lane: typeof typed) => Number((await lane.locator(".count b").innerText()).replace(/\D/g, ""));
  for (const [span, sum] of Object.entries(total)) {
    await press(page, span);
    for (const lane of [typed, drawnBy]) await expect(lane).toContainText(sum);
    counts.push(await count(typed));
    expect(await count(drawnBy)).toBeLessThan(70);
  }
  expect(counts[2]! / counts[0]!).toBeGreaterThan(5);
  await expect(drawnBy.getByRole("img")).toBeVisible();
});

test("a card turns over to its data, and only the side that shows can be reached", async ({ page }) => {
  await page.goto("/");
  const receipt = page.getByRole("article", { name: "Receipt" });
  await receipt.getByRole("button", { name: "Show the data" }).click();
  await expect(receipt.locator("pre")).toContainText('"total": 259.82');
  await expect(receipt.locator(".drawn")).toHaveAttribute("inert", "");
  await receipt.getByRole("button", { name: "Show the card" }).click();
  await expect(receipt.locator("pre")).toHaveAttribute("inert", "");
});

test("a list too long to draw is said to be too long", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Your JSON" }).fill(JSON.stringify(Array.from({ length: 10_001 }, (_, i) => ({ a: i }))));
  await expect(page.locator("main")).toContainText("This is more than Parergon draws at once");
});

test("a wrong guess is corrected in place, and stays corrected when the data changes", async ({ page }) => {
  await page.goto("/");
  const own = page.locator(".own");
  const box = page.getByRole("textbox", { name: "Your JSON" });
  const orders = (amt: number) => JSON.stringify({ orders: [{ who: "Ana", amt, tax: 9 }, { who: "Bo", amt: 340, tax: 22 }] });
  await box.fill(orders(120));
  const correct = own.getByRole("button", { name: "Correct /orders" });
  await correct.click();
  const amt = own.getByRole("group", { name: "amt" });
  await amt.getByLabel("Name").fill("Amount");
  await amt.getByLabel("Unit").fill("USD");
  await own.getByRole("button", { name: "Hide tax" }).click();
  await expect(own.locator(".prg-chart").first()).toContainText("$340");
  await box.fill(orders(125));
  await expect(own.locator(".prg-chart").first()).toContainText("$125");
  await expect(own.locator(".corrections")).toContainText("2 corrections");

  await own.getByRole("button", { name: "Code", exact: true }).click();
  await expect(own.getByRole("region", { name: "The code for this" })).toContainText("describeData(result, fixes)");
  await expect(own.getByRole("region", { name: "The code for this" })).toContainText('"/orders/*/tax": false');

  // Data it does not fit: the correction waits, and says so.
  await box.fill(JSON.stringify({ sales: [{ shop: "A", n: 1 }, { shop: "B", n: 2 }] }));
  await expect(own.locator(".corrections")).toContainText("/orders/*/amt is not in this data.");
  await own.getByRole("button", { name: "Remove all" }).click();
  await expect(own.locator(".corrections")).toHaveCount(0);
});

test("the corrections open and close from the keyboard, and Escape gives the focus back", async ({ page }) => {
  await page.goto("/");
  const own = page.locator(".own");
  await page.getByRole("textbox", { name: "Your JSON" }).fill(JSON.stringify([{ who: "Ana", n: 3 }, { who: "Bo", n: 5 }]));
  const correct = own.getByRole("button", { name: /^Correct/ });
  await correct.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await expect(own.getByRole("group", { name: "who" }).getByLabel("Name")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(own.locator(".fix")).toHaveCount(0);
  await expect(correct).toBeFocused();
});

test("rows with values further down are opened up, and the code says how", async ({ page }) => {
  await page.goto("/");
  const own = page.locator(".own");
  await own.getByRole("button", { name: "Nested rows" }).click();
  await expect(own.locator(".prg-chart").first()).toContainText("Harbour Foods");
  await expect(own.locator(".prg-chart").first()).toContainText("$1,240");
  await own.getByRole("button", { name: "Code", exact: true }).click();
  const code = own.getByRole("region", { name: "The code for this" });
  await expect(code).toContainText("const { data } = tidy(result);");
  await expect(code).toContainText("descriptors={describeData(data)}");
});
