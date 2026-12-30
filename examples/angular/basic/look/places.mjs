/**
 * Whether every link to a heading in two real answers takes the reader to it, by mouse and by key, in React and in Angular.
 *   node examples/angular/basic/look/places.mjs [folder for pictures]        after `pnpm angular:look` has built the pages
 */
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { extname, join, resolve } from "node:path";

const here = import.meta.dirname;
const { chromium } = createRequire(resolve(here, "../../../../apps/landing/package.json"))("@playwright/test");
const answers = ["08", "24"].map((n) => readFileSync(resolve(here, `../../../../experiments/no-loss/answers-2/opus/${n}.md`), "utf8").replace(/\r\n/g, "\n"));
const server = createServer((q, r) => {
  try {
    const path = new URL(q.url, "http://x").pathname;
    const file = readFileSync(join(here, "dist", path));
    r.writeHead(200, { "content-type": { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" }[extname(path)] ?? "application/octet-stream" }).end(file);
  } catch {
    r.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
const plain = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");
let wrong = 0;
try {
  await Promise.all(["react", "angular"].map(async (kind) => {
    const page = await browser.newPage({ viewport: { width: 800, height: 700 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${server.address().port}/places-${kind}.html`);
    let links = 0;
    for (const [nth, answer] of answers.entries()) {
      const asked = [...answer.matchAll(/\]\((#[^\s)]+)\)/g)].map((m) => m[1]);
      await page.evaluate((text) => window.show(text), answer);
      await page.waitForFunction((n) => document.querySelectorAll('.prg-markdown a[href^="#"]').length === n, asked.length, { timeout: 10_000 });
      for (const [i, href] of asked.entries()) {
        const link = page.locator('.prg-markdown a[href^="#"]').nth(i);
        await link.scrollIntoViewIfNeeded();
        if (i % 2) await link.focus().then(() => page.keyboard.press("Enter"));
        else await link.click();
        const got = await page.evaluate(() => {
          const e = document.activeElement, d = document.documentElement;
          return { words: e.textContent, tag: e.localName, top: e.getBoundingClientRect().top, end: d.scrollHeight - d.scrollTop - d.clientHeight, hash: location.hash };
        });
        // At the end of the page a heading cannot come up to the top.
        const good = /^h[1-6]$/.test(got.tag) && plain(got.words) === plain(href) && got.hash === "" && (Math.abs(got.top - 16) <= 2 || (got.end <= 1 && got.top < 700));
        links++;
        if (!good) wrong++, console.log(`WRONG ${kind} ${href} ${JSON.stringify(got)}`);
      }
      if (process.argv[2]) await page.screenshot({ path: join(process.argv[2], `places-${kind}-${nth}.png`) });
    }
    if (errors.length) wrong++;
    console.log(`  ok  ${kind}: ${links} links tried ${errors.join(" ")}`);
    await page.close();
  }));
} finally {
  await browser.close();
  server.close();
}
if (wrong) process.exitCode = 1;
