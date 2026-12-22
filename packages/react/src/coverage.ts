/**
 * Whether a figure covers what it seems to. A pipe leaves things out without a word: rows with no value, rows in
 * another currency, a month that was not recorded. The sum is right and the answer is not. Each rule here asks for
 * one of two things: a component that says what it left out, or a label that does.
 *
 * It looks at values and repeats none, but for the currencies and dates the plan itself names.
 */
import { isBinding, resolveProps, type ComponentNode, type DataAnnotations, type PipeOp, type Surface } from "@parergon/core";
import { isCurrency } from "./catalog/format.js";

type Row = Record<string, unknown>;
const isRecord = (v: unknown): v is Row => typeof v === "object" && v !== null && !Array.isArray(v);
const isNothing = (v: unknown) => v === null || v === undefined;
const CURRENCY = /currency(_?code)?$/i;

/** The currencies of some rows, when each says its own. */
export const heldIn = (rows: unknown): string[] => [...new Set((Array.isArray(rows) ? rows.filter(isRecord) : []).flatMap((r) => Object.entries(r).flatMap(([k, v]) => (CURRENCY.test(k) && typeof v === "string" && isCurrency(v.toUpperCase()) ? [v.toUpperCase()] : []))))];

/** Every field's words the app has vouched for, by the path a prompt names them by: "/orders/status". */
export type Words = readonly string[] | { readonly [path: string]: readonly string[] };
export const pathOf = (rows: string, field: string) => `${rows}/${field.replace(/~/g, "~0").replace(/\//g, "~1")}`;

type Filter = { readonly field: string; readonly [key: string]: unknown };
const asked = (f: Filter): unknown[] => [f["eq"], f["ne"], ...(Array.isArray(f["in"]) ? (f["in"] as unknown[]) : [])].filter((v) => !isNothing(v) && !isRecord(v));

/**
 * A value to filter by that no row holds. That is either none, or a word the data never uses, and the two look the
 * same on the page: "0 late" when late orders are called something else. Only the app can say which it is.
 */
export function unknownWords(rows: readonly Row[], path: string, filter: Filter, words: Words | undefined): string[] {
  const held = rows.map((r) => r[filter.field]).filter((v) => !isNothing(v));
  if (held.length === 0) return [];
  const all = words && !Array.isArray(words) ? (words as { readonly [path: string]: readonly string[] })[pathOf(path, filter.field)] : undefined;
  const name = JSON.stringify(filter.field);
  const numbers = held.every((v) => typeof v === "number");
  const word = [filter["gte"], filter["lte"]].find((v) => typeof v === "string");
  // Compared as text, every row would pass or none would: "goal" is a word here, and not the field of that name.
  if (numbers && word !== undefined) return [`${name} holds numbers, and ${JSON.stringify(word)} is text. ${rows.some((r) => Object.hasOwn(r, word as string)) ? "A pipe cannot compare one field with another: use a component that takes both, or show both without claiming which rows pass" : "Give a number"}`];
  return asked(filter).flatMap((v) => {
    if (held.includes(v as {}) || (typeof v === "string" && all?.includes(v))) return [];
    // True and false are all a switch can be, and a number may be one that did not come up.
    if (held.some((h) => typeof h === typeof v)) return typeof v !== "string" ? [] : [all ? `${name} is never ${JSON.stringify(v)}` : `no ${name} is ${JSON.stringify(v)}, and nothing says it could be. Filtered by it, the answer would be "none" whether or not that is so. Use a word you were given, show the rows or group by ${name}, or say in "text" what the data does not tell`];
    return [`${name} does not hold ${typeof v === "string" ? "text" : typeof v === "number" ? "numbers" : "true or false"}, so ${JSON.stringify(v)} matches nothing`];
  });
}

