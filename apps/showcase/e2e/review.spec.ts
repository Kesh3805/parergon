import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const list = (page: Page) => page.frameLocator(".list");
const issue = (page: Page, n: number) => page.locator(".repo li", { hasText: `#${n}` });
async function open(page: Page, scene?: string) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/review/");
  if (scene) await page.getByRole("button", { name: scene }).click();
  // Several of these pages at once are slow to start on a small machine.
  await expect(page.locator(".list[data-shown]")).toBeVisible({ timeout: 20_000 });
  // A browser keeps clicks from a frame of another origin that moved a moment ago. A person is never that fast.
  await list(page).locator(".sign").scrollIntoViewIfNeeded();
  await page.waitForTimeout(700);
  return errors;
}

test("nothing changes before signing, and then only what was signed, and undo brings it back", async ({ page }) => {
  const errors = await open(page, "Close what is done");
  await expect(list(page).getByRole("heading", { name: "3 proposed changes" })).toBeVisible();
  await list(page).getByRole("checkbox", { name: /113/ }).uncheck({ force: true });
  await expect(page.locator(".repo header p")).toHaveText("40 issues, none changed");
  await list(page).getByRole("button", { name: "Sign 2 changes" }).click();
  await expect(page.locator(".repo header p")).toHaveText("2 of 40 issues changed");
  await expect(issue(page, 132)).toContainText("Closed as not planned");
  await expect(issue(page, 126)).toContainText("Closed as completed");
  await expect(issue(page, 113)).not.toContainText("Closed");
  await page.getByText("What Claude is told").click();
  await expect(page.locator(".told p")).toContainText("was signed and carried out");
  await list(page).getByRole("button", { name: "Undo" }).click();
  await list(page).getByRole("button", { name: /^Sign 2/ }).click();
  await expect(page.locator(".repo header p")).toHaveText("40 issues, none changed");
  expect(errors).toEqual([]);
});

test("what a teammate changed meanwhile is left alone", async ({ page }) => {
  const errors = await open(page);
  await page.getByRole("button", { name: "Change #114 as a teammate" }).click();
  await expect(issue(page, 114)).toContainText("needs-info");
  await list(page).getByRole("button", { name: "Sign 35 changes" }).click();
  await expect(list(page).getByRole("heading", { name: "34 of 35 changed" })).toBeVisible({ timeout: 20_000 });
  await expect(issue(page, 114).locator(".tag")).toHaveText(["needs-info"]);
  await expect(page.locator(".repo footer p")).toContainText("left that issue alone");
  await page.getByRole("button", { name: "Start again" }).click();
  await expect(page.locator(".repo header p")).toHaveText("40 issues, none changed");
  expect(errors).toEqual([]);
});

test("@responsive it fits a phone, and tells what happens in the repository while you sign", async ({ page }) => {
  await open(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await list(page).getByRole("button", { name: "Sign 35 changes" }).click();
  await expect(page.locator(".glance")).toContainText(/\d+ of 40 issues changed/);
  await page.locator(".glance").click();
  await expect(page.locator(".repo")).toBeInViewport();
});

for (const colorScheme of ["light", "dark"] as const) {
  test(`has no accessibility faults, ${colorScheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await open(page);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
  });
}
