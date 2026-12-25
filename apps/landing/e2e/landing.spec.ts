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
    await page.getByRole("button", { name: "Makes one up" }).click();
    expect(await axe(page)).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test("nothing touches the frame round a live answer", async ({ page }) => {
  await page.goto("/");
  for (const width of [390, 820, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.querySelector(".next")!.getBoundingClientRect().top - document.querySelector(".talk .live")!.getBoundingClientRect().bottom)).toBeGreaterThanOrEqual(16);
  }
});

for (const [system, other] of [["dark", "light"], ["light", "dark"]] as const) {
  test(`the ${other} theme can be chosen on a ${system} system, and is kept`, async ({ page }) => {
    test.setTimeout(60_000); // The check for accessibility reads the whole page.
    await page.emulateMedia({ colorScheme: system });
    await page.goto("/");
    const button = page.getByRole("button", { name: "Dark theme" });
    const look = () => page.evaluate(() => [getComputedStyle(document.body).backgroundColor, getComputedStyle(document.querySelector(".answers .prg-surface")!).color]);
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
    // What was chosen stays chosen, whatever the system does later.
    await page.emulateMedia({ colorScheme: other });
    await button.click();
    await page.emulateMedia({ colorScheme: system });
    await page.emulateMedia({ colorScheme: other });
    await expect(button).toHaveAttribute("aria-pressed", String(system === "dark"));
    expect(await look()).toEqual(before);
    // Another page of the same address may be told to follow the system: this one does too.
    await page.evaluate(() => {
      localStorage.setItem("parergon.theme", "system");
      dispatchEvent(new StorageEvent("storage", { key: "parergon.theme" }));
    });
    await expect(button).toHaveAttribute("aria-pressed", String(other === "dark"));
  });
}

test("a kept theme is there before any of the page's own script", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.addInitScript(() => localStorage.setItem("parergon.theme", "light"));
  await page.route("**/files/*.js", (route) => route.abort());
  await page.goto("/");
  expect(await page.evaluate(() => [getComputedStyle(document.body).backgroundColor, document.querySelector(".answers [data-parergon-theme]")!.getAttribute("data-parergon-theme")])).toEqual(["rgb(223, 227, 228)", "light"]);
});

test("a typed figure is refused by the engine, and the reason is the engine's", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "The model can make up $9,000,000. Your data says $1,520,000." })).toBeVisible();
  const framed = page.locator(".framed");
  await page.getByRole("button", { name: "Points at your data" }).click();
  await expect(framed.getByText("$1,520,000")).toBeVisible();
  await page.getByRole("button", { name: "Makes one up" }).click();
  await expect(framed.getByText("Part of this answer could not be shown.")).toBeVisible();
  await expect(framed.getByText("Next quarter should come in a little higher.")).toBeVisible();
  await expect(framed).not.toContainText("9,000,000");
  await expect(page.locator(".verdict code").last()).toContainText(/bind|data/i);
  // And what it does not check is said, not left to be found out.
  await page.getByRole("button", { name: "Says it in a sentence" }).click();
  await expect(framed).toContainText("$9,000,000");
  await expect(page.locator(".verdict")).toContainText("does not check");
});

test("a receipt whose total is wrong says so", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".wall")).toContainText("The lines here add up to $239.82, not $259.82.");
  // It opens as it is reached, and says by how much.
  await page.locator(".prg-receipt-check").scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, 300);
  await expect(page.getByText("Too much by")).toBeVisible();
  await expect(page.locator(".prg-receipt-check dd").last()).toHaveText("$20.00");
});

test("every card is drawn", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".wall .prg-surface")).toHaveCount(6);
  await expect(page.locator(".wall")).not.toContainText("could not be shown");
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
test("on a phone, the page never grows wider than the screen @responsive", async ({ page }) => {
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
  expect(loose).toEqual([]);
  const seen = await measure();
  // And a finger cannot move the page itself sideways.
  expect(await page.evaluate(() => (scrollBy(400, 0), scrollX))).toBe(0);
  expect({ scroll: seen.scroll, inner: seen.inner, scale: seen.scale }, seen.wide.join("; ")).toEqual({ scroll: width, inner: width, scale: 1 });
});

test("it reads without script", async ({ browser }) => {
  const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage();
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Turn AI responses into interfaces.");
  await expect(page.locator(".answers")).toContainText("$2,747,000");
  await page.close();
});

test("a sentence the data no longer bears out is marked, and only then", async ({ page }) => {
  await page.goto("/");
  const february = page.getByRole("slider").nth(1);
  const stale = page.getByText("No longer true");
  // 398,000 against January's 412,000: each press adds 5,000, so two keep the dip and three end it.
  await february.focus();
  for (let i = 0; i < 2; i++) await page.keyboard.press("ArrowRight");
  await expect(february).toHaveText("408000");
  await expect(stale).toHaveCount(0);
  await page.keyboard.press("ArrowRight");
  await expect(stale).toBeVisible();
  await expect(page.locator(".was text")).toHaveText("+$15,000");
  await page.getByRole("button", { name: "Put it back" }).click();
  await expect(stale).toHaveCount(0);
  await expect(page.locator(".was[data-on]")).toHaveCount(0);
});

test("a second press on the way turns the light round, and nothing is left behind", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  const button = page.getByRole("button", { name: "Dark theme" });
  const box = (await button.boundingBox())!;
  const press = () => page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  // Held still part of the way, so that a slow machine cannot finish it first.
  const light = () => page.evaluate(() => document.getAnimations().find((a) => (a.effect as KeyframeEffect | null)?.pseudoElement === "::view-transition-new(root)")?.playbackRate);
  await press();
  await expect.poll(light).toBe(1);
  await page.evaluate(() => document.getAnimations().find((a) => (a.effect as KeyframeEffect | null)?.pseudoElement === "::view-transition-new(root)")!.pause());
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await press();
  await expect(button).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator("html")).not.toHaveAttribute("data-reveal");
  await press();
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("html")).not.toHaveAttribute("data-reveal");
});