const DATED = /^\d{4}-\d\d/;
/** The first and last of a field's dates, when every one is a date. */
function spanOf(rows: readonly Row[], field: string): readonly [string, string] | undefined {
  const held = rows.map((r) => r[field]).filter((v) => !isNothing(v));
  if (held.length === 0 || !held.every((v): v is string => typeof v === "string" && DATED.test(v))) return undefined;
  const sorted = [...held].sort();
  return [sorted[0]!, sorted[sorted.length - 1]!];
}

/** Dates to filter by that lie wholly before the first row or after the last: "none" again, when it is "not recorded". */
export function beyond(rows: readonly Row[], filter: Filter): string[] {
  const years = rows.map((r) => r[filter.field]).filter((v): v is number => typeof v === "number");
  const year = filter["eq"];
  if (/year$/i.test(filter.field) && typeof year === "number" && years.length > 0 && !years.includes(year)) return [`no row's ${JSON.stringify(filter.field)} is ${year}, which is not the same as none that year. Say in "text" that it is not recorded`];
  const span = spanOf(rows, filter.field);
  if (!span) return [];
  const [first, last] = span;
  const out = [
    ...[filter["gte"]].filter((v) => typeof v === "string" && DATED.test(v) && v > last),
    ...[filter["lte"]].filter((v) => typeof v === "string" && DATED.test(v) && v < first && !first.startsWith(v)),
  ];
  return out.map((v) => `no row's ${JSON.stringify(filter.field)} is as ${v === filter["gte"] ? "late" : "early"} as ${JSON.stringify(v)}. The rows do not reach that far, which is not the same as none. Say in "text" that it is not recorded`);
}

const DAY = 86_400_000;
/** More than a month short at either end: a year asked for, and half of one there. */
function partOf(rows: readonly Row[], filter: Filter): boolean {
  const span = spanOf(rows, filter.field);
  const [from, to] = [filter["gte"], filter["lte"]].map((v) => (typeof v === "string" && DATED.test(v) ? Date.parse(v) : undefined));
  if (!span) return false;
  const [first, last] = span.map((v) => Date.parse(v.slice(0, 10))) as [number, number];
  return (from !== undefined && first - from > 31 * DAY) || (to !== undefined && to - last > 31 * DAY);
}

/** A month or a quarter beside the year means that less than the year is claimed. */
const PERIOD = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b|\b[qh][1-4]\b|quarter|half|week/i;
/** "2026 revenue", over rows that hold half of 2026. No filter is needed to say that. */
function shortOfYear(rows: readonly Row[], says: string): boolean {
  const years = [...new Set(says.match(/\b(19|20)\d\d\b/g))];
  if (years.length !== 1 || PERIOD.test(says)) return false;
  const dated = Object.keys(rows[0] ?? {}).filter((field) => rows.every((r) => typeof r[field] === "string" && DATED.test(r[field] as string)));
  return dated.length === 1 && partOf(rows, { field: dated[0]!, gte: `${years[0]}-01-01`, lte: `${years[0]}-12-31` } as Filter);
}

/** A figure that is already a share or an average of something, so that its rows do not weigh the same. */
const RATE = /(^|[_\s-])(rate|ratio|percent|percentage|pct|share|margin)$|[a-z](Rate|Ratio|Percent|Percentage|Pct|Share|Margin)$|^(avg|average|mean|median)[_\s-]|^(avg|average|mean|median)[A-Z]/;
const isRate = (field: unknown, unit: unknown) => unit === "%" || unit === "ratio" || (typeof field === "string" && RATE.test(field));
/** A share of one whole can be added up. Other rates cannot: three of 5% are not 15% of anything. */
const WHOLE = /(share|of_?total|contribution)$/i;
/** Components that add their rows up, or show them as parts of one thing. */
const ADDS = ["Total", "DonutChart", "Mix", "Pareto", "Waterfall"];
/** A label that owns up to there being more than it counts. */
const PART = /\b(so far|to date|recorded|known|reported|partial|incomplete|available)\b/i;
/** A label that says each rate counted alike. */
const ALIKE = /\b(unweighted|simple average|simple mean)\b|\b(average|mean) of .*\baverages\b/i;
const RATES = /\b(average|mean) of .*\b(rates|ratios|percentages|percents|shares|margins)\b/i;
const AVERAGED = /^(avg|average|mean|median)([_\s-]|[A-Z])/;
/** Average order values are not "daily rates": the label has to name what was averaged. */
const saysAlike = (field: string, says: string) => ALIKE.test(says) || (!AVERAGED.test(field) && RATES.test(says));
const NUMBERS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

