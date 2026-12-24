/** Draws every page to HTML. Runs at build time, and on request in development. */
import { Markdown } from "@parergon/react/markdown";
import type { ComponentType, ReactElement } from "react";
import { renderToString } from "react-dom/server";
import { GROUPS as KINDS } from "../../studio/src/everything";
import { FIXTURES, fixtureSpec } from "../../studio/src/catalog-fixtures";
import { ALL, componentPage, propTable, rulesOf, sourceOf, tableOf, textOf, TYPES, type Table } from "./content";
import { ComponentDemo } from "./demos";
import { ParergonProvider, setMarkdown } from "./host";
import { codeBlock, escape, inline, markdown, plain, type Heading, type Rendered } from "./markdown";
import { headOf, titleOf } from "./machine";
import { GROUPS, PAGES, REPO, SITE, type Page } from "./site";

export { ALL } from "./content";
export { appPage, machineFiles, markdownOf } from "./machine";

setMarkdown(Markdown);

const examples = import.meta.glob<{ default: ComponentType }>("./examples/*.tsx", { eager: true });

let drawn = 0;
/** Each piece is its own React root, so each gets its own ids. */
const draw = (element: ReactElement) => renderToString(element, { identifierPrefix: `d${drawn++}-` });

/** The frame means one thing on this site: what is inside it is live. */
const live = (key: string, element: ReactElement) => `<div class="work"><div class="mat" data-live="${key}">${draw(element)}</div></div>`;

const table = (label: string, head: readonly string[], rows: readonly (readonly string[])[]) =>
  `<div class="scroll" tabindex="0" role="region" aria-label="${label}"><table><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c, i) => (i ? `<td data-label="${head[i]!.replace(/<[^>]+>/g, "").replace(/"/g, "&quot;")}">${c}</td>` : `<th scope="row">${c}</th>`)).join("")}</tr>`).join("")}</tbody></table></div>`;

const drawnTable = (t: Table) => table(t.label, t.head, t.rows.map((r) => r.map(inline)));
const source = (file: string) => codeBlock(sourceOf(file), "ts", file.split("/").at(-1));

function directive(name: string, argument: string): string {
  switch (name) {
    case "example":
    case "live": {
      const module = examples[`./examples/${argument}.tsx`];
      if (!module) throw new Error(`No example ${argument}`);
      return live(argument, <ParergonProvider><module.default /></ParergonProvider>) + (name === "example" ? source(`${argument}.tsx`) : "");
    }
    case "code":
      return source(argument);
    case "components":
      return wall();
    default: {
      const found = tableOf(name);
      if (!found) throw new Error(`Unknown directive ::${name}`);
      return drawnTable(found);
    }
  }
}

/** Each picture on the wall is inside a link already, and a link cannot hold another. */
const unlinked = (html: string) => html.replace(/<a ([^>]*)>/g, (_, rest: string) => `<span ${rest.replace(/ ?(href|rel|target)="[^"]*"/g, "")}>`).replaceAll("</a>", "</span>");

/** All components on one wall. Each is drawn by the engine but does not react; the page behind it does. */
const wall = () =>
  KINDS.map(
    (kind) =>
      `<section class="hall"><h2 id="${kind.id}"><a href="#${kind.id}">${kind.label}</a></h2><ul>${kind.types
        .map((t) => `<li><a href="/components/${t.toLowerCase()}"><span class="peek" inert aria-hidden="true"><span class="peek-in">${unlinked(draw(<ComponentDemo type={t} />))}</span></span><b>${t}</b><span>${escape(FIXTURES[t]!.use)}</span></a></li>`)
        .join("")}</ul></section>`,
  ).join("");

const h2 = (h: Heading) => `<h2 id="${h.id}"><a href="#${h.id}">${h.text}</a></h2>`;

function componentBody(type: string): Rendered {
  const fixture = FIXTURES[type]!;
  const said = propTable(type);
  const props = said.rows.length ? drawnTable(said) : "<p>Takes no props.</p>";
  const [a, b, c] = ["Props", "Rules", "Spec and data"].map((text): Heading => ({ level: 2, id: text.toLowerCase().replace(/ /g, "-"), text })) as [Heading, Heading, Heading];
  return {
    headings: [a, b, c],
    html: `${live(`c:${type}`, <ComponentDemo type={type} />)}${fixture.note ? `<p>${inline(fixture.note)}</p>` : ""}
${h2(a)}${props}
${h2(b)}<p>The engine checks these before anything is drawn, unless it says otherwise.</p><dl class="rules">${rulesOf(type).map(([k, v]) => `<div><dt>${k}</dt><dd>${escape(v)}</dd></div>`).join("")}</dl>
${h2(c)}<p>The model sends <code>nodes</code>. Your app supplies <code>data</code>. This is the example above: <a href="${SITE}studio/#c=${type}">edit it in the Studio</a> and watch it change there.</p>${codeBlock(fixtureSpec(type, fixture), "json", `${type}.json`)}`,
  };
}

