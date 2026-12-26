/**
 * Puts the packages as they were before ADR-057 in `.before/`, from this repository's own history, so that "before"
 * on the page is that code at work and not a picture of it. Does nothing when they are there already.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, symlinkSync } from "node:fs";
import { join, resolve } from "node:path";

const REF = "bd635da";
const COMMIT = "bd635dad3d92cc2c408d31b3d07ce158c72667fb";
const root = resolve(import.meta.dirname, "../../..");
const out = resolve(import.meta.dirname, "../.before", REF);
if (!existsSync(join(out, "packages/react/node_modules"))) {
  try {
    execFileSync("git", ["cat-file", "-e", `${COMMIT}^{commit}`], { cwd: root, stdio: "ignore" });
  } catch {
    // A checkout without history, as in CI.
    execFileSync("git", ["fetch", "--depth=1", "origin", COMMIT], { cwd: root, stdio: "inherit" });
  }
  mkdirSync(out, { recursive: true });
  const tar = execFileSync("git", ["archive", "--format=tar", COMMIT, "packages/core/src", "packages/markdown/src", "packages/react/src"], { cwd: root, maxBuffer: 1 << 28 });
  execFileSync("tar", ["-xf", "-"], { cwd: out, input: tar });
  // Their dependencies are the ones installed now; the packages themselves are found by the aliases in vite.config.ts.
  for (const name of ["markdown", "react"]) symlinkSync(join(root, "packages", name, "node_modules"), join(out, "packages", name, "node_modules"), "junction");
}