const TITLES = ["label", "title", "caption", "firstLabel", "secondLabel"];
/** What the reader is told a part is: its own titles, and those of whatever it stands in. */
function calledOf(surface: Surface): (id: string) => string {
  const parent = new Map(Object.values(surface.nodes).flatMap((n) => (n.children ?? []).map((c) => [c, n.id] as const)));
  return (id) => {
    const said: string[] = [];
    for (let at: string | undefined = id, n = 0; at !== undefined && n < 50; at = parent.get(at), n++) for (const p of TITLES) if (typeof surface.nodes[at]?.props[p] === "string") said.push(surface.nodes[at]!.props[p] as string);
    return said.join(" ");
  };
}

/** Every bound list in some props, with where it is. */
function bound(props: unknown, at = ""): { readonly at: string; readonly path: string; readonly pipe: readonly PipeOp[] }[] {
  if (isBinding(props)) return [{ at: at.slice(1), path: props.path, pipe: props.pipe ?? [] }];
  return typeof props === "object" && props !== null ? Object.entries(props).flatMap(([k, v]) => bound(v, `${at}/${k}`)) : [];
}

export interface Covering {
  readonly surface: Surface;
  readonly data: unknown;
  readonly annotations: DataAnnotations | undefined;
  /** Whether the catalog has a component, so that none is named that cannot be used. */
  readonly has: (type: string) => boolean;
}

