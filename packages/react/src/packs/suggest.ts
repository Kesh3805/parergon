/**
 * Finished cards for the data there is. Nothing here is a model: the same data always gives the same list.
 * A model then has only to choose from it, or an app can show the first.
 */
import { formatDate, isYearField } from "../catalog/format.js";
import { words } from "../statement.js";
import type { Catalog } from "../types.js";
import { blueprintOf, currencyOf, read, score, tells, type Spec } from "./card.js";

export interface Suggestion {
  /** Short enough for a model to answer with. */
  readonly id: string;
  readonly type: string;
  /** What it would show, in words, for a model or a person choosing. */
  readonly shows: string;
  /** Ready to place: its props are paths into the data, and no figure is copied. */
  readonly node: { readonly type: string; readonly props: { readonly [key: string]: unknown } };
}
type Draft = Omit<Suggestion, "id"> & { readonly rank: number };
type Row = Record<string, unknown>;

const MAX_DEPTH = 4;
const MAX_PLACES = 200;
const SAMPLE = 50;
const isRow = (v: unknown): v is Row => typeof v === "object" && v !== null && !Array.isArray(v);
const step = (key: string) => key.replace(/~/g, "~0").replace(/\//g, "~1");
const title = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const plain = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, "").replace(/s$/, "");

/** Every record and list of records in the data, with its path. */
function places(data: unknown): { path: string; name: string; value: Row | readonly Row[] }[] {
  const out: { path: string; name: string; value: Row | readonly Row[] }[] = [];
  const walk = (v: unknown, path: string, name: string, depth: number) => {
    if (depth > MAX_DEPTH || out.length >= MAX_PLACES) return;
    if (Array.isArray(v)) {
      const rows = v.filter(isRow);
      if (rows.length > 0 && rows.length === v.length) out.push({ path, name, value: rows });
      return;
    }
    if (!isRow(v)) return;
    out.push({ path, name, value: v });
    for (const [k, inner] of Object.entries(v)) walk(inner, `${path}/${step(k)}`, k, depth + 1);
  };
  walk(data, "", "", 0);
  return out;
}

/** How much of a record a card would show, and how surely: a field under the card's own name counts for more. */
function match(row: Row, spec: Spec): number {
  const found = score(row, spec);
  const size = Object.keys(row).length;
  if (found === 0 || size === 0 || (found < 2 && size > 1)) return 0;
  const own = read(row, Object.fromEntries(Object.entries(spec).map(([k, f]) => [k, { is: f.is, needed: f.needed ?? false }])));
  const sure = Object.values(own).filter((v) => v !== undefined).length;
  const covered = found / size;
  // The unit a price is in belongs to the card too, though it is not a field of its own.
  return covered < 0.5 && found < 4 ? 0 : covered + sure / (2 * found) + Math.min(found, 8) / 8;
}

/** The kinds of field that rows have in common, for the general charts. */
function kinds(rows: readonly Row[]) {
  const sample = rows.slice(0, SAMPLE);
  const keys = [...new Set(sample.flatMap((r) => Object.keys(r)))];
  const all = (test: (v: unknown) => boolean) => keys.filter((k) => sample.some((r) => r[k] != null) && sample.every((r) => r[k] === null || r[k] === undefined || test(r[k])));
  const figures = all((v) => typeof v === "number");
  const years = figures.filter((k) => isYearField(k) && new Set(sample.map((r) => r[k])).size === sample.length);
  const dates = [...all((v) => formatDate(v) !== undefined), ...years];
  // A number that names something is not a measure of it: "paid" is, "orderId" and "order_number" are not.
  const naming = (k: string) => /(^|[_-])id$|[a-z0-9]I[dD]$/.test(k) || /(number|code|zip|phone|sku)$/i.test(k) || isYearField(k);
  return { dates, numbers: figures.filter((k) => !naming(k)), names: all((v) => typeof v === "string").filter((k) => !dates.includes(k) && new Set(sample.map((r) => r[k])).size === sample.length) };
}

