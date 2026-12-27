/**
 * Makes the files that go to npm, and publishes nothing.
 *
 *   node scripts/release.mjs <folder> [--version 0.1.0-alpha.0]        after `pnpm build`
 *
 * With a version, it stops when any package is at another one. docs/releasing.md says what happens next.
 *
 * What is in the repository is not quite what a stranger should get: the packages are marked private, so that
 * nobody publishes one by mistake, and some entries hold sample data for our own pages.
 */
import { execSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = resolve(import.meta.dirname, "..");
/** In the order they are published: each needs the ones before it. */
export const PACKAGES = ["core", "markdown", "react", "cards", "angular"];
const OURS = /(^|\/)(examples|samples)$/;
const run = (command, cwd) => execSync(command, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
const must = (ok, what) => {
  if (!ok) throw new Error(what);
};

export function release(to) {
  mkdirSync(to, { recursive: true });
  must(!readdirSync(to).some((f) => f.endsWith(".tgz")), `${to} already has packages in it`);
  return PACKAGES.map((name) => {
    const work = mkdtempSync(join(tmpdir(), "parergon-release-"));
    try {
      run(`pnpm pack --pack-destination "${work}"`, join(root, "packages", name));
      run(`tar -xzf ${readdirSync(work).find((f) => f.endsWith(".tgz"))}`, work);
      const dir = join(work, "package");
      const { private: _, scripts, devDependencies, exports, publishConfig, ...rest } = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
      for (const [path, at] of Object.entries(exports)) {
        if (!OURS.test(path)) continue;
        for (const file of [at.default, `${at.default}.map`, at.types, `${at.types}.map`, at.default.replace("/dist/", "/src/").replace(/js$/, "ts")]) rmSync(join(dir, file), { force: true });
      }
      const { directory: _made, ...publish } = publishConfig ?? {};
      const manifest = { ...rest, publishConfig: publish, exports: Object.fromEntries(Object.entries(exports).filter(([path]) => !OURS.test(path))) };
      const text = JSON.stringify(manifest, null, 2);
      must(!Object.keys(scripts ?? {}).some((s) => /^(pre|post)?install$/.test(s)), `${name} would run a script when it is installed`);
      must(!/workspace:|"private"/.test(text), `${name} still points into this repository`);
      must(publishConfig?.access === "public" && publishConfig.tag === "alpha", `${name} would not be published as a public alpha`);
      writeFileSync(join(dir, "package.json"), `${text}\n`);

      const readme = readFileSync(join(dir, "README.md"), "utf8");
      must(readme.includes("Not on npm yet."), `${name}'s README has nowhere to say how to install it`);
      writeFileSync(join(dir, "README.md"), readme.replace("Not on npm yet.", `Install it with \`npm install ${manifest.name}@alpha\`. It is an alpha: names and props may still change.`));
      const [{ filename, size, integrity, files }] = JSON.parse(run(`npm pack --json --pack-destination "${resolve(to)}"`, dir));
      for (const file of ["LICENSE", "NOTICE", "README.md"]) must(files.some((f) => f.path === file), `${name} would go out without its ${file}`);
      return { name: manifest.name, version: manifest.version, file: join(resolve(to), filename.replace("@", "").replace("/", "-")), size, integrity, files: files.map((f) => f.path), manifest };
    } finally {
      rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
    }
  });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [to, flag, version] = process.argv.slice(2);
  must(to, "Say which folder to put them in");
  must(!flag || (flag === "--version" && version), "Say which version, after --version");
  const packages = release(to);
  const other = packages.filter((p) => p.version !== (version ?? packages[0].version));
  must(!other.length, `Not all at ${version ?? packages[0].version}: ${other.map((p) => `${p.name}@${p.version}`).join(", ")}`);
  writeFileSync(join(to, "SHA256SUMS"), packages.map((p) => `${createHash("sha256").update(readFileSync(p.file)).digest("hex")}  ${basename(p.file)}\n`).join(""));
  for (const p of packages) console.log(`${p.name}@${p.version}  ${(p.size / 1000).toFixed(0)} KB, ${p.files.length} files\n  ${p.file}`);
}
