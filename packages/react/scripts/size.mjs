// Measures what a consumer ships for `import { ParergonProvider, ParergonMessage } from "@parergon/react"`:
// core + react package bundled from dist, minified, gzipped; React itself is a peer and excluded.
// Lazy chunks (Markdown pipeline, KaTeX) are reported separately: PRD §14 (PC-6) excludes them
// from the initial budget because they load on demand.
import { build } from "vite";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const PRD_BUDGET = 45 * 1024;
/** Everything the package exports at once, which adds the streaming store. No app needs all of it, but it may not creep up unseen. */
// Raised from 46 for rows laid out by field where columns do not fit, texts under their names, and statuses (ADR-070).
// And from 47.5 for what a reader changed in an answer, in words for the model (ADR-072).
const WHOLE_BUDGET = 48.5 * 1024;
/** What `@parergon/react/ask` adds to a page that has the rest. The docs give this figure. */
const ASK_BUDGET = 48.5 * 1024; // 48 before ADR-073: it reads results of the Model Context Protocol too
/** What `@parergon/react/tool-answer` adds, with every card for a business. An app can load it when the first tool result comes. */
const TOOL_BUDGET = 95 * 1024;
/** Not a file: what an app would write. */
const APP = join(root, "dist", "an-app.js");
async function bundle(names, more = "") {
  const result = await build({
    configFile: false,
    logLevel: "silent",
    root,
    plugins: [{ name: "app", resolveId: (id) => (id === APP ? APP : undefined), load: (id) => (id === APP ? `export ${names} from ${JSON.stringify(join(root, "dist", "index.js"))};${more}` : undefined) }],
    build: {
      write: false,
      minify: true,
      lib: { entry: APP, formats: ["es"], fileName: "out" },
      rollupOptions: { external: [/^react($|\/)/, /^react-dom($|\/)/], treeshake: true },
    },
  });
  return (Array.isArray(result) ? result[0] : result).output.filter((c) => c.type === "chunk");
}
const gz = (code) => gzipSync(code, { level: 9 }).length;
const kb = (n) => (n / 1024).toFixed(2) + " KB";
/** Initial = the entry plus everything it imports statically (shared chunks included). */
function split(output) {
  const byName = new Map(output.map((c) => [c.fileName, c]));
  const names = new Set();
  const visit = (name) => {
    if (names.has(name) || !byName.has(name)) return;
    names.add(name);
    for (const dep of byName.get(name).imports) visit(dep);
  };
  for (const c of output) if (c.isEntry) visit(c.fileName);
  return { initial: output.filter((c) => names.has(c.fileName)), lazy: output.filter((c) => !names.has(c.fileName)), names };
}
const { initial, lazy, names: initialNames } = split(await bundle("{ ParergonProvider, ParergonMessage }"));
const initialGzip = initial.reduce((n, c) => n + gz(c.code), 0);
const wholeGzip = split(await bundle("*")).initial.reduce((n, c) => n + gz(c.code), 0);
const askGzip = split(await bundle("{ ParergonProvider, ParergonMessage }", `export { AskPart } from ${JSON.stringify(join(root, "dist", "ask", "index.js"))};`)).initial.reduce((n, c) => n + gz(c.code), 0) - initialGzip;
const toolGzip = split(await bundle("{ ParergonProvider, ParergonMessage }", `export { ToolAnswer } from ${JSON.stringify(join(root, "dist", "tool-answer", "index.js"))};`)).initial.reduce((n, c) => n + gz(c.code), 0) - initialGzip;
const lazyGzip = lazy.reduce((n, c) => n + gz(c.code), 0);
console.log("chunk".padEnd(34), "minified".padStart(12), "gzip".padStart(12));
for (const c of [...initial, ...lazy]) console.log(`${initialNames.has(c.fileName) ? "initial" : "lazy   "} ${c.fileName}`.padEnd(34), kb(c.code.length).padStart(12), kb(gz(c.code)).padStart(12));
console.log(`\ninitial (core + react, excl. React peer): ${kb(initialGzip)} gzip · lazy total: ${kb(lazyGzip)} gzip`);
console.log(`Budget (initial <= 45 KB gzip): ${initialGzip <= PRD_BUDGET ? "PASS" : "FAIL"}`);
console.log(`everything the package exports (<= 48.5 KB gzip): ${kb(wholeGzip)} ${wholeGzip <= WHOLE_BUDGET ? "PASS" : "FAIL"}`);
console.log(`what ask adds to a page (<= 48.5 KB gzip): ${kb(askGzip)} ${askGzip <= ASK_BUDGET ? "PASS" : "FAIL"}`);
console.log(`what a tool answer adds to a page (<= 95 KB gzip): ${kb(toolGzip)} ${toolGzip <= TOOL_BUDGET ? "PASS" : "FAIL"}`);
console.log(`Measured with vite ${(await import("vite")).version}, node ${process.version}. CSS (dist/styles.css) is separate.`);
if (toolGzip > TOOL_BUDGET || askGzip > ASK_BUDGET || initialGzip > PRD_BUDGET || wholeGzip > WHOLE_BUDGET) process.exitCode = 1;
