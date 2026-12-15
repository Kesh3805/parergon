import { expect, test } from "@playwright/test";
import { ask, lastAnswer, prefs, settled } from "./helpers";

test.describe("devtools", () => {
  test.beforeEach(async ({ page }) => {
    await prefs(page, { speed: "instant", tab: "events" });
  });

  test("scrubbing the timeline moves the answer back in time", async ({ page }) => {
    await page.goto("/");
    await settled(page);
    const timeline = page.getByRole("slider", { name: "Event timeline" });
    await timeline.focus();
    await page.keyboard.press("Home");
    await page.keyboard.press("ArrowRight");
    await expect(lastAnswer(page)).toContainText("Viewing event 1 of");
    await expect(lastAnswer(page).locator(".prg-kpi")).toHaveCount(0);
    await page.getByRole("button", { name: "Jump to end" }).click();
    await expect(lastAnswer(page).locator(".prg-kpi").first()).toBeVisible();
    await expect(lastAnswer(page)).not.toContainText("Viewing event");
  });

  test("a permalink restores the answer at an event without streaming", async ({ page }) => {
    await page.goto("/#s=planned&p=3");
    await expect(lastAnswer(page)).toContainText("Viewing event 3 of");
    await expect(page.locator(".answer-meta .live-tag")).toHaveCount(0);
  });

  test("inspect mode selects a node in an answer and explains its binding", async ({ page }) => {
    await page.goto("/");
    await settled(page);
    await page.getByRole("button", { name: "Inspect", exact: true }).click();
    await lastAnswer(page).locator(".prg-kpi").first().click();
    const drawer = page.getByRole("complementary", { name: "Inspector" });
    await expect(drawer.getByRole("heading", { level: 2 })).toContainText("Kpi");
    await expect(drawer).toContainText("/monthly");
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
  });

  test("the devtools follow the answer you inspect", async ({ page }) => {
    await page.goto("/");
    await settled(page);
    await ask(page, "How is the quarter going?");
    await settled(page);
    await expect(page.locator(".devtools-subject")).toHaveText("How is the quarter going?");
    await page.getByRole("article", { name: "Answer to: Show revenue by region" }).getByRole("button", { name: "Show this answer in the devtools" }).click();
    await expect(page.locator(".devtools-subject")).toHaveText("Show revenue by region");
  });

  test("the command palette asks a question", async ({ page }) => {
    await page.goto("/");
    await settled(page);
    await page.keyboard.press("Control+k");
    const palette = page.getByRole("dialog", { name: "Command palette" });
    await expect(palette).toBeVisible();
    await palette.getByRole("combobox").fill("quarter");
    await page.keyboard.press("Enter");
    await expect(palette).toBeHidden();
    await settled(page);
    await expect(lastAnswer(page)).toHaveAccessibleName("Answer to: How is the quarter going?");
  });

  test("the streaming speed persists", async ({ page }) => {
    await page.goto("/");
    await settled(page);
    const speed = page.getByRole("group", { name: "Answer streaming speed" });
    await speed.getByRole("button", { name: "4×" }).click();
    await page.reload();
    await expect(page.getByRole("group", { name: "Answer streaming speed" }).getByRole("button", { name: "4×" })).toHaveAttribute("aria-pressed", "true");
  });

  test("export produces a runnable React example", async ({ page }) => {
    await page.goto("/");
    await settled(page);
    await page.locator("#tab-export").click();
    await expect(page.getByLabel("Exported code")).toContainText("ParergonMessage");
  });
});
