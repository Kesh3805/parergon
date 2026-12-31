/**
 * Assembles the static site the Worker in apps/worker serves: the landing page at the root, and the showcase,
 * the Studio and the docs under showcase/, studio/ and docs/. Assets use relative URLs, so the site works under any path. Needs the packages built.
 */
import { execSync } from "node:child_process";
import { cpSync, existsSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
rmSync(`${root}_site`, { recursive: true, force: true });
for (const [app, out] of [["landing", "_site"], ["docs", "_site/docs"]]) {
  execSync(`pnpm --filter @parergon/${app} run build`, { cwd: root, stdio: "inherit" });
  cpSync(`${root}apps/${app}/dist`, `${root}${out}`, { recursive: true });
}
for (const [app, out] of [["showcase", "_site/showcase"], ["studio", "_site/studio"]]) {
  execSync(`pnpm --filter @parergon/${app} exec vite build --base=./ --outDir ../../${out} --assetsDir files --emptyOutDir`, { cwd: root, stdio: "inherit" });
  if (!existsSync(`${root}${out}/index.html`)) throw new Error(`${app} did not build to ${out}`);
}
// One 404 page for the whole site, from its root.
renameSync(`${root}_site/docs/404.html`, `${root}_site/404.html`);

// What machines read is made with the docs and belongs at the root: robots.txt, the site map, llms.txt and agents/.
cpSync(`${root}_site/docs/root`, `${root}_site`, { recursive: true });
rmSync(`${root}_site/docs/root`, { recursive: true });
// So does the page for coding agents. It is drawn as one of the docs, one folder down from where they start.
cpSync(`${root}_site/docs/agents`, `${root}_site/agents`, { recursive: true });
rmSync(`${root}_site/docs/agents`, { recursive: true });
for (const file of readdirSync(`${root}_site/docs`, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".html"))) {
  const up = "../".repeat(file.split(/[\\/]/).length - 1) || "./";
  const html = readFileSync(`${root}_site/docs/${file}`, "utf8");
  writeFileSync(`${root}_site/docs/${file}`, html.replaceAll(` href="${up}agents/`, ` href="${up}../agents/`));
}
const agents = readFileSync(`${root}_site/agents/index.html`, "utf8");
writeFileSync(`${root}_site/agents/index.html`, agents.replaceAll(' href="../agents/', ' href="./').replace(/ (href|src|data-root)="\.\.\//g, ' $1="../docs/'));
writeFileSync(`${root}_site/404.html`, readFileSync(`${root}_site/404.html`, "utf8").replaceAll(' href="/docs/agents/', ' href="/agents/'));
// Search in the docs, and anyone who guesses, asks for it among the docs.
writeFileSync(`${root}_site/_redirects`, "/docs/agents /agents/ 301\n/docs/agents/* /agents/:splat 301\n");

// The other pages get their address and what they are about, and those drawn by script get text to read without it.
const { appPage } = await import(pathToFileURL(`${root}apps/docs/.server/render.js`).href);
for (const [app, at] of [["landing", ""], ["showcase", "showcase/"], ["ask", "showcase/ask/"], ["review", "showcase/review/"], ["studio", "studio/"]]) {
  const file = `${root}_site/${at}index.html`;
  const { head, text } = appPage(app);
  let html = readFileSync(file, "utf8").replace("</head>", () => `${head}\n  </head>`);
  if (text) {
    if (!html.includes('<div id="root"></div>')) throw new Error(`${app} has no empty root to fill`);
    html = html.replace('<div id="root"></div>', () => `<div id="root">${text}</div>`);
  }
  writeFileSync(file, html);
}
// Files under files/ have their content in their name, so a browser may keep them for good. One that is missing is
// answered by the Worker, which says to keep nothing: it may be there a moment later, when a deploy has reached every server.
const always = "  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  X-Frame-Options: SAMEORIGIN\n";
const kept = ["", "/docs", "/showcase", "/studio"].map((at) => `${at}/files/*\n  Cache-Control: public, max-age=31536000, immutable\n`);
// A Markdown version is a copy, and says so to a search engine. Without the type, a browser would take a recipe's .ts for video.
const site = "https://parergon.ostriumlabs.org";
const copies = [["/docs", ""], ["/docs", "/:splat"], ["/agents", ""]].map(([at, page]) => `${at}${page && "/*"}/index.md\n  Content-Type: text/markdown; charset=utf-8\n  Link: <${site}${at}${page}/>; rel="canonical"\n`);
// The page of a single component asks not to be listed (ADR-068), and its copy cannot say so in a head of its own.
const unlisted = "/docs/components/*/index.md\n  X-Robots-Tag: noindex\n";
writeFileSync(`${root}_site/_headers`, [`/*\n${always}`, ...kept, ...copies, unlisted, "/agents/recipes/*\n  Content-Type: text/plain; charset=utf-8\n"].join("\n"));

// Every file that a page asks for is there. A page in a folder that asks from the wrong place looks right in the build and has no styles on the site.
const pages = readdirSync(`${root}_site`, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".html"));
for (const page of pages) {
  // A page is asked for at any address that has nothing on it, so the 404 page has to name its files from the root.
  const at = new URL(page.replaceAll("\\", "/"), "http://site/");
  for (const [, ref] of readFileSync(`${root}_site/${page}`, "utf8").matchAll(/(?:href|src)="([^"#:]+\.(?:js|css|svg|png|woff2|json))"/g)) {
    if (!existsSync(`${root}_site${decodeURIComponent(new URL(ref, at).pathname)}`)) throw new Error(`${page} asks for ${ref}, which is not there`);
  }
}
// The site map, llms.txt and the files for agents name no address of ours that is not there. /mcp is the Worker's.
const machine = readdirSync(`${root}_site`, { recursive: true, encoding: "utf8" }).filter((f) => /\.(txt|xml|md)$|^agents.*\.(json|html)$/.test(f));
for (const file of machine) {
  for (const [, path] of readFileSync(`${root}_site/${file}`, "utf8").matchAll(/https:\/\/parergon\.ostriumlabs\.org(\/[\w./-]*)/g)) {
    const at = path.replace(/[.]+$/, "");
    if (at !== "/mcp" && !existsSync(`${root}_site${at.endsWith("/") ? `${at}index.html` : at}`)) throw new Error(`${file} names ${at}, which is not there`);
  }
}
console.log(`${pages.length} pages, and every file they ask for is there.`);
