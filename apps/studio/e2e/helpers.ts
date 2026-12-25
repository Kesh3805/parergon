import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

/** Seeds saved preferences before the app boots (the Studio reads them from localStorage). */
export async function prefs(page: Page, saved: { speed?: 0.25 | 1 | 4 | "instant"; theme?: "light" | "dark"; tab?: string }) {
  // Seed once per tab, so a reload keeps whatever the test changed.
  await page.addInitScript(({ theme, ...value }) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "1");
    localStorage.setItem("parergon.studio.v3", JSON.stringify(value));
    if (theme) localStorage.setItem("parergon.theme", theme);
  }, saved);
}

export const composer = (page: Page) => page.getByRole("textbox", { name: "Message" });
export const answers = (page: Page) => page.getByRole("article", { name: /^Answer to:/ });
export const lastAnswer = (page: Page) => answers(page).last();

/** Waits until no answer is streaming. */
export async function settled(page: Page) {
  await expect(page.locator(".answer-meta .live-tag")).toHaveCount(0, { timeout: 20_000 });
}

export async function ask(page: Page, text: string) {
  await composer(page).fill(text);
  await composer(page).press("Enter");
}

export async function axe(page: Page, within = ".studio") {
  // Check the settled page, not a frame of an entrance fade.
  await page.evaluate(() =>
    document.getAnimations().forEach((a) => {
      try {
        a.finish();
      } catch {
        // Infinite animations (the streaming dot) cannot finish; they do not affect contrast checks.
      }
    }),
  );
  const { violations } = await new AxeBuilder({ page }).include(within).analyze();
  return violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`);
}
