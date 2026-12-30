/**
 * What an answer said that is not on the page. `node check.mjs <a folder whose node_modules hold @parergon/react> [answers|--try]`
 * It reads the source by itself, not with the parser it checks. The rule is in README.md.
 */
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const at = createRequire(join(resolve(process.argv[2]), "package.json"));
const load = (from, name) => import(pathToFileURL(from.resolve(name)).href);
const { ParergonMessage, ParergonProvider } = await load(at, "@parergon/react");
const { Markdown } = await load(at, "@parergon/react/markdown");
const { loadMath } = await load(createRequire(at.resolve("@parergon/react")), "@parergon/markdown");
const { createElement: h } = await load(at, "react").then((m) => m.default ?? m);
const { renderToStaticMarkup } = await load(at, "react-dom/server").then((m) => m.default ?? m);
await loadMath();
const draw = (text) => renderToStaticMarkup(h(ParergonProvider, { markdown: Markdown }, h(ParergonMessage, { message: text })));

const INLINE = "a abbr acronym b bdi bdo big cite code data del dfn em font i ins kbd label mark q s samp small span strike strong time tt u var";
const OTHER = "sub sup address area article aside audio base blockquote body br button canvas caption center col colgroup datalist dd details dialog dir div dl dt embed fieldset figcaption figure footer form frame frameset h1 h2 h3 h4 h5 h6 head header hgroup hr html iframe img input legend li link main map menu meta meter nav noframes noscript object ol optgroup option output p param picture pre progress rp rt ruby script search section select slot source style summary svg table tbody td template textarea tfoot th thead title tr track ul video wbr";
const inline = new Set(INLINE.split(" "));
const known = new Set([...inline, ...OTHER.split(" ")]);
const TAG = /<\/?([a-zA-Z][\w-]*)(?:\s+[\w:@-]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'<>=]+))?)*\s*\/?>/g;
const untag = (s) => s.replace(TAG, (all, name) => (!known.has(name.toLowerCase()) ? all : inline.has(name.toLowerCase()) ? "" : " "));
const ENTITY = { amp: "&", lt: "<", gt: ">", quot: '"', "#x27": "'", "#39": "'", nbsp: " " };
const entities = (s) => s.replace(/&(#?\w+);/g, (all, n) => ENTITY[n] ?? (n[0] === "#" ? String.fromCodePoint(n[1] === "x" ? parseInt(n.slice(2), 16) : Number(n.slice(1))) : " "));
const words = (s) => s.replace(/[*~]/g, "").normalize("NFC").match(/[\p{L}\p{N}]+/gu) ?? [];
const decode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };

/** Code, maths and the rest of a source, each read as what it is. */
function read(source) {
  const code = [], maths = [];
  let inside = 0;
  let rest = source.replace(/^([ \t>]*(?:[-*+]|\d+[.)])?[ \t]*)(`{3,}|~{3,})([^\n`]*)\n([\s\S]*?)(?:\n[ \t>]*\2[`~]*[ \t]*(?=\n|$)|$(?![\s\S]))/gm, (_, lead, __, info, body) => (code.push(`${info} ${body}`), `${lead}\n`));
  const inBlocks = code.length;
  rest = rest.replace(/(?<![`\\])(`+)(?!`)((?:(?!\n\s*\n)[\s\S])*?[^`])\1(?!`)/g, (_, __, body) => (code.push(body), "\u0001"));
  const math = (re) => (rest = rest.replace(re, (all, body) => (maths.push({ all, body }), " \u0002 ")));
  math(/\$\$([\s\S]+?)\$\$/g);
  math(/\\\[([\s\S]+?)\\\]/g);
  math(/\\\(([\s\S]+?)\\\)/g);
  math(/(?<![\\$])\$(?=\S)((?:\\.|[^$\\\n])*?)(?<=\S)\$(?![\d$])/g);
  rest = rest.replace(/<!--[\s\S]*?-->/g, " ");
  rest = untag(rest)
    .replace(/^([ \t>]*(?:[-*+][ \t]+)*)\d{1,9}[.)](?=\s)/gm, "$1") // a list's own numbers
    .replace(/\[\^[^\]\s]+\]:?/g, " ") // footnote marks
    .replace(/^ {0,3}\[[^\]]+\]:(?=\s)/gm, " ") // a definition's name
    .replace(/\]\[[^\]]*\]/g, "]")
    .replace(/^([ \t>]*[-*+][ \t]+)\[[ xX]\]/gm, "$1")
    .replace(/\]\(#[^\s)]*\)/g, () => (inside++, "]")) // an address inside the answer itself: it is no word of the answer's
    .replace(/\]\((\S+?)(?=[\s)])/g, (_, url) => `](${decode(url)}`)
    .replace(/\\([^\w\s])/g, "$1");
  // Code goes back where it stood, so that "`Integer`s" is one word here as it is on the page.
  let nth = inBlocks;
  rest = entities(rest).replace(/\u0001/g, () => code[nth++] ?? "");
  return { code, maths, inside, words: [...words(rest), ...code.slice(0, inBlocks).flatMap(words)] };
}

