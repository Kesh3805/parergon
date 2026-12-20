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

for (const [system, other] of [["dark", "light"], ["light", "dark"]] as const) {
  test(`the ${other} theme can be chosen on a ${system} system, and is kept`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: system });
    await page.goto("/");
    const button = page.getByRole("button", { name: "Dark theme" });
    const look = () => page.evaluate(() => [getComputedStyle(document.body).backgroundColor, getComputedStyle(document.querySelector(".work .prg-surface")!).color]);
    await expect(button).toHaveAttribute("aria-pressed", String(system === "dark"));
    const before = await look();
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", String(other === "dark"));
    const after = await look();
    expect(after[0]).not.toBe(before[0]);
    expect(after[1]).not.toBe(before[1]);
    expect(await axe(page)).toEqual([]);
    await page.reload();
    await expect(button).toHaveAttribute("aria-pressed", String(other === "dark"));
    expect(await look()).toEqual(after);
    // Back to what the system has: nothing is kept, and it follows the system again.
    await button.click();
    await expect.poll(() => page.evaluate(() => localStorage.length)).toBe(0);
    await page.emulateMedia({ colorScheme: other });
    await expect(button).toHaveAttribute("aria-pressed", String(other === "dark"));
    expect(await look()).toEqual(after);
  });
}

test("a kept theme is there before any of the page's own script", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.addInitScript(() => localStorage.setItem("parergon.landing.theme", "light"));
  await page.route("**/files/*.js", (route) => route.abort());
  await page.goto("/");
  expect(await page.evaluate(() => [getComputedStyle(document.body).backgroundColor, document.querySelector(".work [data-parergon-theme]")!.getAttribute("data-parergon-theme")])).toEqual(["rgb(223, 227, 228)", "light"]);
});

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
  await page.getByRole("button", { name: "It points at your data" }).click();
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

// On a phone, a row that scrolls sideways must not make the page wider: the page would then zoom out, or move sideways under a finger.
test("on a phone, the page never grows wider than the screen, whichever cards are shown @responsive", async ({ page }) => {
  await page.goto("/");
  const width = page.viewportSize()!.width;
  const measure = () =>
    page.evaluate((width) => {
      const wide: string[] = [];
      for (const el of document.querySelectorAll("body *")) {
        const box = el.getBoundingClientRect();
        if (box.width === 0 || box.right <= width + 0.5) continue;
        // Anything inside a box that clips it sideways is fine; only what reaches the page counts.
        let clipped = false;
        for (let up = (el as HTMLElement).offsetParent ?? el.parentElement; up && up !== document.body; up = up.parentElement) {
          if (getComputedStyle(up).overflowX !== "visible") clipped = true;
        }
        const style = getComputedStyle(el);
        if (!clipped || style.position === "absolute" || style.position === "fixed") wide.push(`${el.tagName.toLowerCase()}.${String(el.className).trim().replace(/\s+/g, ".")} ${style.position} right ${Math.round(box.right)} in ${(el as HTMLElement).offsetParent?.className ?? "page"}`);
      }
      return { scroll: document.documentElement.scrollWidth, inner: innerWidth, scale: visualViewport?.scale ?? 1, wide: wide.slice(0, 12) };
    }, width);
  const trades = page.getByRole("group", { name: "Business" }).getByRole("button");
  for (const trade of await trades.all()) {
    await trade.click();
    const wall = page.locator(".wall");
    await wall.scrollIntoViewIfNeeded();
    await wall.evaluate((el) => el.scrollTo({ left: el.scrollWidth }));
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    // Whatever is placed against something inside a row that scrolls sideways stays inside that row.
    const loose = await page.evaluate(() =>
      [...document.querySelectorAll(".wall *, .trades *")]
        .filter((el) => ["absolute", "fixed"].includes(getComputedStyle(el).position))
        .filter((el) => !el.closest(".wall, .trades")!.contains((el as HTMLElement).offsetParent))
        .map((el) => `${el.tagName.toLowerCase()}.${String(el.className)}`),
    );
    expect(loose, await trade.textContent() ?? "").toEqual([]);
    const seen = await measure();
    // And a finger cannot move the page itself sideways.
    expect(await page.evaluate(() => (scrollBy(400, 0), scrollX))).toBe(0);
    expect({ scroll: seen.scroll, inner: seen.inner, scale: seen.scale }, `${await trade.textContent()}: ${seen.wide.join("; ")}`).toEqual({ scroll: width, inner: width, scale: 1 });
  }
});

test("it reads without script", async ({ browser }) => {
  const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("AI answers, drawn as cards from your data.");
  await expect(page.locator(".work .prg-kpi-value")).toHaveText("$2,747,000");
  await page.close();
});
