/**
 * Assembles the static site GitHub Pages serves: the showcase at the root, the Studio under
 * studio/. Assets use relative URLs, so the site works under any path. Needs the packages built.
 */
import { execSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
rmSync(`${root}_site`, { recursive: true, force: true });
for (const [app, out] of [["showcase", "_site"], ["studio", "_site/studio"]]) {
  execSync(`pnpm --filter @parergon/${app} exec vite build --base=./ --outDir ../../${out} --emptyOutDir`, { cwd: root, stdio: "inherit" });
  if (!existsSync(`${root}${out}/index.html`)) throw new Error(`${app} did not build to ${out}`);
}