function charts(path: string, name: string, rows: readonly Row[]): Draft[] {
  const { dates, numbers, names } = kinds(rows);
  const [date, label] = [dates[0], names[0]];
  const data = { path };
  const out: Draft[] = [];
  const add = (type: string, rank: number, shows: string, props: object) => out.push({ type, rank, shows, node: { type, props: { ...props } } });
  const by = (a: string, b: string) => `${title(words(a))} by ${words(b)}`;
  // Each of the first few measures gets its own, the first one before the others.
  // Bars and ranks over several currencies would set 500 dollars below 90,000 yen.
  const one = new Set(rows.map((r) => currencyOf(r))).size < 2;
  (one ? numbers.slice(0, 3) : []).forEach((number, i) => {
  const less = i * 0.25;
  if (date && rows.length >= 3) add("LineChart", 1.5 - less, `${by(number, date)}, as a line`, { title: by(number, date), data, x: date, y: [number] });
  if (date && rows.length >= 14 && rows.every((r) => String(r[date]).length === 10)) add("Calendar", 1.3 - less, `${by(number, date)}, as a calendar`, { title: by(number, date), data, date, value: number });
  if (label && rows.length >= 2 && rows.length <= 12) add("BarChart", 1.4 - less, `${by(number, label)}, as bars`, { title: by(number, label), data, x: label, y: [number] });
  if (label && rows.length >= 2) add("Ranking", 1.35 - less, `${by(number, label)}, highest first`, { title: by(number, label), data, label, value: number });
  });
  const columns = [...new Set(rows.slice(0, SAMPLE).flatMap((r) => Object.keys(r)))].filter((k) => rows.slice(0, SAMPLE).every((r) => !isRow(r[k]) && !Array.isArray(r[k])));
  if (columns.length > 1) add("Table", 0.6, `All of ${words(name) || "the rows"}, as a table`, { caption: title(words(name) || "All rows"), rows: data, columns: columns.slice(0, 8).map((key) => ({ key, label: title(words(key)) })) });
  return out;
}

/** The cards that would show this data well, best first. Only those in `catalog` are offered. */
export function suggest(data: unknown, catalog: Catalog, limit = 8): Suggestion[] {
  const drafts: Draft[] = [];
  for (const { path, name, value } of places(data)) {
    const rows = Array.isArray(value) ? (value as readonly Row[]) : undefined;
    for (const [type, entry] of Object.entries(catalog)) {
      const plan = blueprintOf(entry);
      if (!plan || plan.many !== (rows !== undefined)) continue;
      const ranks = rows ? rows.slice(0, SAMPLE).map((r) => match(r, plan.spec)) : [match(value as Row, plan.spec)];
      if (ranks.some((n) => n === 0)) continue;
      const named = plain(name) === plain(type) ? 1 : 0;
      // A name and a value are in almost every record, and say nothing about which card it wants.
      if (!named && !(rows ?? [value as Row]).slice(0, SAMPLE).some((r) => tells(r, plan.spec))) continue;
      drafts.push({ type, rank: Math.min(...ranks) + named + 0.2, shows: `${words(name) || "it"}, as ${/^[AEIOU](?!se)/.test(type) ? "an" : "a"} ${words(type)}`, node: { type, props: { data: { path } } } });
    }
    if (rows) drafts.push(...charts(path, name, rows).filter((d) => Object.hasOwn(catalog, d.type)));
  }
  return drafts
    .map((d, i) => ({ d, i }))
    .sort((a, b) => b.d.rank - a.d.rank || a.i - b.i)
    .slice(0, limit)
    .map(({ d: { type, shows, node } }, i) => ({ id: String(i + 1), type, shows, node }));
}

/** One surface from the suggestions that were chosen, in the order given: what a model would have sent. */
export function compose(id: string, chosen: readonly Pick<Suggestion, "node">[]) {
  const ids = chosen.map((_, i) => `c${i + 1}`);
  return {
    id,
    revision: 0,
    rootId: "root",
    nodes: { root: { id: "root", type: "Stack", props: { gap: "md" }, children: ids }, ...Object.fromEntries(chosen.map((c, i) => [ids[i]!, { id: ids[i]!, ...c.node }])) },
  };
}
