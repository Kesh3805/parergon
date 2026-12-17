import { expect, test, type Page } from "@playwright/test";
import { axe, lastAnswer, prefs, settled } from "./helpers";

async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
}

async function smallTargets(page: Page) {
  return page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>(".studio button, .studio input, .studio [role=tab]")]
      .filter((el) => el.offsetParent && !el.closest(".answer-body, .catalog-stage, [inert]"))
      .map((el) => ({ name: el.getAttribute("aria-label") ?? el.textContent?.trim().slice(0, 20), box: el.getBoundingClientRect() }))
      .filter(({ box }) => box.width < 24 || box.height < 24)
      .map(({ name }) => name),
  );
}

test.describe("phone @responsive", () => {
  test("the chat comes first, fits the width and has no small targets", async ({ page }) => {
    await prefs(page, { speed: "instant" });
    await page.goto("/");
    await settled(page);
    await expect(lastAnswer(page).locator(".prg-kpi").first()).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Message" })).toBeInViewport();
    await noOverflow(page);
    expect(await smallTargets(page)).toEqual([]);
    expect(await axe(page)).toEqual([]);
  });

  test("the inspector opens as a bottom sheet", async ({ page }) => {
    await prefs(page, { speed: "instant" });
    await page.goto("/");
    await settled(page);
    await page.getByRole("button", { name: "Inspect", exact: true }).click();
    await lastAnswer(page).locator(".prg-kpi").first().tap();
    const drawer = page.getByRole("complementary", { name: "Inspector" });
    await expect(drawer).toBeVisible();
    const box = await drawer.boundingBox();
    const height = page.viewportSize()!.height;
    expect(box!.y).toBeGreaterThan(height * 0.3);
  });

  test("the catalog fits the width and hides the chat", async ({ page }) => {
    await page.goto("/#c=Table");
    await expect(page.getByRole("heading", { level: 2, name: "Table" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Chat" })).toBeHidden();
    await noOverflow(page);
    expect(await smallTargets(page)).toEqual([]);
    expect(await axe(page)).toEqual([]);
  });
});

test("no width cuts anything off, with an answer, without one, or in the catalog", async ({ page }) => {
  test.setTimeout(90_000);
  await prefs(page, { speed: "instant" });
  for (const width of [320, 344, 375, 390, 600, 768, 901, 960, 981, 1000, 1024, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/");
    await settled(page);
    const cut = () =>
      page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".top > *, .devtools, .chat-empty > *, .leader > *, .catalog-page > *")].filter((el) => el.offsetParent && el.getBoundingClientRect().right > innerWidth + 1).map((el) => el.className || el.tagName));
    expect(await cut(), `${width}px, an answer`).toEqual([]);
    await page.getByRole("button", { name: "New chat" }).click();
    await expect(page.locator(".chat-empty")).toBeVisible();
    expect(await cut(), `${width}px, a new chat`).toEqual([]);
    await page.goto("/#c=Kpi");
    await page.reload();
    await expect(page.locator(".catalog-stage .prg-message")).toBeVisible();
    expect(await cut(), `${width}px, the catalog`).toEqual([]);
    await noOverflow(page);
    await page.goto("/#c=Prompt");
    await page.reload();
    await expect(page.locator(".prompt-page")).toBeVisible();
    expect(await cut(), `${width}px, the prompt`).toEqual([]);
    await noOverflow(page);
    await page.goto("about:blank");
  }
});

test("a tap on a chart keeps its reading until something else is touched @responsive", async ({ page }) => {
  await page.goto("/#c=BarChart");
  const svg = page.locator(".catalog-stage svg[role=img]").first();
  await svg.waitFor();
  expect(await svg.getAttribute("data-pointed")).toBeNull();
  await svg.tap();
  await expect(svg).toHaveAttribute("data-pointed", "");
  await page.getByRole("heading", { level: 2 }).first().tap();
  await expect(svg).not.toHaveAttribute("data-pointed", "");
});
