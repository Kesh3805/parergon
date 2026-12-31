/** The page in one file and the server in one file. With a manifest each makes an extension of Claude Desktop: `dist/practice` and `dist/github`. */
import { mkdirSync, writeFileSync } from "node:fs";
import { build } from "vite";
const at = (p) => new URL(p, import.meta.url);
const one = { rolldownOptions: { output: { codeSplitting: false } }, write: false, target: "es2022", cssTarget: ["chrome123", "firefox120", "safari17.5"] };
const { output } = await build({ root: "view", logLevel: "error", build: { ...one, assetsInlineLimit: 1e8, cssCodeSplit: false, modulePreload: false } });
const js = output.filter((o) => o.type === "chunk").map((o) => o.code).join("\n").replaceAll("</script", "<\\/script");
const css = output.filter((o) => o.fileName.endsWith(".css")).map((o) => o.source).join("\n");
const page = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark"><title>Review</title><style>${css}</style></head><body><div id="root"></div><script type="module">${js}</script></body></html>`;
const served = await build({ logLevel: "error", ssr: { noExternal: true }, build: { ...one, ssr: "src/main.mjs" } });
const code = served.output.filter((o) => o.type === "chunk");

const both = {
  manifest_version: "0.3",
  version: "0.4.0",
  author: { name: "Ostrium Labs", url: "https://parergon.ostriumlabs.org" },
  repository: { type: "git", url: "https://github.com/Kesh3805/parergon.git" },
  license: "Apache-2.0",
  tools: [
    { name: "list_issues", description: "The issues of a repository" }, { name: "issue_read", description: "One issue" }, { name: "list_label", description: "The labels there are" },
    { name: "whats_new", description: "Only the issues that are new or changed since your last signed list" }, { name: "whats_quiet", description: "Open issues where nothing happened for long" }, { name: "open_changes", description: "Show a list or a receipt again" }, { name: "propose_changes", description: "Propose changes as one list to edit and sign" }, { name: "propose_undo", description: "Propose the way back, as a list to edit and sign" }, { name: "check_changes", description: "What became of a proposal" },
  ],
  compatibility: { platforms: ["darwin", "win32", "linux"], runtimes: { node: ">=20" } },
};
const server = (args, env) => ({ type: "node", entry_point: "server/main.mjs", mcp_config: { command: "node", args: ["${__dirname}/server/main.mjs", ...args], ...(env ? { env } : {}) } });
const packs = {
  practice: {
    ...both,
    name: "parergon-review-practice",
    display_name: "Parergon Review (practice)",
    description: "Many changes an assistant proposes, as one list you edit and sign in the chat. With a made-up repository to practise on.",
    long_description: "Ask Claude to sort the open issues of harbour-notes/app. It proposes labels, or ask which old issues can be closed. You edit the list and sign it, and only what you signed is carried out. The repository is made up and kept in a file on this computer. Nothing is sent anywhere, and no account is needed.",
    server: server(["--practice"]),
  },
  github: {
    ...both,
    name: "parergon-review-github",
    display_name: "Parergon Review for GitHub",
    description: "Label or close many GitHub issues at once: Claude proposes, you edit and sign one list in the chat, and only that is carried out.",
    long_description: "Claude reads the issues and proposes labels, or which to close, as one list. You edit it and sign it, and only what you signed is written, with a receipt and a way back. It works through GitHub's own MCP server.\n\nIt needs a [fine-grained token](https://github.com/settings/personal-access-tokens/new) for the repositories you choose, with the permissions **Issues: read and write** and **Contents: read**. The token is sent to GitHub and to nobody else. What you proposed and signed is kept in a file on this computer.",
    server: server(["--github"], { GITHUB_TOKEN: "${user_config.token}", PARERGON_REPOSITORIES: "${user_config.repositories}" }),
    user_config: {
      token: { type: "string", title: "GitHub token", description: "A fine-grained token with Issues: read and write, and Contents: read", sensitive: true, required: true },
      repositories: { type: "string", title: "Repositories it may change", description: "Like owner/name. Put a space between several", required: true },
    },
  },
};
for (const [name, manifest] of Object.entries(packs)) {
  mkdirSync(at(`dist/${name}/server/`), { recursive: true });
  writeFileSync(at(`dist/${name}/server/review.html`), page);
  writeFileSync(at(`dist/${name}/server/main.mjs`), code[0].code);
  writeFileSync(at(`dist/${name}/manifest.json`), JSON.stringify(manifest, null, 2));
}
console.log(`page ${(page.length / 1024).toFixed(0)} KB, server ${(code[0].code.length / 1024).toFixed(0)} KB in ${code.length} file(s)`);
