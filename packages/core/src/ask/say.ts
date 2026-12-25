/** An answer in words, written from the figures that were worked out. Nothing in it comes from a model. */
import { formatNumber, formatPoint, humanize } from "../catalog/format.js";
import type { Ask, Condition, End, Figure, Having } from "./ask.js";
import { labelOf, whenOf, worked, type Found, type Item } from "./run.js";
import type { Column, Sheet } from "./sheet.js";
import { around, daysIn, shift, type Span } from "./time.js";

/** A label as it stands inside a sentence. Letters that stand for words keep their size: "MRR". */
export const lower = (label: string): string => (/^\p{Lu}(?!\p{Lu})/u.test(label) ? label[0]!.toLowerCase() + label.slice(1) : label);
const listed = (names: readonly string[], most = 3): string => (names.length > most ? `${names.slice(0, most).join(", ")} and ${names.length - most} more` : names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/** Seconds are read as minutes or hours, and a part of a whole as a percentage. One size for all figures of an answer. */
export function sized(unit: string | undefined, values: readonly (number | null | undefined)[]): { readonly unit?: string; readonly by: number } {
  const most = Math.max(0, ...values.map((v) => Math.abs(v ?? 0)));
  if (unit === "s") return most >= 7200 ? { unit: "h", by: 1 / 3600 } : most >= 120 ? { unit: "min", by: 1 / 60 } : { unit: "s", by: 1 };
  // Hundredths are how a database keeps money, and not how it is read.
  if (unit?.endsWith("/100")) return unit === "/100" ? { by: 0.01 } : { unit: unit.slice(0, -4), by: 0.01 };
  // 4.2 dollars of sales for each one of cost is not 420%.
  if (unit === "ratio" && most > 1) return { by: 1 };
  return unit ? { unit, by: 1 } : { by: 1 };
}

/**
 * A figure at the size it is read in. One that was divided goes on for as long as it was worked out to, and is cut to
 * what a person reads; one that was added up or found in the data keeps every digit.
 */
export function fitted(v: number, size: { readonly unit?: string; readonly by: number }, ask: Ask): number {
  const n = Number((v * size.by).toPrecision(12));
  const divided = ask.how === "avg" || ask.how === "median" || (typeof ask.of === "object" && "over" in ask.of) || size.by === 1 / 3600 || size.by === 1 / 60;
  if (!divided) return n;
  const whole = size.unit === "ratio" ? n * 100 : n;
  const cut = Math.abs(whole) >= 1 ? Math.round(whole * 100) / 100 : Number(whole.toPrecision(3));
  return size.unit === "ratio" ? Number((cut / 100).toPrecision(12)) : cut;
}

export function figureLabel(of: Figure | undefined, sheet: Sheet): string {
  if (of === undefined) return sheet.label;
  if (typeof of === "string") return (sheet.columns.find((c) => c.key === of)?.label ?? humanize(of)).replace(/ (cents|usd|eur|gbp|pct)$/i, "");
  const made = worked(of, sheet);
  return "stop" in made ? "Figure" : made.sheet.columns.at(-1)!.label.replace(/ (cents|usd|eur|gbp)\b/gi, "");
}
export const unitOf = (of: Figure | undefined, sheet: Sheet): string | undefined => {
  if (of === undefined) return undefined;
  if (typeof of === "string") return sheet.columns.find((c) => c.key === of)?.unit;
  const made = worked(of, sheet);
  return "stop" in made ? undefined : made.sheet.columns.at(-1)!.unit;
};

/** A stretch of time as people say it: "April 2026", "Q2 2026", "3 to 9 March". */
export function sayTime(span: Span): string {
  if (span.from === "0001-01-01") return `up to ${formatPoint(span.to)}`;
  if (span.to === "9999-12-31") return `since ${formatPoint(span.from)}`;
  if (span.from === span.to) return formatPoint(span.from);
  for (const g of ["month", "quarter", "year"] as const) {
    const a = around(g, span.from);
    if (a.from === span.from && a.to === span.to) return formatPoint(labelOf(g, a));
  }
  return `${formatPoint(span.from)} to ${formatPoint(span.to)}`;
}
const sayEnd = (e: End, sheet: Sheet): string => ("key" in e ? (sheet.columns.find((c) => c.key === e.key)?.label ?? humanize(e.key)) : sayTime(e.span));
const sayValue = (v: unknown, column: Column | undefined): string => (v === null ? "missing" : column?.role === "time" ? (whenOf(v) ? sayTime(whenOf(v)!) : String(v)) : typeof v === "boolean" ? (v ? "yes" : "no") : String(v));

const LIMITS = [["above", "over"], ["below", "under"], ["atLeast", "at least"], ["atMost", "at most"]] as const;
const sayLimits = (c: Condition | Having, unit: string | undefined, times = 1): string => LIMITS.flatMap(([k, w]) => (c[k] === undefined ? [] : [`${w} ${formatNumber(Number((c[k] * times).toPrecision(12)), unit)}`])).join(" and ");

/** One condition as a few words: "Platform only", "without Marketing", "paid over $100". */
export function sayCondition(c: Condition, sheet: Sheet): string {
  const column = typeof c.field === "string" ? sheet.columns.find((x) => x.key === c.field) : undefined;
  const label = figureLabel(c.field, sheet);
  if (c.is && column?.role === "time") return listed(c.is.map((v) => sayValue(v, column)));
  if (c.is) return column?.role === "flag" ? `${label}: ${c.is.map((v) => sayValue(v, column)).join(", ")}` : c.is.includes(null) ? `no ${lower(label)}` : `${listed(c.is.map((v) => sayValue(v, column)))} only`;
  if (c.not) return c.not.every((v) => v === null) ? `has ${lower(label)}` : `without ${listed(c.not.map((v) => sayValue(v, column)))}`;
  if (c.during) return sayTime(c.during);
  if (c.outside) return `not ${sayTime(c.outside)}`;
  if (c.than) return `${lower(label)} ${c.than.is === "same" ? "equal to" : `${c.than.is} than`} ${lower(figureLabel(c.than.field, sheet))}`;
  const size = sized(unitOf(c.field, sheet), LIMITS.map(([k]) => c[k]));
  return `${lower(label)} ${sayLimits(c, size.unit, size.by)}`;
}
export function sayHaving(h: Having, unit: string | undefined, rows = "rows"): string {
  const size = sized(unit, LIMITS.map(([k]) => h[k]));
  if (h.on === "change" && h.above === 0) return "went up";
  if (h.on === "change" && h.below === 0) return "went down";
  return h.on === "percent" ? `changed ${sayLimits(h, "%")}` : h.on === "count" ? `${sayLimits(h, undefined)} ${rows}` : `${h.on === "change" ? "changed " : h.on === "before" ? "was " : ""}${sayLimits(h, size.unit, size.by)}`;
}

/** "April 2026, without Platform" */
export const sayWhere = (ask: Ask, sheet: Sheet): string => (ask.where ?? []).map((c) => sayCondition(c, sheet)).join(", ");

const HOW = { sum: "Total", avg: "Average", median: "Median", min: "Lowest", max: "Highest", count: "Number of", distinct: "Different" } as const;
const plural = (w: string) => (/s$/.test(w) ? w : /[^aeiou]y$/.test(w) ? `${w.slice(0, -1)}ies` : `${w}s`);
const one = (w: string) => (/[^aeiou]ies$/.test(w) ? `${w.slice(0, -3)}y` : /[^s]s$/.test(w) ? w.slice(0, -1) : w);
/** The figure's name: the question's own word for it, or else the field's. */
export const labelIn = (ask: Ask, sheet: Sheet): string => (ask.called && ask.how !== "count" ? ask.called[0]!.toUpperCase() + ask.called.slice(1) : figureLabel(ask.of, sheet));
export const rowsIn = (ask: Ask, sheet: Sheet): string => (ask.called && ask.how === "count" ? ask.called.replace(/^(number|count) of /i, "") : lower(sheet.label === "Results" ? "rows" : sheet.label));
export function title(ask: Ask, sheet: Sheet): string {
  const by = ask.by ? sheet.columns.find((c) => c.key === ask.by) : undefined;
  const label = labelIn(ask, sheet);
  const rows = rowsIn(ask, sheet);
  const over = typeof ask.of === "object" && "over" in ask.of;
  const what = ask.tally ? `Number of ${plural(lower(by?.label ?? "row"))}` : ask.how === "count" ? `Number of ${rows}` : over ? label : ask.how === "sum" ? label : `${HOW[ask.how]} ${lower(label)}`;
  const said = (e: End) => ("key" in e ? lower(sayEnd(e, sheet)) : sayEnd(e, sheet));
  const base = ask.want === "rows" ? (sheet.label === "Results" ? "Rows" : sheet.label) : ask.want === "change" && ask.from && ask.to ? `${"key" in ask.to ? "Change" : `${what}, change`} from ${said(ask.from)} to ${said(ask.to)}` : what;
  const each = ask.tally ? undefined : (ask.grain ?? (by && lower(by.label)));
  // "By merged at" is no way to say it.
  if (by?.role === "time" && !ask.grain && ask.want !== "rows" && !/\b(day|date|week|month|quarter|year|hour)$/i.test(by.label)) return `${base} over time`;
  return `${base}${each && ask.want !== "rows" ? ` by ${each}` : ""}`;
}

const nameOf = (i: Item): string => formatPoint(i.name);
/** "in Oct 2026", "on Oct 3, 2026" */
const when = (i: Item): string => `${whenOf(i.name)?.grain === "day" ? "on" : "in"} ${nameOf(i)}`;
/** The answer first, then what it is made of, then what is not known. */
export function sayAnswer(ask: Ask, sheet: Sheet, found: Found): string {
  const counting = ask.how === "count" || ask.how === "distinct";
  const size = sized(found.unit, [...(found.items?.map((i) => i.value) ?? []), ...(found.items?.length ? [] : [found.value])]);
  const say = (v: number, unit = size.unit) => formatNumber(fitted(v, size, ask), unit);
  const where = sayWhere(ask, sheet);
  const scope = where ? ` (${where})` : "";
  const what = title({ ...ask, by: undefined, grain: undefined } as unknown as Ask, sheet);
  const items = found.items ?? [];
  const known = items.filter((i) => i.value !== null);
  const rows = rowsIn(ask, sheet);
  const ends = [ask.from, ask.to].flatMap((e) => (e && "span" in e ? [{ said: e.said, name: sayTime(e.span) }] : []));
  const gaps = found.unknown.length ? ` ${listed(found.unknown.map((u) => formatPoint(u)))} ${found.unknown.length === 1 ? "has" : "have"} no figure${found.value === null ? ", so the total is not known" : ""}.` : "";
  const partial = sheet.partial ? ` These are the ${sheet.rows.length} ${rows} that came. There are more.` : "";
  const cut = (found.short ?? []).map((s) => {
    const value = ask.want === "trend" ? items.find((i) => i.name === s.name)?.value : undefined;
    const span = whenOf(s.name);
    const name = span ? sayTime(span) : (ends.find((e) => e.said === s.name)?.name ?? String(s.name));
    return ` ${name} counts only ${s.since ? `from ${formatPoint(s.since)}` : ""}${s.since && s.until ? " " : ""}${s.until ? `up to ${formatPoint(s.until)}` : ""}${value == null ? "" : `: ${say(value)}`}.`;
  }).join("");
  const end = (s: string) => `${s}${cut}${gaps}${partial}`;
  const moved = (v: number) => (v > 0 ? "up" : v < 0 ? "down" : "unchanged");
  const percent = (i: { before?: number | null; value?: number | null }) => (i.before && i.value ? ` (${i.value > 0 ? "+" : ""}${formatNumber(Math.round((i.value / Math.abs(i.before)) * 1000) / 10, "%")})` : "");

  if (ask.tally) return end(found.value === null || found.value === undefined ? `${what}${scope} cannot be counted.` : `${found.value === 0 ? "None" : formatNumber(found.value)}${found.value && known.length ? `: ${listed(known.map(nameOf), 6)}` : ""}.`);
  if (ask.want === "rows") return end(found.of === 0 ? `No ${rows}${scope}.` : `${formatNumber(found.of)} of ${formatNumber(sheet.rows.length)} ${rows}${scope}.`);
  if (ask.by && !items.length) return end(`Nothing${scope || " in the data"} ${ask.having?.length ? "is " + ask.having.map((h) => sayHaving(h, found.unit, rows)).join(" and ") : "matches"}.`);
  if (ask.want === "change" && !found.mixed) {
    const total = found.value === null || found.value === undefined || ask.having?.length ? "" : `${ask.of && typeof ask.of === "string" && !("key" in (ask.from ?? {})) ? labelIn(ask, sheet) : "The total"}${scope} is ${found.value === 0 ? "unchanged" : `${moved(found.value)} ${say(Math.abs(found.value))}${percent(found)}`}, from ${say(found.before!)} to ${say(found.after!)}.`;
    const up = known.filter((i) => i.value! > 0).sort((a, b) => b.value! - a.value!)[0];
    const down = known.filter((i) => i.value! < 0).sort((a, b) => a.value! - b.value!)[0];
    const parts = [up && `${nameOf(up)} rose the most, by ${say(up.value!)}${percent(up)}`, down && `${nameOf(down)} fell the most, by ${say(Math.abs(down.value!))}${percent(down)}`].filter(Boolean);
    return end(`${total}${parts.length ? `${total ? " " : ""}${parts.join(". ")}.` : ""}` || "Nothing changed.");
  }
  if (!ask.by) return found.value === null || found.value === undefined ? end(`${what}${scope} is not known.`) : end(counting ? `${formatNumber(found.value)} ${((w: string) => (found.value === 1 ? one(w) : w))(ask.how === "count" ? rows : plural(lower(labelIn(ask, sheet))))}${scope}.` : `${what}${scope}: ${say(found.value)}.`);
  if (ask.want === "trend") {
    // A part of a month is no month to go from or to. It is said on its own.
    const whole = known.filter((i) => !found.short?.some((s) => s.name === i.name));
    const over = whole.length > 1 ? whole : known;
    const [a, b] = [over[0], over.at(-1)];
    if (!a || !b || a === b) return end(a ? `${what}: ${say(a.value!)} ${when(a)}.` : `${what} is not known.`);
    const high = over.reduce((m, i) => (i.value! > m.value! ? i : m));
    return end(`${what}${scope} went from ${say(a.value!)} ${when(a)} to ${say(b.value!)} ${when(b)}.${high !== b && high !== a ? ` The highest was ${say(high.value!)}, ${when(high)}.` : ""}`);
  }
  if (found.mixed) return end(`${what}${scope}: ${known.map((i) => formatNumber(i.value!, /^[A-Z]{3}$/.test(String(i.name)) ? String(i.name) : undefined)).join(", ")}. They are in different currencies, so they are not added up.`);
  const [first, second] = ask.order ? known : [...known].sort((a, b) => b.value! - a.value!);
  if (!first) return end(`${what} is not known.`);
  const least = ask.order === "asc";
  const tie = known.filter((i) => i.value === first.value);
  const tied = tie.length > 1;
  const lead = ask.want === "share" ? `${nameOf(first)} is ${first.share === null || first.share === undefined ? say(first.value!) : `${formatNumber(Math.round(first.share * 1000) / 10, "%")} of the total`}` : items.length === 1 ? (ask.top === 1 && ask.order ? `${nameOf(first)} is ${least ? "lowest" : "highest"}, at ${say(first.value!)}` : `${nameOf(first)}: ${say(first.value!)}`) : tied ? (tie.length === items.length && tie.length === found.of ? `${tie.length === 2 ? "Both" : `All ${tie.length}`} are the same, at ${say(first.value!)}` : `${listed(tie.map(nameOf))} are ${least ? "lowest" : "highest"}, each at ${say(first.value!)}`) : `${nameOf(first)} is ${least ? "lowest" : "highest"} at ${say(first.value!)}${second ? `, then ${nameOf(second)} at ${say(second.value!)}` : ""}`;
  const whole = found.value !== null && found.value !== undefined && !ask.having?.length && ask.how === "sum" && items.length === found.of && items.length > 1 ? ` All together: ${say(found.value)}.` : "";
  return end(`${tied && items.length === 1 ? "Among others, " : ""}${lead}.${whole}`);
}
export const beforeOf = (span: Span): Span | undefined => {
  for (const g of ["day", "week", "month", "quarter", "year"] as const) {
    const a = around(g, span.from);
    if (a.from === span.from && a.to === span.to) return shift(g, span, -1);
  }
  return daysIn(span) > 0 ? undefined : undefined;
};
