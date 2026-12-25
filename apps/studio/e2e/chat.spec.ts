import { expect, test } from "@playwright/test";
import { answers, ask, axe, composer, lastAnswer, prefs, settled } from "./helpers";

test.describe("chat", () => {
  test("asks the first question on load and streams the answer in", async ({ page }) => {
    // Slow enough that a loaded machine still sees it mid-stream.
    await prefs(page, { speed: 0.25 });
    await page.goto("/");
    const answer = lastAnswer(page);
    await expect(page.locator(".bubble").first()).toHaveText("Show revenue by region");
    // It streams: the answer is busy before it lands.
    await expect(page.locator(".answer-meta .live-tag")).toBeVisible();
    await expect(page.locator(".answer-meta .live-tag")).toHaveCount(0, { timeout: 40_000 });
    await expect(answer.locator(".prg-kpi").first()).toContainText("$");
    await expect(answer.locator(".prg-chart, .prg-table, table").first()).toBeVisible();
    await expect(page).toHaveURL(/#s=planned&p=\d+/);
    await expect(page.getByRole("status").filter({ hasText: "Answer complete" })).toBeAttached();
  });

  test("routes a typed question to the matching recorded answer", async ({ page }) => {
    await prefs(page, { speed: "instant" });
    await page.goto("/");
    await settled(page);
    await ask(page, "did the last deploy make latency worse?");
    await settled(page);
    await expect(answers(page)).toHaveCount(2);
    await expect(lastAnswer(page)).toContainText("p95 latency");
    await expect(composer(page)).toHaveValue("");
  });

  test("says it is offline when no recorded answer matches", async ({ page }) => {
    await prefs(page, { speed: "instant" });
    await page.goto("/");
    await settled(page);
    await ask(page, "what is the weather in Paris");
    await settled(page);
    await expect(lastAnswer(page)).toContainText("I can't answer that here");
    await expect(lastAnswer(page)).toContainText("No recorded answer");
  });

  test("puts a question without a recording to the model, where there is one", async ({ page }) => {
    // Two accessibility scans and a reload: over 30 seconds when four tests run at once.
    test.setTimeout(60_000);
    const asked: unknown[] = [];
    let answer: () => void = () => {};
    const held = new Promise<void>((resolve) => (answer = resolve));
    const surface = { id: "live", revision: 0, rootId: "show", nodes: { show: { id: "show", type: "Kpi", props: { label: "March revenue", unit: "USD", value: { path: "/months", pipe: [{ filter: { field: "month", eq: "2026-03" } }, { sum: "revenue" }] } } } } };
    await page.route("**/api/live", (route) => route.fulfill({ json: { live: true } }));
    await page.route("**/api/ask", async (route) => {
      asked.push(route.request().postDataJSON());
      await held;
      await route.fulfill({ json: { text: "Revenue for March.", surface, mended: false, reading: "changed" } });
    });
    await prefs(page, { speed: "instant" });
    await page.goto("/");
    await settled(page);
    await expect(page.locator(".composer-note")).toContainText("Gemini");
    await expect(page.getByRole("button", { name: "Which regions missed their target?" })).toBeVisible();
    await ask(page, "How much revenue did we make in March?");
    await expect(page.locator(".live-tag")).toHaveText("Asking Gemini");
    expect(await axe(page)).toEqual([]);
    answer();
    await settled(page);
    // The figure is worked out here, from data that was never sent.
    expect(asked).toEqual([{ question: "How much revenue did we make in March?" }]);
    await expect(lastAnswer(page).locator(".prg-kpi")).toContainText("$131,200");
    await expect(lastAnswer(page)).toContainText("Planned by Gemini from sample data. Changed after a second reading");
    expect(await axe(page)).toEqual([]);
    // A question with a recorded answer is not sent, and a reload asks nothing again.
    await ask(page, "Did the last deploy regress latency?");
    await settled(page);
    await page.reload();
    await settled(page);
    await expect(answers(page)).toHaveCount(3);
    await expect(answers(page).nth(1).locator(".prg-kpi")).toContainText("$131,200");
    await expect(answers(page).nth(1)).toContainText("Changed after a second reading");
    expect(asked).toHaveLength(1);
  });

  test("says why there is no live answer, and offers the recorded ones", async ({ page }) => {
    await page.route("**/api/live", (route) => route.fulfill({ json: { live: true } }));
    await page.route("**/api/ask", (route) => route.fulfill({ status: 429, json: { error: "site" } }));
    await prefs(page, { speed: "instant" });
    await page.goto("/");
    await settled(page);
    await expect(page.locator(".composer-note")).toContainText("Gemini");
    await ask(page, "Which product is returned most?");
    await settled(page);
    await expect(lastAnswer(page)).toContainText("Today's live answers are used up");
    await expect(lastAnswer(page)).toContainText("Show revenue by region");
    await expect(lastAnswer(page)).not.toContainText("Planned by Gemini");
  });

  test("shows a refused surface in place, and Why explains it", async ({ page }) => {
    await prefs(page, { speed: "instant" });
    await page.goto("/");
    await settled(page);
    await page.getByRole("button", { name: "Summarize revenue growth with a source link" }).click();
    await settled(page);
    const slot = lastAnswer(page).locator(".refused-slot");
    await expect(slot).toContainText("Surface #bad refused");
    await slot.getByRole("button", { name: "Why" }).click();
    const drawer = page.getByRole("complementary", { name: "Inspector" });
    await expect(drawer).toBeVisible();
    await expect(drawer).toContainText(/refused/i);
  });

  test("streams an answer again on Stream again", async ({ page }) => {
    await prefs(page, { speed: 1 });
    await page.goto("/");
    await settled(page);
    await lastAnswer(page).getByRole("button", { name: "Stream this answer again" }).click();
    await expect(page.locator(".answer-meta .live-tag")).toBeVisible();
    await settled(page);
    await expect(lastAnswer(page).locator(".prg-kpi").first()).toContainText("$");
  });

  test("copies an answer's text", async ({ page, context, browserName }) => {
    test.skip(browserName !== "chromium", "clipboard permissions are Chromium-only");
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await prefs(page, { speed: "instant" });
    await page.goto("/");
    await settled(page);
    await lastAnswer(page).getByRole("button", { name: "Copy answer" }).click();
    await expect(lastAnswer(page).getByRole("button", { name: "Copied" })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("Revenue by region");
  });

  test("New chat empties the conversation and offers questions", async ({ page }) => {
    await prefs(page, { speed: "instant" });
    await page.goto("/");
    await settled(page);
    await page.getByRole("button", { name: "New chat" }).click();
    await expect(answers(page)).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "What should the answer show?" })).toBeVisible();
    await page.getByRole("button", { name: /How is the quarter going\?/ }).first().click();
    await settled(page);
    await expect(answers(page)).toHaveCount(1);
  });

  test("offers a way back to the latest message after scrolling up", async ({ page }) => {
    await prefs(page, { speed: "instant" });
    await page.goto("/");
    await settled(page);
    for (const q of ["How is the quarter going?", "Why did our build get slower?"]) {
      await ask(page, q);
      await settled(page);
    }
    const log = page.locator(".chat-log");
    await log.hover();
    await page.mouse.wheel(0, -4000);
    // Wait for the scroll to come to rest before judging what is on screen.
    let last = -1;
    await expect.poll(async () => {
      const top = await log.evaluate((el) => el.scrollTop);
      const still = top === last;
      last = top;
      return still;
    }).toBe(true);
    const back = page.getByRole("button", { name: "Scroll to the latest message" });
    await expect(back).toBeVisible();
    await back.click();
    await expect(back).toBeHidden();
    await expect.poll(() => log.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight)).toBeLessThan(48);
  });
});

test("an agent asks before it acts, and the card says no more than that the answer was sent", async ({ page }) => {
  await page.goto("/#s=agent");
  const answer = page.getByRole("article", { name: /parcel Ana never got/ });
  await expect(answer).toContainText("3 of 4 steps done", { timeout: 20_000 });
  const approve = answer.getByRole("button", { name: "Approve" });
  await expect(page.getByRole("status").filter({ hasText: "Answer complete" })).toBeAttached();
  expect(await axe(page)).toEqual([]);
  const decline = answer.getByRole("button", { name: "Decline" });
  // Measured from each other: the page may scroll to what was pressed.
  const apart = async () => {
    const [a, d] = [await approve.boundingBox(), await decline.boundingBox()];
    return [d!.x - a!.x, d!.y - a!.y];
  };
  const before = await apart();
  await approve.click();
  await expect(answer).toContainText("Your approval was sent");
  expect(await apart()).toEqual(before);
  await expect(decline).toHaveAttribute("aria-disabled", "true");
  await expect(answer).toContainText("Needs an answer");
});
