import { expect, test, type Page } from "@playwright/test";
import { axe } from "./helpers";

/**
 * Every component in every state it can meet: as it should be, crowded, with one row, with long names, with gaps,
 * empty, loading and withheld. Nothing may stick out, no broken figure may be shown, and all of it must be accessible.
 */
const VIEWS = [
  { theme: "light", width: 560, dir: "ltr" },
  { theme: "dark", width: 320, dir: "ltr" },
  { theme: "light", width: 320, dir: "rtl" },
  { theme: "dark", width: 900, dir: "ltr" },
] as const;

const problems = (page: Page) =>
  page.evaluate(() =>
    [...document.querySelectorAll<HTMLElement>("figure[data-specimen]")].flatMap((figure) => {
      const at = figure.dataset["specimen"];
      const box = figure.getBoundingClientRect();
      const broken = /\b(NaN|undefined|null|Infinity)\b|\[object|Invalid Date/.exec(figure.innerText)?.[0];
      const out = [...figure.querySelectorAll<HTMLElement>(".prg-message *")].find((el) => {
        const b = el.getBoundingClientRect();
        if (b.width === 0 || (b.right <= box.right + 1 && b.left >= box.left - 1)) return false;
        // What a scroller or a clipped frame holds is meant to reach past it.
        for (let up = el.parentElement; up && up !== figure; up = up.parentElement) if (getComputedStyle(up).overflowX !== "visible") return false;
        return getComputedStyle(el).position !== "fixed" && !el.closest(".prg-sr, [popover], dialog:not([open])");
      });
      // Words broken into a column of letters: five lines or more in the room of a few characters.
      const thin = [...figure.querySelectorAll<HTMLElement>(".prg-message *")].find((el) => {
        if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim().length > 12) || el.closest(".prg-sr")) return false;
        const size = parseFloat(getComputedStyle(el).fontSize);
        const b = el.getBoundingClientRect();
        return b.width > 2 && b.width < 5 * size && b.height > 6 * size;
      });
      return [...(broken ? [`${at}: shows ${broken}`] : []), ...(out ? [`${at}: ${out.tagName} .${out.getAttribute("class")} sticks out`] : []), ...(thin ? [`${at}: ${thin.tagName} .${thin.getAttribute("class")} is squeezed`] : [])];
    }),
  );

for (const { theme, width, dir } of VIEWS) {
  test(`every state of every component holds at ${width} px, ${theme}, ${dir}`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto(`/gallery.html?theme=${theme}&width=${width}&dir=${dir}`);
    await expect(page.locator("figure[data-specimen]").first()).toBeVisible();
    expect(await page.locator("main > .of-one").count()).toBeGreaterThan(90);
    await page.evaluate(() => document.fonts.ready);
    expect(await problems(page)).toEqual([]);
    expect(errors).toEqual([]);
  });
}

/** A few at a time: one page with all of them takes axe minutes for each part. */
const PARTS = 8;
for (const { theme, width, dir } of VIEWS.slice(0, 2)) {
  for (let part = 0; part < PARTS; part++) {
    test(`every state is accessible at ${width} px, ${theme}, part ${part + 1} of ${PARTS}`, async ({ page }) => {
      test.setTimeout(240_000);
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto(`/gallery.html?state=none`);
      const types = await page.locator("main > .of-one h2").allTextContents();
      await page.goto(`/gallery.html?theme=${theme}&width=${width}&dir=${dir}&type=${types.filter((_, i) => i % PARTS === part).join(",")}`);
      await expect(page.locator("figure[data-specimen]").first()).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      // One card many times over: their names repeat here, and nowhere else.
      expect((await axe(page, "main")).filter((v) => !v.startsWith("landmark-unique"))).toEqual([]);
    });
  }
}
