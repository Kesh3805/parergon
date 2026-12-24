/**
 * Every name an app can import, from the entries that go to npm. A change here is a change to what people rely on:
 * look at it, say it in the changelog, and only then run `vitest run -u test/api.test.ts`.
 */
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

type Manifest = { name: string; exports: Record<string, string | { default: string; types: string }> };
const packages = ["../../core/package.json", "../../markdown/package.json", "../package.json"].map((at) => [at, JSON.parse(readFileSync(new URL(at, import.meta.url), "utf8")) as Manifest] as const);
const entries = packages.flatMap(([at, p]) =>
  Object.entries(p.exports).flatMap(([path, to]) => (typeof to === "string" || !to.default.endsWith(".js") || /(examples|samples)$/.test(path) ? [] : [[`${p.name}${path.slice(1)}`, new URL(at.replace("package.json", to.default), import.meta.url)] as const])),
);

it.each(entries)("%s", async (_, file) => {
  expect(readFileSync(file, "utf8")).not.toBe("");
  expect(Object.keys((await import(/* @vite-ignore */ file.href)) as object).sort().join(" ")).toMatchSnapshot();
}, 30_000); // It loads whole entries from disk, which is slow on a busy computer.
