/**
 * Asks npm what it knows against the packages as an app gets them, with everything they bring along.
 *
 *   node scripts/consumer-audit.mjs        after `pnpm build`
 *
 * `pnpm audit` cannot say this: overrides in this repository do not reach the apps that install the packages.
 * Fails on an advisory of any severity, on a script that runs at install, on a version its makers have withdrawn,
 * and when npm gives no answer.
 */
import { exec } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { release } from "./release.mjs";

const root = resolve(import.meta.dirname, "..");
const work = mkdtempSync(join(tmpdir(), "parergon-audit-"));
const npm = (args, cwd) => new Promise((done) => exec(`npm ${args}`, { cwd, encoding: "utf8", maxBuffer: 1 << 26 }, (error, stdout, stderr) => done({ ok: !error, stdout, stderr })));

try {
  const packages = release(join(work, "npm"));
  const files = Object.fromEntries(packages.map((p) => [p.name, `file:${p.file.replaceAll("\\", "/")}`]));
  // Compiled into the files of cards, where an audit of an app cannot see them.
  const { devDependencies } = JSON.parse(readFileSync(join(root, "packages/cards/package.json"), "utf8"));
  const bundled = Object.fromEntries(["preact", "preact-render-to-string"].map((name) => [name, devDependencies[name]]));
  const apps = {
    react: { dependencies: { "@parergon/react": files["@parergon/react"], react: "19.3.1", "react-dom": "19.3.1" } },
    angular: { dependencies: { "@parergon/angular": files["@parergon/angular"], ...packages.find((p) => p.name === "@parergon/angular").manifest.peerDependencies } },
    "inside cards": { dependencies: bundled },
  };
  let failed = false;
  await Promise.all(Object.entries(apps).map(async ([name, app]) => {
    const dir = join(work, name.replaceAll(" ", "-"));
    mkdirSync(dir);
    // The packages ask for each other by version, and this version may not be on npm: every one of them is the file made here.
    writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "a-stranger", private: true, ...app, overrides: Object.fromEntries(Object.entries(files).filter(([n]) => !(n in app.dependencies))) }));
    const installed = await npm("install --ignore-scripts --no-audit --no-fund --loglevel=error", dir);
    if (!installed.ok) throw new Error(`${name} does not install\n${installed.stderr}`);
    const { metadata, vulnerabilities, message } = JSON.parse((await npm("audit --json", dir)).stdout || "{}");
    if (!metadata) throw new Error(`npm gave no answer about ${name}. ${message ?? ""}`);
    const lock = JSON.parse(readFileSync(join(dir, "package-lock.json"), "utf8"));
    const scripts = Object.entries(lock.packages).filter(([, p]) => p.hasInstallScript).map(([path]) => path);
    const withdrawn = Object.entries(lock.packages).filter(([, p]) => p.deprecated).map(([path, p]) => `${path}@${p.version} is deprecated: ${p.deprecated}`);
    const found = Object.values(vulnerabilities).map((v) => `${v.severity}: ${v.name} ${v.range}`);
    console.log(`${found.length || scripts.length || withdrawn.length ? "FAIL" : "  ok"}  ${name}: ${metadata.dependencies.total} packages, ${found.length} with an advisory, ${scripts.length} that run a script at install, ${withdrawn.length} deprecated`);
    for (const line of [...found, ...scripts, ...withdrawn]) console.log(`      ${line}`);
    failed ||= found.length > 0 || scripts.length > 0 || withdrawn.length > 0;
  }));
  if (failed) process.exitCode = 1;
} finally {
  rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
}