/** Checks each part of a surface. Made once for the surface, as a currency left out in one part may be in the next. */
export function coverage({ surface, data, annotations, has }: Covering): (node: ComponentNode) => string[] {
  const called = calledOf(surface);
  const rowsAt = (path: string, pipe: readonly PipeOp[] = []): Row[] => {
    const { rows } = resolveProps({ rows: pipe.length > 0 ? { path, pipe } : { path } }, data, annotations).props;
    return Array.isArray(rows) ? rows.filter(isRecord) : [];
  };
  /** The currencies a list is cut down to, when a filter on the currency did it. */
  const kept = (path: string, pipe: readonly PipeOp[]) => {
    const cut = pipe.filter((op) => "filter" in op && CURRENCY.test(op.filter.field));
    const all = cut.length > 0 ? heldIn(rowsAt(path)) : [];
    const some = all.length > 1 ? heldIn(rowsAt(path, cut)) : all;
    return some.length < all.length ? { all, some } : undefined;
  };
  const shown = new Map<string, Set<string>>();
  for (const node of Object.values(surface.nodes)) {
    for (const { path, pipe } of bound(node.props)) {
      const cut = kept(path, pipe);
      if (cut) shown.set(path, new Set([...(shown.get(path) ?? []), ...cut.some]));
    }
  }

  return (node) => {
    const out: string[] = [];
    const says = called(node.id);
    const { props } = node;
    // The unit of one figure divided by another is the result's, and says nothing of the two.
    const unitOf = node.type === "Derived" ? undefined : props["unit"];
    for (const { at, path, pipe } of bound(props)) {
      const cut = kept(path, pipe);
      const left = cut?.all.filter((c) => !shown.get(path)!.has(c)) ?? [];
      if (cut && left.length > 0 && !cut.some.every((c) => calledIn(c).test(says))) out.push(`${at}: these are only the rows in ${cut.some.join(" and ")}, and there are others. Show each currency, or say ${cut.some.join(" and ")} in the title or label`);

      const last = pipe.at(-1);
      if (!last || !("sum" in last || "avg" in last || "count" in last || "min" in last || "max" in last)) continue;
      const before = pipe.slice(0, -1);
      if ((before.some((op) => "filter" in op && partOf(rowsAt(path), op.filter as Filter)) || (("sum" in last || "count" in last) && shortOfYear(rowsAt(path), says))) && !PART.test(says)) out.push(`${at}: the rows do not cover all of the time asked for. Say so in the label: "so far", "to date" or "recorded"`);
      if ("sum" in last && isRate(last.sum, unitOf) && !WHOLE.test(last.sum)) out.push(`${at}: ${summed(JSON.stringify(last.sum), has("Derived"))}`);
      const limit = before.reduce((n, op) => ("limit" in op ? Math.min(n, op.limit) : n), Infinity);
      if (limit > 1 && rowsAt(path, before.slice(0, before.findIndex((op) => "limit" in op))).length > limit && !new RegExp(`\\b(${limit}${NUMBERS[limit] ? `|${NUMBERS[limit]}` : ""})\\b`, "i").test(says)) out.push(`${at}: this covers only ${limit} of the rows. Say ${limit} in the label`);

      const field = "sum" in last ? last.sum : "avg" in last ? last.avg : undefined;
      if (field === undefined) continue;
      const rows = rowsAt(path, before);
      const empty = rows.some((r) => typeof r[field] !== "number");
      const name = JSON.stringify(field);
      const chosen = "avg" in last && before.some((op) => "filter" in op && op.filter.field === field && op.filter.ne === null);
      if (empty && !chosen && !PART.test(says)) {
        out.push("sum" in last
          ? `${at}: some of these rows have no ${name}, so the sum would be short and not say so. ${has("Total") ? "Use Total, which counts what is left out, or call it" : "Call it"} "recorded" or "so far" in the label`
          : `${at}: some of these rows have no ${name}. To average those that have, filter with { "field": ${name}, "ne": null }, and say "recorded" in the label`);
      }
      if ("avg" in last && rows.length > 1 && isRate(field, unitOf) && !saysAlike(field, says)) out.push(`${at}: ${alike(name, has("Derived"))}`);
    }
    if (((node.type === "Groups" && props["how"] === "sum") || ADDS.includes(node.type)) && isRate(props["value"], props["unit"]) && !WHOLE.test(String(props["value"]))) out.push(`value: ${summed(JSON.stringify(props["value"]), has("Derived"))}`);
    if (node.type === "Variance") for (const p of ["before", "after"]) if (isRate(props[p], props["unit"]) && !WHOLE.test(String(props[p]))) out.push(`${p}: ${summed(JSON.stringify(props[p]), has("Derived"))}`);
    if (node.type === "Groups" && props["how"] === "avg" && isRate(props["value"], props["unit"]) && !saysAlike(String(props["value"]), says)) out.push(`value: ${alike(JSON.stringify(props["value"]), false)}`);
    return out;
  };
}

/** A currency by its code, or by whose it is: "CAD", or "Canadian" as in "Canadian loads". */
const calledIn = (code: string): RegExp => {
  const whose = /^[A-Z]{3}$/i.test(code) ? new Intl.DisplayNames("en", { type: "currency" }).of(code)?.split(" ")[0] : undefined;
  return new RegExp(`\\b(${[code, whose ?? code].map((w) => w.replace(/[^\w ]/g, "\\$&")).join("|")})\\b`, "i");
};
const summed = (name: string, derived: boolean) => `${name} is a rate or an average, and adding those up means nothing. ${derived ? "Divide one total by the other with Derived, or show" : "Show"} the rows`;
const alike = (name: string, derived: boolean) => `an average of ${name} counts a small row as much as a large one. ${derived ? "With both counts in the data, divide one total by the other with Derived. If not, call" : "Call"} it "unweighted" in the title or label`;