const bodies = new Map<string, Rendered>();
function bodyOf(page: Page): Rendered {
  const known = bodies.get(page.path);
  if (known) return known;
  const type = TYPES.find((t) => componentPage(t).path === page.path);
  const body = type ? componentBody(type) : markdown(textOf(page.path), directive);
  const result = page.path === "components" ? { html: body.html, headings: KINDS.map((k): Heading => ({ level: 2, id: k.id, text: k.label })) } : body;
  bodies.set(page.path, result);
  return result;
}

const icon = (d: string) => `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${d}"/></svg>`;
/** A ribbon folded once into a P. The same drawing as docs/assets/logo.svg. */
const LOGO = `<svg class="logo" width="30" height="30" viewBox="-1 -1 34 34" aria-hidden="true"><path d="M3.13 9.13C8.34 8.09 13.12 1.72 23.54 1.72C28.81 1.72 32 4.54 32 9.2C32 16.18 25.38 21.09 17.16 21.21C14.1 21.26 12.26 21.58 11.77 23.54C10.85 27.59 8.7 30.28 4.9 30.28C1.96 30.28 0 28.57 0 25.87C0 19.49 6.5 17.16 13.98 13.27C14.57 12.96 15.03 13.36 14.79 13.88L14.26 14.98C13.71 16.13 14.16 16.85 15.33 17.12C16.8 17.46 18.39 17.62 19.98 17.59C23.3 17.54 25.13 16.18 25.13 13.98C25.13 11.16 22.19 9.56 18.15 10.3C13.12 11.22 9.56 14.47 4.29 16C3.49 16.23 3.13 15.88 3.19 15.14C3.3 13.61 3.13 12.08 2.73 10.42C2.56 9.69 2.64 9.23 3.13 9.13Z"/></svg>`;
const GLASS = "M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10zM14 14l-3.5-3.5";

function rail(current: string): string {
  const link = (p: Page) => `<li><a href="/${p.path}"${p.path === current ? ' aria-current="page"' : ""}>${p.title}</a></li>`;
  const group = (title: string, pages: readonly Page[]) => `<section><h2>${title}</h2><ul>${pages.map(link).join("")}</ul></section>`;
  const map = current.startsWith("components")
    ? `<ul class="up"><li><a href="/">${icon("M10 3 5 8l5 5")}All docs</a></li>${link(PAGES.find((p) => p.path === "components")!)}</ul>${KINDS.map((k) => group(k.label, k.types.map(componentPage))).join("")}`
    : GROUPS.map((g) => group(g.title, g.pages)).join("");
  return `<header class="rail">
<div class="brand"><a href="/" class="name">${LOGO}<b>Parergon <span>Docs</span></b></a><button type="button" class="menu" aria-expanded="false" aria-controls="map">Menu</button></div>
<button type="button" class="find" data-find aria-keyshortcuts="Control+K Meta+K">${icon(GLASS)}<span>Search</span><kbd aria-hidden="true">Ctrl K</kbd></button>
<div class="panel"><nav id="map" aria-label="Docs">${map}</nav>
<div class="foot"><p><a href="${SITE}">Home</a><a href="${SITE}showcase/">Showcase</a><a href="${SITE}studio/">Studio</a><a href="${REPO}">GitHub</a></p>
<div class="seg" role="group" aria-label="Theme">${([["light", "Light"], ["dark", "Dark"], ["system", "Auto"]] as const).map(([t, label]) => `<button type="button" data-set-theme="${t}" aria-pressed="${t === "system"}">${label}</button>`).join("")}</div></div></div>
</header>`;
}

