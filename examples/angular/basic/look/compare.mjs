/**
 * Draws every component and card with React and with Angular in a browser, and compares the size, the place and the
 * look of every element.   node examples/angular/basic/look/compare.mjs [folder for pictures of what differs]
 */
import { createServer } from "node:http";
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { extname, join, resolve } from "node:path";

const here = import.meta.dirname;
const { chromium } = createRequire(resolve(here, "../../../../apps/landing/package.json"))("@playwright/test");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2" };
const server = createServer((q, r) => {
  try {
    const path = new URL(q.url, "http://x").pathname;
    const file = readFileSync(join(here, "dist", path));
    r.writeHead(200, { "content-type": TYPES[extname(path)] ?? "application/octet-stream" }).end(file);
  } catch {
    r.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const at = `http://127.0.0.1:${server.address().port}`;
const read = () =>
  Object.fromEntries(
    [...document.querySelectorAll("section[data-name]")].map((section) => {
      const from = section.getBoundingClientRect();
      const out = [];
      for (const el of section.querySelectorAll("*")) {
        if (el.getClientRects().length === 0) continue;
        const css = getComputedStyle(el);
        // What each renderer wraps things in for itself, and what is not drawn.
        if (css.display === "contents" || css.display === "none" || el.closest("svg, canvas") !== null) {
          if (el.localName !== "svg") continue;
        }
        const b = el.getBoundingClientRect();
        const name = el.localName.startsWith("prg-") || el.localName.startsWith("parergon-") ? "div" : el.localName;
        out.push({ el: `${name}.${[...el.classList].filter((c) => !c.startsWith("ng-")).join(".")}`, box: [b.x - from.x, b.y - from.y, b.width, b.height].map((v) => Math.round(v * 100) / 100), look: [css.color, css.backgroundColor, css.fontSize, css.fontWeight, css.padding, css.borderRadius, css.boxShadow, css.gap, css.gridTemplateColumns, css.textAlign].join(" | ") });
      }
      return [section.dataset.name, out];
    }),
  );
/** Within a tenth of a pixel. Rounded to halves, two places 0.02px apart could land on different sides of one. */
let furthest = 0;
const same = (a, b) => {
  if (!b || a.el !== b.el || a.look !== b.look) return false;
  const off = Math.max(...a.box.map((v, i) => Math.abs(v - b.box[i])));
  if (off <= 0.1) furthest = Math.max(furthest, off);
  return off <= 0.1;
};
const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
let different = 0;
let compared = 0;
try {
  await Promise.all(
    [[390, "light"], [980, "light"], [980, "dark"]].map(async ([width, theme]) => {
      const pages = {};
      const seen = {};
      for (const kind of ["react", "angular"]) {
        const page = (pages[kind] = await browser.newPage({ viewport: { width, height: 900 } }));
        await page.goto(`${at}/${kind}.html?theme=${theme}`);
        await page.waitForFunction(() => document.querySelectorAll("section[data-name]").length > 100 && !document.querySelector("[data-prg-shape], .prg-plain"), undefined, { timeout: 45_000 });
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(800);
        seen[kind] = await page.evaluate(read);
      }
      for (const [name, want] of Object.entries(seen.react)) {
        compared++;
        const got = seen.angular[name] ?? [];
        const i = want.findIndex((w, k) => !same(w, got[k]));
        if (i < 0 && got.length === want.length) continue;
        different++;
        console.log(`${width} ${theme}  ${name}\n    React    ${JSON.stringify(want[i] ?? want.length)}\n    Angular  ${JSON.stringify(got[i] ?? got.length)}`);
        if (process.argv[2] && different <= 30) {
          mkdirSync(process.argv[2], { recursive: true });
          for (const kind of ["react", "angular"]) await pages[kind].locator(`section[data-name="${name}"]`).screenshot({ path: join(process.argv[2], `${name}-${width}-${theme}-${kind}.png`) });
        }
      }
    }),
  );
  console.log(`${compared} drawings compared, ${different} different. Those that match are at most ${furthest.toFixed(2)}px apart.`);
} finally {
  await browser.close();
  server.close();
}
if (different || compared < 300) process.exitCode = 1;
