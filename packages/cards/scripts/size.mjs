// What an app ships for each set of cards, minified and gzipped, the renderer in it included.
// @parergon/core is left out: an app has it already. The limits stop a set from growing unseen.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { build } from "vite";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const APP = join(root, "dist", "an-app.js");
const LIMITS = { index: 12.5, extras: 70, packs: 95, agents: 50, all: 106 };
const measure = async (names) => {
  const code = names.map((n, i) => `export * as c${i} from ${JSON.stringify(join(root, "dist", `${n}.js`))};`).join("\n");
  const result = await build({
    configFile: false,
    logLevel: "silent",
    root,
    plugins: [{ name: "app", resolveId: (id) => (id === APP ? APP : undefined), load: (id) => (id === APP ? code : undefined) }],
    build: { write: false, minify: true, lib: { entry: APP, formats: ["es"], fileName: "out" }, rollupOptions: { external: [/^@parergon\/core/] } },
  });
  const chunks = (Array.isArray(result) ? result[0] : result).output.filter((c) => c.type === "chunk");
  for (const c of chunks) for (const from of [...c.imports, ...c.dynamicImports]) if (/^react/.test(from)) throw new Error(`React is still asked for: ${from}`);
  return chunks.reduce((n, c) => n + gzipSync(c.code, { level: 9 }).length, 0) / 1024;
};
for (const [name, limit] of Object.entries(LIMITS)) {
  const kb = await measure(name === "all" ? ["extras", "packs", "agents"] : name === "index" ? ["index"] : ["index", name]);
  console.log(`${name.padEnd(8)} ${kb.toFixed(1).padStart(6)} KB gzip, limit ${limit} KB: ${kb <= limit ? "PASS" : "FAIL"}`);
  if (kb > limit) process.exitCode = 1;
}
