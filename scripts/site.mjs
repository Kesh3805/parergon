/**
 * Assembles the static site the Worker in apps/worker serves: the landing page at the root, and the showcase,
 * the Studio and the docs under showcase/, studio/ and docs/. Assets use relative URLs, so the site works under any path. Needs the packages built.
 */
import { execSync } from "node:child_process";
import { cpSync, existsSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
rmSync(`${root}_site`, { recursive: true, force: true });
for (const [app, out] of [["landing", "_site"], ["docs", "_site/docs"]]) {
  execSync(`pnpm --filter @parergon/${app} run build`, { cwd: root, stdio: "inherit" });
  cpSync(`${root}apps/${app}/dist`, `${root}${out}`, { recursive: true });
}
for (const [app, out] of [["showcase", "_site/showcase"], ["studio", "_site/studio"]]) {
  execSync(`pnpm --filter @parergon/${app} exec vite build --base=./ --outDir ../../${out} --assetsDir files --emptyOutDir`, { cwd: root, stdio: "inherit" });
  if (!existsSync(`${root}${out}/index.html`)) throw new Error(`${app} did not build to ${out}`);
}
// One 404 page for the whole site, from its root.
renameSync(`${root}_site/docs/404.html`, `${root}_site/404.html`);
// Files under files/ have their content in their name, so a browser may keep them for good. One that is missing is
// answered by the Worker, which says to keep nothing: it may be there a moment later, when a deploy has reached every server.
const always = "  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: SAMEORIGIN\n";
const kept = ["", "/docs", "/showcase", "/studio"].map((at) => `${at}/files/*\n  Cache-Control: public, max-age=31536000, immutable\n`);
writeFileSync(`${root}_site/_headers`, [`/*\n${always}`, ...kept].join("\n"));

// Every file that a page asks for is there. A page in a folder that asks from the wrong place looks right in the build and has no styles on the site.
const pages = readdirSync(`${root}_site`, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".html"));
for (const page of pages) {
  // A page is asked for at any address that has nothing on it, so the 404 page has to name its files from the root.
  const at = new URL(page.replaceAll("\\", "/"), "http://site/");
  for (const [, ref] of readFileSync(`${root}_site/${page}`, "utf8").matchAll(/(?:href|src)="([^"#:]+\.(?:js|css|svg|png|woff2|json))"/g)) {
    if (!existsSync(`${root}_site${decodeURIComponent(new URL(ref, at).pathname)}`)) throw new Error(`${page} asks for ${ref}, which is not there`);
  }
}
console.log(`${pages.length} pages, and every file they ask for is there.`);
