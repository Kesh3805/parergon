/**
 * Writes every page as plain HTML into the built site. Pages link to each other as "/data"; that is
 * turned into a relative link here, so the docs work under any address. A link to a page or a heading
 * that does not exist fails the build.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const out = resolve(process.argv[2] ?? "dist");
const { ALL, machineFiles, markdownOf, renderPage, searchIndex } = await import(pathToFileURL(resolve(".server/render.js")).href);
const template = readFileSync(resolve(out, "index.html"), "utf8");
const known = new Set(ALL.map((p) => p.path));
const broken = [];
const ids = new Map();
const links = [];

for (const path of [...known, "404"]) {
  // The site serves 404.html for any address, so its links start from the docs' own root.
  const up = path === "404" ? "/docs/" : path ? "../".repeat(path.split("/").length) : "./";
  const { html } = renderPage(path, template);
  ids.set(path, new Set([...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1])));
  const page = html
    .replace(/ href="\/([^"#:]*)(#[^"]*)?"/g, (_, target, hash = "") => {
      if (!known.has(target)) broken.push(`/${path} links to /${target}, which does not exist`);
      else if (hash) links.push([path, target, hash.slice(1)]);
      return ` href="${up}${target}${target ? "/" : ""}${hash}"`;
    })
    .replace(/(href|src)="\.\/((?:assets|files)\/[^"]+)"/g, (_, attribute, file) => `${attribute}="${up}${file}"`)
    .replace("<body>", `<body data-root="${up}">`);
  for (const m of html.matchAll(/ href="#([^"]+)"/g)) links.push([path, path, m[1]]);
  const file = path === "404" ? resolve(out, "404.html") : resolve(out, path, "index.html");
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, page);
  if (path !== "404") writeFileSync(resolve(out, path, "index.md"), markdownOf(path));
}
for (const [from, to, id] of links) if (!ids.get(to).has(id)) broken.push(`/${from} links to /${to}#${id}, which does not exist`);
if (broken.length) throw new Error(`Broken links:\n${broken.join("\n")}`);
// For the root of the site: scripts/site.mjs moves them there.
for (const [path, text] of Object.entries(machineFiles())) {
  const file = resolve(out, "root", path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}
writeFileSync(resolve(out, "search.json"), JSON.stringify(searchIndex()));
console.log(`${known.size} pages written to ${out}`);
process.exit(0);
