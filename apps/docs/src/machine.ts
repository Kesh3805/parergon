/**
 * What machines read, all of it made from the pages and the code: the head of each page, its Markdown version, the
 * site map, llms.txt, and the files under /agents/ that coding agents and the MCP endpoint use.
 */
import { DEFAULT_LIMITS } from "@parergon/core";
import core from "../../../packages/core/package.json";
import react from "../../../packages/react/package.json";
import { CONVERSATIONS } from "../../showcase/src/conversations";
import { FIXTURES, fixtureSpec } from "../../studio/src/catalog-fixtures";
import { propRows } from "../../studio/src/contract";
import { everything, GROUPS as KINDS } from "../../studio/src/everything";
import { CODES } from "./codes";
import { ALL, componentPage, propTable, rulesOf, sourceOf, tableOf, textOf, TYPES, type Table } from "./content";
import { escape, inline, markdown, plain, slug } from "./markdown";
import { RECIPES } from "./recipes";
import { RELEASED } from "./released";
import { AT_ROOT, GROUPS, REPO, SITE, type Page } from "./site";

/** Where a page is for good. Its Markdown version is beside it. */
export const urlOf = (path: string) => (AT_ROOT.includes(path) ? `${SITE}${path}/` : `${SITE}docs/${path ? `${path}/` : ""}`);
const typeOf = (page: Page) => TYPES.find((t) => componentPage(t).path === page.path);
/**
 * Whether a search engine is asked to list a page. The page of a single component is made from its definition, so all of
 * them read alike, and there are four of them for each page somebody wrote. The page that shows them all is listed. ADR-068.
 */
export const listed = (page: Page) => !typeOf(page);
export const titleOf = (page: Page) => (page.path === "" ? "Parergon docs: turn AI responses into interfaces" : `${page.heading ?? page.title}${typeOf(page) ? " component" : ""} | Parergon docs`);
const SUMMARY = "Parergon is an open-source SDK for React and Angular that turns AI responses into interfaces. It draws charts, tables, cards and forms while an answer streams, and takes the figures in them from your app's own data.";
/** What anyone who would install it has to know first. */
const INSTALL = `Parergon is an alpha (${RELEASED}) on npm. Install it with \`npm install @parergon/react@alpha\` or \`npm install @parergon/angular@alpha\`. Names and props may still change. The source is at ${REPO}.`;

/* Markdown ------------------------------------------------------------------------------- */

const cell = (text: string) => text.replace(/\|/g, "\\|");
const tableText = (t: Table) => [t.head, t.head.map(() => "---"), ...t.rows.map((r) => r.map(cell))].map((r) => `| ${r.join(" | ")} |`).join("\n");
const fence = (code: string, language: string) => `\`\`\`${language}\n${code}\n\`\`\``;
const file = (name: string) => `\`${name.split("/").at(-1)}\`\n\n${fence(sourceOf(name), name.endsWith("x") ? "tsx" : "ts")}`;
/** "/data#x" as a page links to it, turned into the full address of that page's Markdown version. */
const outward = (text: string) => text.replace(/\]\(\/([^)#\s]*)(#[^)\s]*)?\)/g, (_, path: string, hash = "") => `](${urlOf(path)}index.md${hash})`);

function directiveText(name: string, argument: string): string {
  switch (name) {
    case "example":
      return file(`${argument}.tsx`);
    case "live":
      return `(The page shows a working example here.)`;
    case "code":
      return file(argument);
    case "components":
      return KINDS.map((k) => `## ${k.label}\n\n${k.types.map((t) => `- [${t}](/components/${t.toLowerCase()}): ${FIXTURES[t]!.use}`).join("\n")}`).join("\n\n");
    default:
      return tableText(tableOf(name)!);
  }
}

function bodyText(page: Page): string {
  const type = typeOf(page);
  if (!type) return outward(textOf(page.path).replace(/^::(\S+)[ \t]*(.*)$/gm, (_, name: string, argument: string) => directiveText(name, argument.trim()))).trim();
  const fixture = FIXTURES[type]!;
  const props = propTable(type);
  return [
    ...(fixture.note ? [fixture.note] : []),
    "## Props",
    props.rows.length ? tableText(props) : "Takes no props.",
    "## Rules",
    rulesOf(type).map(([k, v]) => `- ${k}: ${v}`).join("\n"),
    "## Spec and data",
    "The model sends `surface`. Your app supplies `data`.",
    fence(fixtureSpec(type, fixture), "json"),
  ].join("\n\n");
}

const headline = (page: Page) => (page.path === "" ? "Parergon: turn AI responses into interfaces" : (page.heading ?? page.title));
/** A page as Markdown, with its own address first so that a copy still says where it came from. */
export function markdownOf(path: string): string {
  const page = ALL.find((p) => p.path === path)!;
  return `# ${headline(page)}\n\n> ${page.description}\n\nPage: ${urlOf(path)}\n\n${bodyText(page)}\n`;
}

/* The head of a page ------------------------------------------------------------------------ */

const SOFTWARE = {
  "@type": "SoftwareSourceCode",
  "@id": `${SITE}#software`,
  name: "Parergon",
  description: SUMMARY,
  url: SITE,
  codeRepository: REPO,
  programmingLanguage: "TypeScript",
  runtimePlatform: ["React 18 and 19", "Angular 22"],
  license: "https://www.apache.org/licenses/LICENSE-2.0",
  version: RELEASED,
};
const WEBSITE = { "@type": "WebSite", "@id": `${SITE}#site`, name: "Parergon", alternateName: ["Parergon SDK", new URL(SITE).hostname], url: SITE };
const crumbs = (steps: readonly (readonly [string, string])[]) => ({ "@type": "BreadcrumbList", itemListElement: steps.map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item })) });
const ld = (...graph: object[]) => `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c")}</script>`;

