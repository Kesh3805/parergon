/**
 * Photographs every component in every state, in the last version and in this one, and says what looks different.
 *
 *   node scripts/pictures.mjs [ref]     ref is what to compare with; the commit before this one if not given
 *
 * Both are built and drawn on the same machine, so fonts and the system cannot differ, and no pictures are kept in the
 * repository. A change that was meant is named in the message of its commit, on a line of its own:
 *
 *   Pictures: Histogram, Pareto         or   Pictures: all
 *
 * Anything else that changed fails, with the picture before, after, and where they differ in .pictures/.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { extname, join, normalize, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const studio = join(root, "apps/studio");
const { chromium } = createRequire(join(studio, "package.json"))("@playwright/test");
const ref = process.argv[2] ?? "HEAD~1";
const out = join(root, ".pictures");
const VIEWS = [
  { theme: "light", width: 560 },
  { theme: "dark", width: 320 },
];
/** Fewer than this many different pixels is a soft edge that fell otherwise, and not a change. */
const FEW = 12;

const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" }).trim();
// pnpm is a script on Windows, which only a shell starts. Nothing here comes from outside this file.
const pnpm = (cwd, args) => execFileSync(`pnpm ${args}`, { cwd, shell: true, stdio: ["ignore", "ignore", "inherit"] });
const build = (cwd) => pnpm(cwd, "--filter @parergon/react... --filter @parergon/trials --filter @parergon/studio run build");

const base = git("rev-parse", "--verify", `${ref}^{commit}`);
if (!git("ls-tree", "--name-only", base, "apps/studio/").includes("gallery.html")) {
  console.log(`${base.slice(0, 7)} has no gallery, so there is nothing to compare with.`);
  process.exit(0);
}
// A squashed merge has to keep the line, as its own message is then the only one.
const messages = git("log", "--format=%B", `${base}..HEAD`);
const meant = new Set([...messages.matchAll(/^Pictures:(.*)$/gm)].flatMap((m) => m[1].split(",").map((t) => t.trim())));

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const serve = (dir) =>
  new Promise((done) => {
    const server = createServer((req, res) => {
      const file = join(dir, normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)));
      if (!file.startsWith(dir) || !existsSync(file) || extname(file) === "") return res.writeHead(404).end();
      res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" }).end(readFileSync(file));
    }).listen(0, "127.0.0.1", () => done({ url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() }));
  });

/** How many pixels differ, and a picture of where. Worked out in the page, which can already read a PNG. */
const compare = (page, a, b) =>
  page.evaluate(
    async ([a, b]) => {
      const read = async (s) => createImageBitmap(await (await fetch(`data:image/png;base64,${s}`)).blob());
      const [x, y] = [await read(a), await read(b)];
      const [w, h] = [Math.max(x.width, y.width), Math.max(x.height, y.height)];
      const data = (img) => {
        const c = new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true });
        c.drawImage(img, 0, 0);
        return c.getImageData(0, 0, w, h);
      };
      const [p, q] = [data(x), data(y)];
      let count = 0;
      for (let i = 0; i < p.data.length; i += 4) {
        const far = [0, 1, 2, 3].some((k) => Math.abs(p.data[i + k] - q.data[i + k]) > 16);
        if (far) count++;
        q.data.set(far ? [214, 40, 40, 255] : [0, 1, 2].map((k) => 178 + 0.3 * q.data[i + k]).concat(255), i);
      }
      const canvas = new OffscreenCanvas(w, h);
      canvas.getContext("2d").putImageData(q, 0, 0);
      const bytes = new Uint8Array(await (await canvas.convertToBlob()).arrayBuffer());
      let text = "";
      for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
      return { count, picture: btoa(text) };
    },
    [a.toString("base64"), b.toString("base64")],
  );

const before = mkdtempSync(join(tmpdir(), "parergon-pictures-"));
let browser;
const servers = [];
const changed = new Map();
try {
  git("worktree", "add", "--detach", "--force", before, base);
  pnpm(before, "install --frozen-lockfile --prefer-offline");
  build(before);
  build(root);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out);
  for (const dir of [before, root]) servers.push(await serve(join(dir, "apps/studio/dist")));
  // Not on the graphics card: there the same page has its letters and edges drawn a little differently from time to time.
  browser = await chromium.launch({ args: ["--disable-gpu"], ...(process.env.PW_CHANNEL && { channel: process.env.PW_CHANNEL }) });
  for (const { theme, width } of VIEWS) {
    const pages = [];
    for (const { url } of servers) {
      const page = await browser.newPage({ viewport: { width: 1840, height: 900 }, reducedMotion: "reduce", colorScheme: theme, timezoneId: "UTC", locale: "en-US" });
      await page.clock.setFixedTime(new Date("2026-06-15T12:00:00Z"));
      await page.goto(`${url}/gallery.html?theme=${theme}&width=${width}`);
      await page.locator("figure[data-specimen]").first().waitFor();
      await page.evaluate(() => document.fonts.ready);
      // Formulas and prose are loaded when first needed.
      await page.waitForLoadState("networkidle");
      pages.push(page);
    }
    const types = await Promise.all(pages.map((p) => p.locator(".of-one").evaluateAll((all) => all.map((e) => e.dataset.of))));
    for (const type of types[0].filter((t) => !types[1].includes(t))) changed.set(type, "gone");
    for (const type of types[1].filter((t) => types[0].includes(t))) {
      // Alone at the top: one that starts a fraction of a pixel lower has its letters drawn differently.
      await Promise.all(pages.map((p) => p.locator(".of-one").evaluateAll((all, type) => all.forEach((e) => (e.style.display = e.dataset.of === type ? "" : "none")), type)));
      const [a, b] = await Promise.all(pages.map((p) => p.locator(`.of-one[data-of="${type}"]`).screenshot({ animations: "disabled" })));
      if (a.equals(b)) continue;
      const { count, picture } = await compare(pages[1], a, b);
      if (count < FEW) continue;
      changed.set(type, (changed.get(type) ?? 0) + count);
      writeFileSync(join(out, `${type}-${theme}-1-before.png`), a);
      writeFileSync(join(out, `${type}-${theme}-2-after.png`), b);
      writeFileSync(join(out, `${type}-${theme}-3-where.png`), Buffer.from(picture, "base64"));
    }
    for (const page of pages) await page.close();
  }
} finally {
  await browser?.close();
  for (const s of servers) s.close();
  try {
    // Git on Windows stops at the links in node_modules, so the files go first.
    rmSync(before, { recursive: true, force: true, maxRetries: 5 });
    git("worktree", "prune");
  } catch (error) {
    console.warn(`${before} could not be removed: ${error.message}`);
  }
}

const asked = (type) => meant.has("all") || meant.has(type);
for (const [type, count] of changed) console.log(`${asked(type) ? "meant    " : "NOT MEANT"}  ${type}  ${count === "gone" ? "is no longer in the gallery" : `${count} pixels`}`);
const missed = [...changed.keys()].filter((t) => !asked(t));
console.log(changed.size === 0 ? `Nothing looks different from ${base.slice(0, 7)}.` : `${changed.size} look different from ${base.slice(0, 7)}; ${missed.length} not named in a commit. See .pictures/.`);
process.exit(missed.length > 0 ? 1 : 0);
