/** The page of Review in one file: what the server hands to a chat app. */
import { fileURLToPath } from "node:url";
import { build } from "vite";

export const one = { rolldownOptions: { output: { codeSplitting: false } }, write: false, target: "es2022", cssTarget: ["chrome123", "firefox120", "safari17.5"] };
export async function reviewPage() {
  const { output } = await build({ root: fileURLToPath(new URL("view", import.meta.url)), logLevel: "error", build: { ...one, assetsInlineLimit: 1e8, cssCodeSplit: false, modulePreload: false } });
  const js = output.filter((o) => o.type === "chunk").map((o) => o.code).join("\n").replaceAll("</script", "<\\/script");
  const css = output.filter((o) => o.fileName.endsWith(".css")).map((o) => o.source).join("\n");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark"><title>Review</title><style>${css}</style></head><body><div id="root"></div><script type="module">${js}</script></body></html>`;
}
