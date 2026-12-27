/**
 * Makes five all but empty packages, for the first time only: npm lets a workflow be trusted for a name that exists,
 * and staging anything under a new name makes it exist. These are rejected afterwards. docs/releasing.md has the steps.
 *
 *   node scripts/names.mjs <folder>
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { PACKAGES } from "./release.mjs";

const to = process.argv[2];
if (!to) throw new Error("Say which folder to put them in");
for (const name of PACKAGES) {
  const dir = resolve(to, name);
  mkdirSync(dir, { recursive: true });
  const { license, homepage, repository } = JSON.parse(readFileSync(resolve(import.meta.dirname, "../packages", name, "package.json"), "utf8"));
  writeFileSync(join(dir, "package.json"), `${JSON.stringify({ name: `@parergon/${name}`, version: "0.0.0-name.0", description: "Not a release.", license, homepage, repository }, null, 2)}\n`);
  writeFileSync(join(dir, "README.md"), "Not a release.\n");
  console.log(dir);
}
