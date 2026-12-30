/** What the docs say, before it is drawn: the pages, their text, and the tables that are read from the code. */
import { DEFAULT_LIMITS } from "@parergon/core";
import { defaultCatalog } from "@parergon/react";
import { agentCatalog, agentPacks } from "@parergon/react/agents";
import { extraCatalog } from "@parergon/react/extras";
import { businessCatalog, packs } from "@parergon/react/packs";
import { FIXTURES } from "../../studio/src/catalog-fixtures";
import { childrenLabel, list, propRows } from "../../studio/src/contract";
import { everything, GROUPS as KINDS } from "../../studio/src/everything";
import { CODES } from "./codes";
import { RECIPES } from "./recipes";
import { asOf } from "./released";
import { PAGES, SITE, type Page } from "./site";

const texts = import.meta.glob<string>("./pages/**/*.md", { eager: true, query: "?raw", import: "default" });
const sources = import.meta.glob<string>(["./examples/*", "./recipes/*/*.{ts,tsx}"], { eager: true, query: "?raw", import: "default" });

export const TYPES = KINDS.flatMap((k) => k.types);
export const componentPage = (type: string): Page => ({ path: `components/${type.toLowerCase()}`, title: type, description: FIXTURES[type]!.use });
/** Every page there is, in reading order. */
export const ALL: readonly Page[] = PAGES.flatMap((p) => (p.path === "components" ? [p, ...TYPES.map(componentPage)] : [p]));

const COUNTS: { readonly [name: string]: object } = { count: defaultCatalog, extras: extraCatalog, agents: agentCatalog, cards: businessCatalog, packs };

/** A page's Markdown, with the counts and the version on npm filled in. */
export function textOf(path: string): string {
  const text = texts[`./pages/${path || "index"}.md`];
  if (text === undefined) throw new Error(`No text for /${path}`);
  return asOf(text.replace(/\r/g, "")).replace(/\{\{(\w+)\}\}/g, (whole, name: string) => (COUNTS[name] ? String(Object.keys(COUNTS[name]).length) : whole));
}

/** An example by its file name, or a file of a recipe as "recipes/<id>/<file>". */
export function sourceOf(file: string): string {
  const code = sources[file.startsWith("recipes/") ? `./${file}` : `./examples/${file}`];
  if (code === undefined) throw new Error(`No example ${file}`);
  return code.replace(/\r/g, "").trimEnd();
}

/** Its cells are Markdown, so the page and its Markdown version say the same. */
export interface Table {
  readonly label: string;
  readonly head: readonly string[];
  readonly rows: readonly (readonly string[])[];
}

const code = (text: string) => `\`${text}\``;
const cards = (types: readonly string[]) => types.map((t) => `[${t}](/components/${t.toLowerCase()})`).join(", ");
/** KB of compressed JavaScript on top of the default catalog, measured on 17 Dec 2026, after the review. */
const AGENT_SIZES: { readonly [K in keyof typeof agentPacks]: string } = { research: "7.0 KB", work: "7.6 KB", approvals: "7.9 KB", automations: "8.4 KB", memory: "5.5 KB", files: "4.3 KB" };

const TABLES: { readonly [name: string]: () => Table } = {
  packs: () => ({ label: "Packs", head: ["Pack", "For", "Its own cards"], rows: Object.entries(packs).map(([name, p]) => [code(`packs.${name}`), p.about, cards(p.own)]) }),
  agents: () => ({ label: "Agent packs", head: ["Pack", "For", "Its own cards", "Adds"], rows: Object.entries(agentPacks).map(([name, p]) => [code(`agentPacks.${name}`), p.about, cards(p.own), AGENT_SIZES[name as keyof typeof agentPacks]]) }),
  limits: () => ({ label: "Limits", head: ["Limit", "Default"], rows: Object.entries(DEFAULT_LIMITS).map(([k, v]) => [code(k), (v as number).toLocaleString("en-US")]) }),
  recipes: () => ({ label: "Recipes", head: ["Recipe", "Version", "Use it when", "Files"], rows: RECIPES.map((r) => [`**${r.title}** ${code(r.id)}`, r.version, r.use, r.files.map((f) => `[${f}](${SITE}agents/recipes/${r.id}/${f})`).join(", ")]) }),
  codes: () => ({ label: "Error codes", head: ["Code", "What it means", "What to do"], rows: Object.entries(CODES).map(([k, c]) => [code(k), c.means, c.fix]) }),
};
export const tableOf = (name: string): Table | undefined => (Object.hasOwn(TABLES, name) ? TABLES[name]!() : undefined);

const VALUE = { must: "**Only from your data**", may: "Written, or from your data" };
export const propTable = (type: string): Table => ({
  label: "Props",
  head: ["Prop", "Type", "Needed", "Value"],
  rows: (propRows(everything[type]!.definition) ?? []).map((r) => [code(r.name), code(r.type), r.required ? "Yes" : "No", r.binding ? VALUE[r.binding] : "Written"]),
});

export function rulesOf(type: string): readonly (readonly [string, string])[] {
  const { definition } = everything[type]!;
  const rules: [string, string | undefined][] = [
    ["Children", childrenLabel(definition)],
    ["Links checked in", list(definition.urlProps)],
    ["Calls your actions from", list(definition.actionProps)],
    ["Name for screen readers (not checked)", definition.a11y?.nameProp ? `From ${definition.a11y.nameProp}` : undefined],
    ["Text alternative", definition.a11y?.requiresTextAlternative ? "Required" : undefined],
  ];
  return rules.filter((r): r is [string, string] => Boolean(r[1]));
}
