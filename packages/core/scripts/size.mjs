// Measures @parergon/core as a consumer would ship it: bundled from dist, minified, gzipped.
// Reports the full entry and each subpath separately (tree-shaking shows in the subpath numbers).
import { build } from "vite";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const entries = { "@parergon/core": "index.js", "/protocol": "protocol/index.js", "/bindings": "bindings/index.js", "/validate": "validate/index.js", "/stream": "stream/index.js", "/compose": "compose/index.js", "/adapters": "adapters/index.js", "/runs": "runs/index.js", "/gate": "gate/index.js", "/viz": "viz/index.js", "/grid": "grid/index.js", "/feed": "feed/index.js", "/decide": "decide/index.js" };
/** Everything core exports at once. No app ships that: what one does ship is measured in the React package, and held to 45 KB. This only stops core from growing unseen. */
const WHOLE_BUDGET = 51.5 * 1024; // 50 before ADR-070, 50.5 before ADR-072, 51 before ADR-073
const STRETCH_BUDGET = 15 * 1024;
const rows = [];
for (const [name, file] of Object.entries(entries)) {
  const result = await build({
    configFile: false, logLevel: "silent", root,
    build: { write: false, minify: true, lib: { entry: join(root, "dist", file), formats: ["es"], fileName: "out" }, rollupOptions: { treeshake: true } },
  });
  const output = (Array.isArray(result) ? result[0] : result).output;
  const code = output.filter((c) => c.type === "chunk").map((c) => c.code).join("\n");
  rows.push({ entry: name, minified: code.length, gzip: gzipSync(code, { level: 9 }).length });
}
const kb = (n) => (n / 1024).toFixed(2) + " KB";
console.log("entry".padEnd(18), "minified".padStart(12), "gzip".padStart(12));
for (const r of rows) console.log(r.entry.padEnd(18), kb(r.minified).padStart(12), kb(r.gzip).padStart(12));
const full = rows[0].gzip;
console.log(`\neverything core exports (<= 51.5 KB gzip): ${full <= WHOLE_BUDGET ? "PASS" : "FAIL"}  ·  internal stretch (<= 15 KB): ${full <= STRETCH_BUDGET ? "PASS" : "FAIL"}`);
console.log(`Measured with vite ${(await import("vite")).version}, node ${process.version}. Excludes React. The full entry includes compose (Automatic mode) and the AI SDK adapter.`);
if (full > WHOLE_BUDGET) process.exitCode = 1;