/** What a page says: its text, and the attributes that carry an address or a description. */
function page(html) {
  const formulas = [...html.matchAll(/<annotation[^>]*>([\s\S]*?)<\/annotation>/g)].map((m) => entities(m[1]).replace(/\s+/g, ""));
  const errors = [...html.matchAll(/class="katex-error"/g)].length;
  const clean = html.replace(/<math[\s\S]*?<\/math>/g, " ");
  const carried = [...clean.matchAll(/ (?:href|src|alt|title)="([^"]*)"/g)].map((m) => decode(entities(m[1])));
  const text = entities(clean.replace(/<\/?([a-z][\w-]*)[^>]*>/g, (_, name) => (inline.has(name) ? "" : " ")));
  return { formulas, errors, text, words: [...words(text), ...carried.flatMap(words)] };
}

function lost(source) {
  const said = read(source), html = draw(source), shown = page(html);
  const have = new Map();
  for (const w of shown.words) have.set(w, (have.get(w) ?? 0) + 1);
  const missing = said.words.filter((w) => { const n = have.get(w) ?? 0; have.set(w, n - 1); return n <= 0; });
  const flat = shown.text.replace(/\s+/g, "");
  const undrawn = said.maths.filter((m) => !shown.formulas.includes(m.body.replace(/\s+/g, "")) && !flat.includes(m.all.replace(/\s+/g, "")));
  // How many of them do nothing. Those that lead somewhere are links on the page, since ADR-074.
  return { inside: Math.max(0, said.inside - [...html.matchAll(/<a href="#/g)].length), words: said.words.length, missing, maths: said.maths.length, undrawn: undrawn.map((m) => m.all), errors: shown.errors };
}

/** The same reply, stopped part of the way: at 12 ends of a line and 12 other places. Its last line may be half a sign, so only what came before is asked for. */
function cuts(source) {
  const ends = [...source.matchAll(/\n/g)].map((m) => m.index);
  const at = new Set();
  for (let i = 1; i <= 12; i++) {
    at.add(ends[Math.floor((ends.length * i) / 13)] ?? 0);
    at.add(Math.floor((source.length * i) / 13));
  }
  const out = [];
  for (const end of [...at].filter((n) => n > 0).sort((a, b) => a - b)) {
    const got = source.slice(0, end), whole = got.slice(0, got.lastIndexOf("\n") + 1);
    const html = draw(got);
    const shown = page(html);
    // A formula that is not finished is words to one of the two and maths to the other, so its source counts either way.
    const have = new Map();
    for (const w of [...shown.words, ...[...html.matchAll(/<annotation[^>]*>([\s\S]*?)<\/annotation>/g)].flatMap((m) => words(entities(m[1])))]) have.set(w, (have.get(w) ?? 0) + 1);
    const missing = read(whole).words.filter((w) => { const n = have.get(w) ?? 0; have.set(w, n - 1); return n <= 0; });
    out.push({ end, missing });
  }
  return out;
}

if (process.argv.includes("--cut")) {
  const root = resolve(process.argv[3]);
  const total = { answers: 0, cuts: 0, harmed: 0, lost: 0 };
  for (const model of readdirSync(root).filter((d) => existsSync(join(root, d, "01.md")))) for (const file of readdirSync(join(root, model)).filter((f) => f.endsWith(".md")).sort()) {
    total.answers++;
    for (const { end, missing } of cuts(readFileSync(join(root, model, file), "utf8").replace(/\r\n/g, "\n"))) {
      total.cuts++;
      if (missing.length === 0) continue;
      total.harmed++; total.lost += missing.length;
      console.log(`${model}/${file} cut at ${end}: ${missing.slice(0, 20).join(" ")}`);
    }
  }
  console.log(JSON.stringify(total));
  process.exitCode = total.lost > 0 ? 1 : 0;
} else if (process.argv[3] === "--try") {
  let bad = 0;
  for (const line of JSON.parse(readFileSync(join(here, "try.json"), "utf8"))) {
    const r = lost(line);
    // An address nobody allowed is not shown on purpose: a picture says what it is of.
    const fine = r.missing.length === 0 || line.startsWith("![");
    if (!fine || r.undrawn.length) bad++;
    console.log(`${!fine || r.undrawn.length ? "LOST" : "ok  "} ${JSON.stringify(line)}${r.missing.length ? ` words: ${r.missing.join(" ")}` : ""}${r.undrawn.length ? ` maths: ${JSON.stringify(r.undrawn)}` : ""}`);
  }
  process.exitCode = bad > 0 ? 1 : 0;
} else {
  const root = resolve(process.argv[3] ?? join(here, "answers"));
  const total = { answers: 0, harmed: 0, words: 0, lost: 0, maths: 0, undrawn: 0, unreadable: 0, linksInside: 0 };
  for (const model of readdirSync(root).filter((d) => existsSync(join(root, d, "01.md")))) for (const file of readdirSync(join(root, model)).filter((f) => f.endsWith(".md")).sort()) {
    const r = lost(readFileSync(join(root, model, file), "utf8").replace(/\r\n/g, "\n"));
    total.answers++; total.words += r.words; total.lost += r.missing.length; total.maths += r.maths; total.undrawn += r.undrawn.length; total.unreadable += r.errors; total.linksInside += r.inside;
    if (r.missing.length + r.undrawn.length === 0) continue;
    total.harmed++;
    console.log(`${model}/${file}: ${r.missing.length} words, ${r.undrawn.length} of ${r.maths} formulas${r.missing.length ? `\n   words: ${r.missing.slice(0, 40).join(" ")}` : ""}${r.undrawn.length ? `\n   maths: ${r.undrawn.slice(0, 3).map((m) => JSON.stringify(m.slice(0, 80))).join(" ")}` : ""}`);
  }
  console.log(JSON.stringify(total));
  process.exitCode = total.lost + total.undrawn > 0 ? 1 : 0;
}
