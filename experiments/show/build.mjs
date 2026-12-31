/** One page with everything in it. The frame it runs in may not load anything from outside. */
import { mkdirSync, writeFileSync } from "node:fs";
import { build } from "vite";
const here = new URL(".", import.meta.url);
const { output } = await build({ root: "view", logLevel: "error", build: { rolldownOptions: { output: { codeSplitting: false } }, write: false, assetsInlineLimit: 1e8, cssCodeSplit: false, modulePreload: false, target: "es2022" } });
const js = output.filter((o) => o.type === "chunk").map((o) => o.code).join("\n").replaceAll("</script", "<\\/script");
const css = output.filter((o) => o.fileName.endsWith(".css")).map((o) => o.source).join("\n");
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark"><title>Show</title><style>${css}</style></head><body><div id="root"></div><script type="module">${js}</script></body></html>`;
mkdirSync(new URL("dist/", here), { recursive: true });
writeFileSync(new URL("dist/show.html", here), html);
console.log(`dist/show.html ${(html.length / 1024).toFixed(0)} KB, ${output.filter((o) => o.type === "chunk").length} script(s)`);
