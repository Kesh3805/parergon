/** The page in one file, the server in one file, and both with a manifest in `dist/pack`, which is what an extension of Claude Desktop is. */
import { mkdirSync, writeFileSync } from "node:fs";
import { build } from "vite";
const at = (p) => new URL(p, import.meta.url);
const one = { rolldownOptions: { output: { codeSplitting: false } }, write: false, target: "es2022", cssTarget: ["chrome123", "firefox120", "safari17.5"] };
const { output } = await build({ root: "view", logLevel: "error", build: { ...one, assetsInlineLimit: 1e8, cssCodeSplit: false, modulePreload: false } });
const js = output.filter((o) => o.type === "chunk").map((o) => o.code).join("\n").replaceAll("</script", "<\\/script");
const css = output.filter((o) => o.fileName.endsWith(".css")).map((o) => o.source).join("\n");
mkdirSync(at("dist/pack/server/"), { recursive: true });
const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark"><title>Review</title><style>${css}</style></head><body><div id="root"></div><script type="module">${js}</script></body></html>`;
writeFileSync(at("dist/pack/server/review.html"), page);
const served = await build({ logLevel: "error", ssr: { noExternal: true }, build: { ...one, ssr: "src/main.mjs" } });
const code = served.output.filter((o) => o.type === "chunk");
writeFileSync(at("dist/pack/server/main.mjs"), code[0].code);
writeFileSync(at("dist/pack/manifest.json"), JSON.stringify({
  manifest_version: "0.3",
  name: "parergon-review-practice",
  display_name: "Parergon Review (practice)",
  version: "0.0.1",
  description: "Many changes an assistant proposes, as one list you edit and sign in the chat. With a made-up repository to practise on.",
  long_description: "Ask Claude to sort the open issues of harbour-notes/app. It proposes labels, you edit the list and sign it, and only what you signed is carried out. The repository is made up and kept in a file on this computer. Nothing is sent anywhere, and no account is needed.",
  author: { name: "Ostrium Labs", url: "https://parergon.ostriumlabs.org" },
  repository: { type: "git", url: "https://github.com/Kesh3805/parergon.git" },
  license: "Apache-2.0",
  server: { type: "node", entry_point: "server/main.mjs", mcp_config: { command: "node", args: ["${__dirname}/server/main.mjs", "--practice"] } },
  tools: [{ name: "list_issues", description: "The issues of the practice repository" }, { name: "issue_read", description: "One issue" }, { name: "list_label", description: "The labels there are" }, { name: "propose_changes", description: "Propose changes as one list to edit and sign" }, { name: "propose_undo", description: "Propose the way back, as a list to edit and sign" }, { name: "check_changes", description: "What became of a proposal" }],
  compatibility: { platforms: ["darwin", "win32", "linux"], runtimes: { node: ">=20" } },
}, null, 2));
console.log(`page ${(page.length / 1024).toFixed(0)} KB, server ${(code[0].code.length / 1024).toFixed(0)} KB in ${code.length} file(s)`);
