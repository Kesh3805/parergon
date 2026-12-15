import { execSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { cpus, release, totalmem, type as osType } from "node:os";

const git = (args: string) => execSync(`git ${args}`, { encoding: "utf8" }).trim();

/** Clears old numbers and records what is about to be measured, and on what. */
export default function manifest() {
  rmSync("results", { recursive: true, force: true });
  mkdirSync("results", { recursive: true });
  const value = {
    commit: git("rev-parse HEAD"),
    uncommittedChanges: git("status --porcelain") !== "",
    measuredAt: new Date().toISOString(),
    cpu: `${cpus()[0]?.model.trim()} (${cpus().length} threads)`,
    memoryGB: Math.round(totalmem() / 2 ** 30),
    os: `${osType()} ${release()}`,
    node: process.version,
  };
  writeFileSync("results/manifest.json", JSON.stringify(value, null, 2) + "\n");
}