function shell(page: Page, body: Rendered): string {
  const at = ALL.findIndex((p) => p.path === page.path);
  const [before, after] = at < 0 ? [] : [ALL[at - 1], ALL[at + 1]];
  const wide = page.path === "components";
  const parts = !wide && body.headings.filter((h) => h.level === 2).length > 1 ? `<ul>${body.headings.map((h) => `<li data-level="${h.level}"><a href="#${h.id}">${escape(h.text)}</a></li>`).join("")}</ul>` : "";
  const toc = parts && `<nav class="toc" aria-label="On this page"><h2>On this page</h2>${parts}</nav>`;
  /* Where the side column has no room for it, the same list folds under the title. */
  const contents = parts && `<details class="contents"><summary>On this page</summary>${parts}</details>`;
  const turn = (p: Page | undefined, label: string, rel: string) => (p ? `<a href="/${p.path}" rel="${rel}"><span>${label}</span><b>${p.title}</b></a>` : "<span></span>");
  return `<a class="skip" href="#text">Skip to the text</a>
<svg class="marks" aria-hidden="true" focusable="false"><marker id="viz-end" markerUnits="userSpaceOnUse" markerWidth="12" markerHeight="12" overflow="visible"><circle r="4.5" fill="context-stroke"/></marker><marker id="viz-end-ring" markerUnits="userSpaceOnUse" markerWidth="12" markerHeight="12" overflow="visible"><circle r="3.5" fill="none" stroke="context-stroke" stroke-width="2"/></marker></svg>
<div class="site">${rail(page.path)}
<main class="sheet"${wide ? " data-wide" : ""}><article id="text" tabindex="-1"><header class="head"><h1>${page.path === "" ? "Turn AI responses into interfaces" : (page.heading ?? page.title)}</h1><p>${inline(page.description)}</p></header>${contents}
${body.html}
<nav class="turns" aria-label="Next and previous page">${turn(before, "Back", "prev")}${turn(after, "Next", "next")}</nav></article>${toc}</main></div>
<dialog class="search" aria-label="Search the docs"><form method="dialog">${icon(GLASS)}<input type="search" placeholder="Search the docs" aria-label="Search the docs" role="combobox" aria-expanded="true" aria-controls="hits" aria-autocomplete="list" autocomplete="off" spellcheck="false" /><button>Close</button></form><div id="hits" role="listbox" aria-label="Results"></div><p class="none" role="status"></p></dialog>`;
}

const MISSING: Page = { path: "404", title: "Page not found", description: "There is no page at this address." };

export function renderPage(path: string, template: string): { readonly html: string; readonly found: boolean } {
  const page = ALL.find((p) => p.path === path);
  const body: Rendered = page ? bodyOf(page) : { html: `<p>It may have moved. Start from the <a href="/">introduction</a>, or search.</p>`, headings: [] };
  const shown = page ?? MISSING;
  const fill: Record<string, string> = {
    title: escape(titleOf(shown)),
    description: escape(plain(shown.description)),
    body: shell(shown, body),
  };
  return { found: page !== undefined, html: template.replace("</head>", () => `${page ? headOf(page) : '<meta name="robots" content="noindex" />'}\n  </head>`).replace(/%(title|description|body)%/g, (_, key: string) => fill[key]!) };
}

/** The different words in a piece of a page, code included, so a search finds what no heading says. */
const wordsOf = (html: string) =>
  [...new Set(html.replace(/<svg[\s\S]*?<\/svg>/g, " ").replace(/<\/?(?:p|li|ul|ol|pre|h\d|div|td|th|tr|figure|figcaption|button)\b[^>]*>/g, " ").replace(/<[^>]+>/g, "").replace(/&[#\w]+;/g, " ").toLowerCase().match(/[\p{L}\p{N}@][\p{L}\p{N}@./-]*[\p{L}\p{N}]/gu) ?? [])].join(" ");

/** Pages and their headings, each with the words under it. Loaded when the search box opens. */
export function searchIndex(): readonly { readonly t: string; readonly d: string; readonly u: string; readonly in?: string; readonly w?: string }[] {
  return ALL.flatMap((p) => {
    const page = { t: p.title, d: p.description, u: p.path };
    if (p.path.startsWith("components")) return [page];
    const { html, headings } = bodyOf(p);
    const starts = headings.map((h) => html.indexOf(`id="${h.id}"`));
    return [{ ...page, w: wordsOf(html.slice(0, starts[0] ?? html.length)) }, ...headings.map((h, i) => ({ t: h.text, d: "", u: `${p.path}#${h.id}`, in: p.title, w: wordsOf(html.slice(html.indexOf(">", starts[i]) + 1, starts[i + 1] ?? html.length)) }))];
  });
}
