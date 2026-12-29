// Packs what an app of yours needs into files, and prints the line that installs them. For trying a change before it is released.
//   pnpm packs react     pnpm packs angular
import { execSync } from "node:child_process";
import { mkdirSync, readdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";

const NEEDS = { react: ["core", "markdown", "react"], angular: ["core", "markdown", "cards", "angular"] };
const kind = process.argv[2] ?? "react";
if (!NEEDS[kind]) {
  console.error(`Say which: ${Object.keys(NEEDS).join(" or ")}.`);
  process.exit(1);
}
const root = resolve(import.meta.dirname, "..");
const to = resolve(root, "..", "parergon-packs");
const run = (command) => execSync(command, { cwd: root, stdio: ["ignore", "ignore", "inherit"] });

console.log(`Building ${NEEDS[kind].join(", ")}`);
run(`pnpm --filter "@parergon/${kind}..." run build`);
mkdirSync(to, { recursive: true });
// Only what this wrote before: npm keeps a file of the same name in its cache.
for (const f of readdirSync(to)) if (/^parergon-(core|markdown|cards|react|angular)-.*\.tgz$/.test(f)) rmSync(join(to, f));
for (const name of NEEDS[kind]) run(`pnpm --filter @parergon/${name} pack --pack-destination "${to}"`);
const files = readdirSync(to).filter((f) => f.endsWith(".tgz")).map((f) => `"${join(to, f).replaceAll("\\", "/")}"`);
console.log(`\nIn your app:\n\nnpm install ${files.join(" ")}\n`);