/** The questions a page shows under "Questions", each with the paragraphs that answer it. Nothing is marked up that a reader cannot see. */
export function questionsOf(path: string): readonly { readonly question: string; readonly answer: string }[] {
  const part = /^## Questions\n([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(textOf(path))?.[1] ?? "";
  return part.split(/^### /m).slice(1).map((q) => ({ question: plain(q.slice(0, q.indexOf("\n"))), answer: plain(q.slice(q.indexOf("\n"))).trim().replace(/\s*\n\s*/g, " ") }));
}

const social = (url: string) => `<link rel="canonical" href="${url}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:site_name" content="Parergon" />`;

export function headOf(page: Page): string {
  const url = urlOf(page.path);
  const type = typeOf(page);
  const steps: [string, string][] = [["Parergon", SITE]];
  if (!AT_ROOT.includes(page.path)) steps.push(["Docs", urlOf("")]);
  if (type) steps.push(["Components", urlOf("components")]);
  if (page.path) steps.push([page.title, url]);
  const questions = type ? [] : questionsOf(page.path);
  return `  ${listed(page) ? "" : `<meta name="robots" content="noindex, follow" />\n    `}${social(url)}
    <meta property="og:type" content="article" />
    <meta property="og:image:alt" content="Turn AI responses into interfaces. A sales question answered with a total and a line chart." />
    <meta name="twitter:card" content="summary_large_image" />
    <link rel="alternate" type="text/markdown" href="${url}index.md" title="This page as Markdown" />
    ${ld(
      { "@type": "TechArticle", "@id": `${url}#page`, headline: headline(page), description: plain(page.description), url, inLanguage: "en", isPartOf: { "@id": WEBSITE["@id"] }, about: { "@id": SOFTWARE["@id"] } },
      crumbs(steps),
      WEBSITE,
      SOFTWARE,
      ...(questions.length ? [{ "@type": "FAQPage", mainEntity: questions.map((q) => ({ "@type": "Question", name: q.question, acceptedAnswer: { "@type": "Answer", text: q.answer } })) }] : []),
    )}`;
}

/* The three apps ----------------------------------------------------------------------------- */

const appDocs = (text: string) => markdown(text, () => "").html.replace(/href="\/([^"#]*)(#[^"]*)?"/g, (_, path: string, hash = "") => `href="${urlOf(path)}${hash}"`);
/** Both draw themselves with script, which takes the place of this. It is seen when the script is late or never comes. */
const standIn = (html: string) => `<style>.said{max-width:42rem;margin:0 auto;padding:clamp(1.5rem,5vw,4rem) 1.25rem;font-family:"Familjen Grotesk Variable",system-ui,sans-serif;line-height:1.6;overflow-wrap:anywhere;animation:said .3s 1.5s both}.said a{color:inherit}.said :is(h1,h2,h3){line-height:1.2}.said h2{margin-top:2.5rem}@keyframes said{from{opacity:0}}@media (prefers-reduced-motion:reduce){.said{animation-duration:1ms}}</style><main class="said">${html}</main>`;

function showcaseText(): string {
  const answers = CONVERSATIONS.map((c) => {
    const said = c.answer.message.parts.flatMap((p) => (p.type === "text" ? [p.text] : [])).join("\n\n");
    const drawn = [...new Set(c.answer.message.parts.flatMap((p) => (p.type === "surface" ? Object.values(p.surface.nodes as Record<string, { type: string }>).map((n) => n.type) : [])))].filter((t) => TYPES.includes(t));
    return `<section><h2><a href="#c=${c.id}">${escape(c.question)}</a></h2>${appDocs(said)}${drawn.length ? `<p>Drawn with ${drawn.map((t) => `<a href="${urlOf(componentPage(t).path)}">${t}</a>`).join(", ")}.</p>` : ""}</section>`;
  }).join("");
  return `<h1>Parergon showcase</h1><p>Questions, each answered with charts, tables, forms and controls beside the text. The answers are recorded and drawn by the real engine. No model is called, and the figures are sample data.</p><p>The page needs JavaScript to draw them. This is what they say.</p>${answers}<p><a href="${SITE}">What Parergon is</a>, <a href="${urlOf("quick-start")}">Quick start</a>, <a href="${SITE}studio/">Studio</a></p>`;
}

function studioText(): string {
  const kinds = KINDS.map((k) => `<h3>${k.label}</h3><ul>${k.types.map((t) => `<li><a href="${urlOf(componentPage(t).path)}">${t}</a>: ${inline(FIXTURES[t]!.use)}</li>`).join("")}</ul>`).join("");
  return `<h1>Parergon Studio</h1><p>Watch an AI answer become an interface, one event at a time. The Studio shows the stream, the plan the model sent, the data behind each figure, and everything the engine refused, with the reason.</p><p>You can edit a component and see it change, copy a prompt for a model you already use, and paste the reply back to see it drawn or why it was refused. The page needs JavaScript.</p><h2>The components you can open here</h2>${kinds}<p><a href="${SITE}">What Parergon is</a>, <a href="${urlOf("")}">Docs</a>, <a href="${SITE}showcase/">Showcase</a></p>`;
}

function askText(): string {
  return `<h1>Ask questions about data</h1><p>A model says what a question means. Parergon checks that against the question and the data, works out the figures, writes the sentence and picks the chart. The model is shown the fields and some of their values, not the list of rows, and it writes no figure.</p><p>Here you can ask about a cloud bill, a shop's orders and a support queue, all made up, or paste JSON of your own. The questions were read by a model once and recorded; everything after that runs in the page.</p><p>The page needs JavaScript. <a href="${urlOf("ask")}">How it works, with the code</a>, <a href="${SITE}showcase/">Showcase</a>, <a href="${SITE}">What Parergon is</a></p>`;
}

