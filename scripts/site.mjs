/**
 * Assembles the static site GitHub Pages serves: the landing page at the root, and the showcase,
 * the Studio and the docs under showcase/, studio/ and docs/. Assets use relative URLs, so the site works under any path. Needs the packages built.
 */
import { execSync } from "node:child_process";
import { cpSync, existsSync, renameSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
rmSync(`${root}_site`, { recursive: true, force: true });
for (const [app, out] of [["landing", "_site"], ["docs", "_site/docs"]]) {
  execSync(`pnpm --filter @parergon/${app} run build`, { cwd: root, stdio: "inherit" });
  cpSync(`${root}apps/${app}/dist`, `${root}${out}`, { recursive: true });
}
for (const [app, out] of [["showcase", "_site/showcase"], ["studio", "_site/studio"]]) {
  execSync(`pnpm --filter @parergon/${app} exec vite build --base=./ --outDir ../../${out} --emptyOutDir`, { cwd: root, stdio: "inherit" });
  if (!existsSync(`${root}${out}/index.html`)) throw new Error(`${app} did not build to ${out}`);
}
// Pages shows one 404 page for the whole site, from its root.
renameSync(`${root}_site/docs/404.html`, `${root}_site/404.html`);
