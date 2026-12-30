/**
 * Whether `KeepPlace` holds a reader still in a real page, in React and in Angular, and that the page moves without it.
 *   node examples/angular/basic/look/keep.mjs        after `pnpm angular:look` has built the pages
 */
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { extname, join, resolve } from "node:path";

const here = import.meta.dirname;
const { chromium } = createRequire(resolve(here, "../../../../apps/landing/package.json"))("@playwright/test");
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

/** Each is run in a new page of 30 blocks, 160px each, 700px of them on the screen. How far block `watch` moved is what counts. */
const start = Array.from({ length: 30 }, (_, id) => ({ id, height: 160 }));
const sized = (at, height) => start.map((b) => (b.id === at ? { ...b, height } : b));
const more = [...start, { id: 30, height: 160 }];
const cases = [
  { name: "a block above grows", scroll: 1600, watch: 12, to: [sized(2, 460), 0] },
  { name: "a block above shrinks", scroll: 1600, watch: 12, to: [sized(2, 20), 0] },
  { name: "a block above goes", scroll: 1600, watch: 12, to: [start.slice(1), 0] },
  { name: "a new block comes above", scroll: 1600, watch: 12, to: [[{ id: 99, height: 300 }, ...start], 0] },
  { name: "the page gets too short to stay", scroll: 1600, watch: 12, to: [start.slice(0, 13), 0] },
  { name: "scrolled a moment before", scroll: 1600, again: 2100, watch: 15, to: [sized(2, 460), 0] },
  { name: "new text below, and not at the end", scroll: 1600, watch: 12, to: [more, 1], still: true },
  { name: "new text at the end", scroll: 1e6, to: [more, 1], atEnd: true },
  { name: "the field in use, when rows change places", scroll: 1600, focus: 12, to: [[...start].reverse(), 0], still: true },
  { name: "a block changes by itself", scroll: 1600, watch: 12, inside: 300, only: "angular" },
];
const run = async (page, c) => {
  await page.evaluate((y) => window.scrollTo(0, y), c.scroll);
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  if (c.focus !== undefined) await page.locator(`#b${c.focus} input`).focus({ preventScroll: true });
  return page.evaluate((c) => {
    const top = () => (c.watch === undefined ? 0 : document.querySelector(`#b${c.watch}`).getBoundingClientRect().top);
    if (c.again) window.scrollTo(0, c.again);
    const was = top();
    if (c.inside) window.inside(c.inside);
    else window.change(...c.to);
    const e = document.documentElement;
    return { moved: Math.round(top() - was), left: Math.round(e.scrollHeight - e.scrollTop - e.clientHeight), focus: document.activeElement?.closest("section")?.id };
  }, c);
};
const browser = await chromium.launch(process.env.PW_CHANNEL ? { channel: process.env.PW_CHANNEL } : {});
let wrong = 0;
try {
  const jobs = ["react", "angular"].flatMap((kind) => ["", "?off"].flatMap((query) => cases.filter((c) => !c.only || c.only === kind).map((c) => ({ kind, query, c }))));
  const results = await Promise.all(["react", "angular"].map(async (kind) => {
    const out = [];
    for (const { query, c } of jobs.filter((j) => j.kind === kind)) {
      const page = await browser.newPage({ viewport: { width: 800, height: 700 } });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(`http://127.0.0.1:${server.address().port}/keep-${kind}.html${query}`);
      await page.waitForSelector("#b29");
      const got = await run(page, c);
      const good = errors.length === 0 && Math.abs(got.moved) <= 1 && (!c.atEnd || got.left <= 1) && (c.focus === undefined || got.focus === `b${c.focus}`);
      out.push({ kind, query, name: c.name, still: c.still, got, good, errors });
      await page.close();
    }
    // A reader opens something above: that is theirs, and the next change does not take it back.
    const page = await browser.newPage({ viewport: { width: 800, height: 700 } });
    await page.goto(`http://127.0.0.1:${server.address().port}/keep-${kind}.html`);
    await page.waitForSelector("#b29");
    await page.evaluate(() => window.scrollTo(0, 1600));
    await page.waitForTimeout(100);
    const moved = await page.evaluate(async (blocks) => {
      const wait = () => new Promise((r) => setTimeout(r, 100));
      const own = document.createElement("div");
      own.style.height = "200px";
      document.querySelector("#b11").closest("keep-block, section").after(own);
      await wait();
      const was = document.querySelector("#b14").getBoundingClientRect().top;
      window.change(blocks, 1);
      return Math.round(document.querySelector("#b14").getBoundingClientRect().top - was);
    }, more);
    out.push({ kind, query: "", name: "after a change of the reader's own", got: { moved }, good: Math.abs(moved) <= 1, errors: [] });
    await page.close();
    return out;
  }));
  for (const r of results.flat()) {
    // Without it the page has to move, or the case shows nothing.
    const fine = r.query ? !r.good || r.still : r.good;
    if (!fine) wrong++;
    if (!r.query || !fine) console.log(`${fine ? "  ok " : "WRONG"} ${r.kind}${r.query ? " without it" : ""}: ${r.name} ${JSON.stringify(r.got)} ${r.errors.join(" ")}`);
  }
} finally {
  await browser.close();
  server.close();
}
if (wrong) process.exitCode = 1;