function reviewText(): string {
  return `<h1>Parergon Review</h1><p>Claude proposes many changes to GitHub issues as one list. You edit it and sign it. Only what you signed is carried out, each change ends with a receipt, and you can undo it.</p><p>Here you can try it on a made-up repository, with nothing to install. Claude's proposal was recorded once. The list, the server behind it and the repository run in the page. You can change an issue as a teammate before you sign, and see that Review leaves it alone.</p><p>It is an experiment, for labels and for closing issues. The page needs JavaScript. <a href="${REPO}/tree/main/experiments/review">How it works, and how to use it with GitHub</a>, <a href="${SITE}showcase/">Showcase</a>, <a href="${SITE}">What Parergon is</a></p>`;
}

/** What scripts/site.mjs puts in the head and in the empty root of the landing page, the showcase and the Studio. */
export function appPage(app: "landing" | "showcase" | "studio" | "ask" | "review"): { readonly head: string; readonly text?: string } {
  if (app === "landing") return { head: `  ${social(SITE)}\n    <link rel="alternate" type="text/plain" href="${SITE}llms.txt" title="For language models" />\n    ${ld(SOFTWARE, WEBSITE)}` };
  const url = app === "ask" || app === "review" ? `${SITE}showcase/${app}/` : `${SITE}${app}/`;
  const name = { showcase: "Showcase", studio: "Studio", ask: "Ask your data", review: "Review" }[app];
  return { head: `  ${social(url)}\n    ${ld({ "@type": "WebPage", "@id": `${url}#page`, name: `Parergon ${name}`, url, isPartOf: { "@id": WEBSITE["@id"] }, about: { "@id": SOFTWARE["@id"] } }, crumbs([["Parergon", SITE], [name, url]]), WEBSITE, SOFTWARE)}`, text: standIn({ showcase: showcaseText, studio: studioText, ask: askText, review: reviewText }[app]()) };
}

/* Files at the root of the site ----------------------------------------------------------------- */

/** The crawlers whose owners say what they are for. Named, so that a rule for one of them does not leave this file's in doubt. */
const CRAWLERS = ["Googlebot", "Bingbot", "OAI-SearchBot", "ChatGPT-User", "GPTBot", "Claude-SearchBot", "Claude-User", "ClaudeBot", "PerplexityBot", "Perplexity-User", "Google-Extended", "Applebot", "Applebot-Extended", "CCBot"];
const robots = () => `# Search engines, AI assistants and coding agents may read all of this site.
# A short guide for them: ${SITE}llms.txt

${CRAWLERS.map((c) => `User-agent: ${c}`).join("\n")}
Allow: /

User-agent: *
Allow: /

Sitemap: ${SITE}sitemap.xml
`;
const sitemap = () => `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[SITE, `${SITE}showcase/`, `${SITE}showcase/ask/`, `${SITE}showcase/review/`, `${SITE}studio/`, ...ALL.filter(listed).map((p) => urlOf(p.path))].map((u) => `  <url><loc>${u}</loc></url>`).join("\n")}
</urlset>
`;

const link = (p: Page) => `- [${p.path === "" ? "Introduction" : p.title}](${urlOf(p.path)}index.md): ${p.description}`;
const llms = () => `# Parergon

> ${SUMMARY}

${INSTALL}

- To draw a tool result, an API's answer or any plain JSON, use \`readResult(result)\` from \`@parergon/react/describe\`. Pass the \`data\` and \`descriptors\` it returns to \`<ParergonMessage message="" data={data} descriptors={descriptors} />\`, inside a \`ParergonProvider\`, and import \`@parergon/react/styles.css\` once. No descriptor has to be written, and no model is called.
- In a chat that exists already, keep its messages and draw only the tool results, with \`ToolAnswer\`: [the recipe \`your-chat\`](${urlOf("ai-sdk-tool-results")}index.md).
- In Next.js, call \`readResult\` in the server file and draw in a file that starts with \`"use client"\`: [an example](${urlOf("your-design-system")}index.md).
- To answer questions about rows without sending them to the model, use \`createDesk\` from \`@parergon/react/ask/server\` with your tools, and draw its answer with \`AskAnswer\` from \`@parergon/react/ask\`. The page "Questions about data" has the code.
- When a model plans the interface, it sends JSON that names components from a catalog. In charts, tables and KPIs, a figure is a pointer into your data, such as \`{ "path": "/revenue" }\`. A plan with a typed figure there is refused.
- Parergon does not call a model, and it does not check the figures a model writes in plain sentences.

${GROUPS.map((g) => `## ${g.title}\n\n${g.pages.map(link).join("\n")}`).join("\n\n")}

## Files for coding agents

- [Capabilities](${SITE}agents/capabilities.json): version, entry points, components, limits and error codes, as JSON
- [Components](${SITE}agents/components.json): every component with its props, rules and an example, as JSON
- [Recipes](${SITE}agents/recipes.json): integrations with their code, each run by a test, as JSON
- [Everything in one file](${SITE}llms-full.txt): all of the guides and reference pages above

## Optional

- [Showcase](${SITE}showcase/): recorded answers, drawn by the engine
- [Ask your data](${SITE}showcase/ask/): questions about three made-up results or JSON of your own
- [Review](${SITE}showcase/review/): many changes to issues that an assistant proposes, as one list to edit and sign
- [Studio](${SITE}studio/): an answer event by event, and a playground for each component
- [Source code](${REPO}): Apache-2.0
`;
const llmsFull = () => `# Parergon, all of the docs\n\n> ${SUMMARY}\n\n${INSTALL}\n\nThe pages for single components are left out. They are in ${SITE}agents/components.json.\n\n${ALL.filter((p) => !typeOf(p)).map((p) => `---\n\n${markdownOf(p.path)}`).join("\n")}`;

/* Files under /agents/ -------------------------------------------------------------------------- */

/** The list under a heading of the Status page, one item for each line. */
const listUnder = (heading: string) => {
  const text = textOf("status");
  const at = text.indexOf(`## ${heading}\n`);
  if (at < 0) throw new Error(`The Status page has no "${heading}"`);
  return text.slice(at).split("\n## ")[0]!.split("\n").filter((l) => l.startsWith("- ")).map((l) => plain(l.slice(2)));
};
const entries = (pkg: { name: string; exports: object }) => Object.keys(pkg.exports).filter((e) => e !== "./package.json").map((e) => pkg.name + e.slice(1));

export const components = () =>
  Object.fromEntries(
    TYPES.map((type) => {
      const { definition } = everything[type]!;
      return [type, { type, use: FIXTURES[type]!.use, role: definition.role ?? "layout", page: urlOf(componentPage(type).path), props: propRows(definition) ?? [], rules: Object.fromEntries(rulesOf(type)), example: JSON.parse(fixtureSpec(type, FIXTURES[type]!)) as unknown }];
    }),
  );

export const recipes = () => RECIPES.map((r) => ({ id: r.id, version: r.version, title: r.title, use: r.use, testedWith: { "@parergon/react": react.version, ...r.testedWith }, steps: r.steps, files: Object.fromEntries(r.files.map((f) => [f, `${sourceOf(`recipes/${r.id}/${f}`)}\n`])) }));

const capabilities = () => ({
  name: "Parergon",
  summary: SUMMARY,
  version: RELEASED,
  onNpm: true,
  install: INSTALL,
  license: react.license,
  repository: REPO,
  docs: urlOf(""),
  entryPoints: [...entries(core), ...entries(react)],
  worksToday: listUnder("Works today"),
  notThereYet: listUnder("Not there yet"),
  notTested: listUnder("Not tested yet"),
  components: Object.fromEntries(KINDS.map((k) => [k.label, k.types])),
  limits: DEFAULT_LIMITS,
  errors: CODES,
  recipes: RECIPES.map((r) => ({ id: r.id, version: r.version, title: r.title })),
  files: { llms: `${SITE}llms.txt`, everything: `${SITE}llms-full.txt`, components: `${SITE}agents/components.json`, recipes: `${SITE}agents/recipes.json`, errors: `${SITE}agents/errors.json` },
  mcp: { url: `${SITE}mcp`, transport: "streamable-http", tools: ["search_docs", "get_component", "validate_message", "get_recipe"] },
});

/** Each part of each guide, for a search that answers with the text itself. */
function sections() {
  return ALL.filter((p) => !typeOf(p)).flatMap((p) => {
    const [first, ...rest] = bodyText(p).split(/^## /m);
    const url = urlOf(p.path);
    return [{ page: p.title, section: "", url, text: `${p.description}\n\n${first!.trim()}`.trim() }, ...rest.map((part) => {
      const title = part.slice(0, part.indexOf("\n"));
      return { page: p.title, section: plain(title), url: `${url}#${slug(title)}`, text: part.slice(part.indexOf("\n")).trim() };
    })];
  });
}

/** Path from the root of the site, and what is in the file. */
export function machineFiles(): { readonly [path: string]: string } {
  const json = (value: unknown) => `${JSON.stringify(value, null, 1)}\n`;
  return {
    "robots.txt": robots(),
    "sitemap.xml": sitemap(),
    "llms.txt": llms(),
    "llms-full.txt": llmsFull(),
    "agents/capabilities.json": json(capabilities()),
    "agents/components.json": json(components()),
    "agents/recipes.json": json(recipes()),
    "agents/errors.json": json(CODES),
    "agents/docs.json": JSON.stringify(sections()),
    ...Object.fromEntries(RECIPES.flatMap((r) => r.files.map((f) => [`agents/recipes/${r.id}/${f}`, `${sourceOf(`recipes/${r.id}/${f}`)}\n`]))),
  };
}
