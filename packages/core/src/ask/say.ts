/** An answer in words, written from the figures that were worked out. Nothing in it comes from a model. */
import { formatNumber, formatPoint, humanize } from "../catalog/format.js";
import { fieldsOf, metOf, type Ask, type Condition, type End, type Figure, type Having } from "./ask.js";
import { isShareOf, labelOf, stretchOf, whenOf, worked, type Found, type Item } from "./run.js";
import { datesOf, type Column, type Sheet } from "./sheet.js";
import { around, shift, type Span } from "./time.js";
import { stems } from "./words.js";

/** A label as it stands inside a sentence. Letters that stand for words keep their size: "MRR". */
export const lower = (label: string): string => (/^\p{Lu}(?!\p{Lu})/u.test(label) ? label[0]!.toLowerCase() + label.slice(1) : label);
export const listed = (names: readonly string[], most = 3): string => (names.length > most ? `${names.slice(0, most).join(", ")} and ${names.length - most} more` : names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);

/** Seconds are read as minutes or hours, and a part of a whole as a percentage. One size for all figures of an answer. */
export function sized(unit: string | undefined, values: readonly (number | null | undefined)[]): { readonly unit?: string; readonly by: number } {
  const most = Math.max(0, ...values.map((v) => Math.abs(v ?? 0)));
  if (unit === "s") return most >= 4 * 86400 ? { unit: "days", by: 1 / 86400 } : most >= 7200 ? { unit: "h", by: 1 / 3600 } : most >= 120 ? { unit: "min", by: 1 / 60 } : { unit: "s", by: 1 };
  if (unit === "B") { const at = most < 1000 ? 0 : Math.min(4, Math.floor(Math.log10(most) / 3)); return { unit: ["B", "kB", "MB", "GB", "TB"][at]!, by: 1000 ** -at }; }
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
  const divided = ask.how === "avg" || ask.how === "median" || (typeof ask.of === "object" && "over" in ask.of) || size.by === 1 / 86400 || size.by === 1 / 3600 || size.by === 1 / 60 || (/^[kMGT]B$/.test(size.unit ?? "") && size.by !== 1);
  if (!divided) return n;
  const whole = size.unit === "ratio" ? n * 100 : n;
  const cut = Math.abs(whole) >= 1 ? Math.round(whole * 100) / 100 : Number(whole.toPrecision(3));
  return size.unit === "ratio" ? Number((cut / 100).toPrecision(12)) : cut;
}

export function figureLabel(of: Figure | undefined, sheet: Sheet): string {
  if (of === undefined) return sheet.label;
  if (typeof of === "string") {
    const column = sheet.columns.find((c) => c.key === of);
    // "Duration seconds: 26 h" says two sizes. The figure has its own.
    return (column?.label ?? humanize(of)).replace(column?.unit === "s" ? / (seconds|secs|s)$/i : column?.unit === "B" ? / bytes$/i : / (cents|usd|eur|gbp|pct)$/i, "");
  }
  if ("met" in of) return `Share of ${lower(sheet.label === "Results" ? "rows" : sheet.label)} ${sayParts(of.met, sheet)}`;
  const made = worked(of, sheet);
  return "stop" in made ? "Figure" : made.sheet.columns.at(-1)!.label.replace(/ (cents|usd|eur|gbp)\b/gi, "").replace(unitOf(of, sheet) === "s" ? / (seconds|secs|s)\b/gi : /$^/, "");
}
export const unitOf = (of: Figure | undefined, sheet: Sheet): string | undefined => {
  if (of === undefined) return undefined;
  if (typeof of === "string") return sheet.columns.find((c) => c.key === of)?.unit;
  const made = worked(of, sheet);
  return "stop" in made ? undefined : made.sheet.columns.at(-1)!.unit;
};

/** A stretch of time as people say it: "April 2026", "Q2 2026", "3 to 9 March". */
export function sayTime(span: Span): string {
  // A model has no word for "ever", and writes a year long gone.
  if (/^(0001|1900|1970)-01-01$/.test(span.from)) return `up to ${formatPoint(span.to)}`;
  if (span.to === "9999-12-31") return `since ${formatPoint(span.from)}`;
  if (span.from === span.to) return formatPoint(span.from);
  for (const g of ["month", "quarter", "year"] as const) {
    const a = around(g, span.from);
    if (a.from === span.from && a.to === span.to) return formatPoint(labelOf(g, a));
  }
  return `${span.from.slice(0, 4) === span.to.slice(0, 4) ? formatPoint(span.from).replace(/, \d{4}$/, "") : formatPoint(span.from)} to ${formatPoint(span.to)}`;
}
/** Which date is meant, as "placed" or "order date". Nothing where a row has one date only: then there is nothing to mix up. */
export const dateName = (key: unknown, sheet: Sheet): string => {
  const all = datesOf(sheet);
  if (all.length < 2 || !all.some((c) => c.key === key)) return "";
  const short = (k: string) => lower(figureLabel(k, sheet)).replace(/(.) (on|at)$/, "$1");
  // "Paid on" and "paid at" are both "paid", so there they keep their whole names.
  return all.some((c) => c.key !== key && short(c.key) === short(key as string)) ? lower(figureLabel(key as string, sheet)) : short(key as string);
};
const twice = new WeakMap<Sheet, Map<unknown, boolean>>();
/** Whether a name stands in more than one field: "UK" where an order was sent, and where it was paid. */
const isTwice = (v: unknown, sheet: Sheet): boolean => {
  const known = twice.get(sheet) ?? new Map<unknown, boolean>();
  twice.set(sheet, known);
  if (!known.has(v)) known.set(v, sheet.columns.filter((c) => c.role === "name" && sheet.rows.some((r) => r[c.key] === v)).length > 1);
  return known.get(v)!;
};
const dated = (key: unknown, sheet: Sheet, said: string): string => `${dateName(key, sheet)} ${said}`.trim();
const sayEnd = (e: End, sheet: Sheet): string => ("key" in e ? figureLabel(e.key, sheet) : sayTime(e.span));
const sayValue = (v: unknown, column: Column | undefined): string => (v === null ? "missing" : column?.role === "time" ? (whenOf(v) ? sayTime(whenOf(v)!) : String(v)) : typeof v === "boolean" ? (v ? "yes" : "no") : String(v));

const LIMITS = [["above", "over"], ["below", "under"], ["atLeast", "at least"], ["atMost", "at most"]] as const;
const sayLimits = (c: Condition | Having, unit: string | undefined, times = 1): string => LIMITS.flatMap(([k, w]) => (c[k] === undefined ? [] : [`${w} ${formatNumber(Number((c[k] * times).toPrecision(12)), unit)}`])).join(" and ");

/** One condition as a few words: "Platform only", "without Marketing", "paid over $100". */
export function sayCondition(c: Condition, sheet: Sheet): string {
  if (c.term) return c.term;
  const column = typeof c.field === "string" ? sheet.columns.find((x) => x.key === c.field) : undefined;
  const label = figureLabel(c.field, sheet);
  if (c.is?.every((v) => v === null)) return `no ${lower(label)}`;
  if (c.is && column?.role === "time") return dated(c.field, sheet, listed(c.is.map((v) => sayValue(v, column))));
  const which = column?.role === "name" && (c.is ?? c.not)?.some((v) => isTwice(v, sheet)) ? `${lower(label)} ` : "";
  if (c.is) return column?.role === "flag" ? `${label}: ${c.is.map((v) => sayValue(v, column)).join(", ")}` : c.is.includes(null) ? `no ${lower(label)}` : `${which}${listed(c.is.map((v) => sayValue(v, column)))} only`;
  if (c.not) return c.not.every((v) => v === null) ? `has ${lower(label)}` : `without ${which}${dated(c.field, sheet, listed(c.not.map((v) => sayValue(v, column))))}`;
  if (c.during) return dated(c.field, sheet, sayTime(c.during));
  if (c.outside) return `not ${dated(c.field, sheet, sayTime(c.outside))}`;
  if (c.than) return `${lower(label)} ${c.than.is === "same" ? "equal to" : `${c.than.is} than`} ${lower(figureLabel(c.than.field, sheet))}`;
  const size = sized(unitOf(c.field, sheet), LIMITS.map(([k]) => c[k]));
  return `${lower(label)} ${sayLimits(c, size.unit, size.by)}`;
}
const sayParts = (met: readonly Condition[], sheet: Sheet): string => {
  const terms = [...new Set(met.flatMap((c) => c.term ?? []))];
  const own = met.filter((c) => !c.term).map((c) => sayMet(c, sheet));
  return [...(terms.length ? [`that count as ${terms.map((t) => `\u201c${t}\u201d`).join(" and ")}`] : []), ...(own.length ? [`where ${own.join(" and ")}`] : [])].join(" and ");
};
/** The same inside a sentence: "refund is over $0", "channel is Web". */
function sayMet(c: Condition, sheet: Sheet): string {
  const column = typeof c.field === "string" ? sheet.columns.find((x) => x.key === c.field) : undefined;
  const label = lower(figureLabel(c.field, sheet));
  const or = (all: readonly unknown[], word: string) => all.map((v) => sayValue(v, column)).join(` ${word} `);
  if ((c.is ?? c.not)?.every((v) => v === null)) return `there is ${c.is ? "no" : (/^[aeiou]/i.test(label) ? "an" : "a")} ${label}`;
  if (c.is) return `${label} is ${or(c.is, "or")}`;
  if (c.not) return `${label} is not ${or(c.not, "or")}`;
  if (c.during) return `${label} is in ${sayTime(c.during)}`;
  if (c.outside) return `${label} is not in ${sayTime(c.outside)}`;
  if (c.than) return `${label} is ${c.than.is === "same" ? "equal to" : `${c.than.is} than`} ${lower(figureLabel(c.than.field, sheet))}`;
  return `${label} is ${sayCondition(c, sheet).slice(label.length + 1)}`;
}
export function sayHaving(h: Having, unit: string | undefined, rows = "rows"): string {
  const size = sized(unit, LIMITS.map(([k]) => h[k]));
  if (h.on === "change" && h.above === 0) return "went up";
  if (h.on === "change" && h.below === 0) return "went down";
  return h.on === "percent" ? `changed ${sayLimits(h, "%")}` : h.on === "count" ? `${sayLimits(h, undefined)} ${rows}` : `${h.on === "change" ? "changed " : h.on === "before" ? "was " : ""}${sayLimits(h, size.unit, size.by)}`;
}

/** "April 2026, without Platform" */
export const sayWhere = (ask: Ask, sheet: Sheet): string => {
  // The date it goes by is said, unless what it is narrowed to says it already.
  const end = [ask.from, ask.to].find((e) => e && "span" in e);
  const on = end && "span" in end ? end.on : ask.by;
  const by = (ask.where ?? []).some((c) => c.field === on && !c.term) ? "" : dateName(on, sheet);
  return [...new Set([...(ask.where ?? []).filter((c) => !c.term || c.term !== ask.figure).map((c) => sayCondition(c, sheet)), ...(by ? [/\b(date|day)$/.test(by) ? `by ${by}` : `by date ${by}`] : [])])].join(", ");
};

/** What the defined words in an ask stand for, from what is worked out and not from what anybody wrote about them: "Net sales: paid less refund." */
export function sayMeant(ask: Ask, sheet: Sheet): string[] {
  const rows = (t: string) => [...(ask.where ?? []), ...metOf(ask.of)].filter((c) => c.term === t).map((c) => { const { term: _, ...plain } = c; const said = sayCondition(plain, sheet); return (c.during || c.outside) && !dateName(c.field, sheet) ? `${lower(figureLabel(c.field, sheet))} ${said}` : said; }).join(", ");
  const say = (name: string, parts: readonly string[]) => `${name[0]!.toUpperCase()}${name.slice(1)}: ${parts.filter(Boolean).join(", ")}.`;
  const { figure, terms, called: _, by: __, grain: ___, where: ____, beside: _____, tally: ______, of, ...rest } = ask;
  const plain = { ...rest, ...(figure && of !== undefined ? { of } : {}) };
  const { beside } = ask;
  const other = beside ? sayMeant({ ...plain, how: beside.how, ...(beside.of === undefined ? {} : { of: beside.of }), where: beside.where ?? [], ...(figure === beside.instead ? { figure: beside.name } : { terms: [beside.name] }) } as Ask, sheet) : [];
  const { called } = ask;
  // What a model put together itself is seen nowhere else: "Net sales" may have left the refunds in.
  const hidden = !figure && called && ask.how !== "count" && typeof of === "object" && (metOf(of).length > 0 || fieldsOf(of).some((k) => { const label = figureLabel(k, sheet); return !stems(label).some((w) => stems(called).includes(w)); }));
  return [...(hidden ? [say(called, [lower(title({ ...rest, of, want: "value" } as Ask, sheet))])] : []), ...(figure ? [say(figure, [lower(title({ ...plain, want: "value" }, sheet)), rows(figure)])] : []), ...[...new Set([...(terms ?? []), ...metOf(ask.of).flatMap((c) => c.term ?? [])])].map((t) => say(t, [rows(t)])), ...other];
}

const HOW = { sum: "Total", avg: "Average", median: "Median", min: "Lowest", max: "Highest", count: "Number of", distinct: "Different" } as const;
const isAre = (label: string): string => (/[^su]s$/i.test(label) ? "are" : "is");
/** What the question calls it may say so already: "biggest single order". */
const NAMED: Partial<Record<Ask["how"], RegExp>> = { avg: /^(average|mean) /i, median: /^median /i, max: /^(\p{L}+est|most|maximum|max|top) /iu, min: /^(\p{L}+est|least|minimum|min) /iu };
const plural = (w: string) => (/s$/.test(w) ? w : /[^aeiou]y$/.test(w) ? `${w.slice(0, -1)}ies` : `${w}s`);
const one = (w: string) => (/[^aeiou]ies$/.test(w) ? `${w.slice(0, -3)}y` : /[^s]s$/.test(w) ? w.slice(0, -1) : w);
/** The figure's name: the question's own word for it, or else the field's. */
export const labelIn = (ask: Ask, sheet: Sheet): string => (ask.called && ask.how !== "count" ? ask.called[0]!.toUpperCase() + ask.called.slice(1) : figureLabel(ask.of, sheet));
export const rowsIn = (ask: Ask, sheet: Sheet): string => (ask.called && ask.how === "count" ? ask.called.replace(/^(number|count) of /i, "") : lower(sheet.label === "Results" ? "rows" : sheet.label));
export function title(ask: Ask, sheet: Sheet): string {
  const by = ask.by ? sheet.columns.find((c) => c.key === ask.by) : undefined;
  const label = labelIn(ask, sheet);
  const rows = rowsIn(ask, sheet);
  const over = typeof ask.of === "object" && ("over" in ask.of || "met" in ask.of);
  const what = ask.tally === "average" ? `Average ${ask.how === "count" ? `number of ${rows}` : lower(label.replace(/^(average|mean) /i, ""))} per ${ask.grain ?? one(lower(by?.label ?? "row"))}` : ask.tally ? `Number of ${plural(lower(by?.label ?? "row"))}` : ask.how === "count" ? `Number of ${rows}` : over || ask.figure ? label : ask.how === "sum" ? label : NAMED[ask.how]?.test(label) ? label : ask.how === "distinct" ? `Number of different ${plural(lower(label))}` : `${HOW[ask.how]} ${lower(label)}`;
  const said = (e: End) => ("key" in e ? lower(sayEnd(e, sheet)) : sayEnd(e, sheet));
  const base = ask.want === "rows" ? (sheet.label === "Results" ? "Rows" : sheet.label) : ask.want === "change" && ask.from && ask.to ? / to /.test(said(ask.from) + said(ask.to)) && !("key" in ask.to) ? `${what}, ${said(ask.to)} against ${said(ask.from)}` : `${"key" in ask.to ? "Change" : `${what}, change`} from ${said(ask.from)} to ${said(ask.to)}` : what;
  const which = ask.grain && dateName(ask.by, sheet);
  const each = ask.tally ? undefined : ask.grain ? `${ask.grain}${which ? ` (${which})` : ""}` : by && lower(by.label);
  // "By merged at" is no way to say it.
  if (by?.role === "time" && !ask.grain && ask.want !== "rows" && !/\b(day|date|week|month|quarter|year|hour)$/i.test(by.label)) return `${base} over time${dateName(ask.by, sheet) && ` (${dateName(ask.by, sheet)})`}${ask.split && ask.want === "trend" ? ` by ${lower(figureLabel(ask.split, sheet))}` : ""}`;
  const split = ask.split && ask.want === "trend" ? ` and ${lower(figureLabel(ask.split, sheet))}` : "";
  return `${base}${each && ask.want !== "rows" ? ` by ${each}${split}` : ""}`;
}

const an = (w: string): string => `${/^[aeiou]/i.test(w) ? "an" : "a"} ${w}`;
const nameOf = (i: Item): string => formatPoint(i.name);
/** "in Oct 2026", "on Oct 3, 2026" */
const whenIn = (i: Item, grain: Ask["grain"]): string => (grain === "week" ? `in the week of ${nameOf(i)}` : `${whenOf(i.name)?.grain === "day" ? "on" : "in"} ${nameOf(i)}`);
/** What one thing had in each stretch of time. */
export interface Row {
  readonly name: Item["name"];
  readonly values: readonly (number | null)[];
}
function sayLines(lines: readonly Row[], over: readonly Item[], items: readonly Item[], when: (i: Item) => string, say: (n: number) => string, grain: string): string {
  const at = over.map((i) => items.indexOf(i));
  const [from, to] = [at[0]!, at.at(-1)!];
  const [a, b] = [items[from]!, items[to]!];
  const told = (n: number | null | undefined) => (n === null || n === undefined ? "no figure" : say(n));
  const [first, second] = lines as [Row, Row];
  const both = at.filter((i) => lines.every((l) => l.values[i] !== null));
  const ahead = (one: Row) => both.filter((i) => lines.every((l) => l === one || l.values[i]! < one.values[i]!)).length;
  const wins = ahead(first);
  // Higher in 4 of 22 says something else when the other was in 3 and the rest were the same.
  const rest = lines.length === 2 && wins < both.length ? ahead(second) : 0;
  const often = !both.length || !wins ? "" : ` ${formatPoint(first.name)} was ${lines.length === 2 ? "higher" : "highest"} in ${wins === both.length ? (wins > 2 ? `all ${wins}` : "each") : `${wins} of ${both.length}`} ${wins === both.length && wins <= 2 ? grain : `${grain}s`}${rest ? `, and ${formatPoint(second.name)} in ${rest}` : ""}.`;
  if (lines.length === 2) return `: ${formatPoint(first.name)} went from ${told(first.values[from])} ${when(a)} to ${told(first.values[to])} ${when(b)}, and ${formatPoint(second.name)} from ${told(second.values[from])} to ${told(second.values[to])}.${often}`;
  const last = lines.filter((l) => l.values[to] !== null);
  if (!last.length) return `: nothing is known ${when(b)}.`;
  return `: ${when(b)}, ${formatPoint(last[0]!.name)} is highest at ${told(last[0]!.values[to])}, and ${formatPoint(last.at(-1)!.name)} is lowest at ${told(last.at(-1)!.values[to])}.${last[0] === first ? often : ""}`;
}
/** The answer first, then what it is made of, then what is not known. */
export function sayAnswer(ask: Ask, sheet: Sheet, found: Found, /** One for each thing, the highest now first, over the same stretches as `found`. */ lines?: readonly Row[]): string {
  const counting = ask.how === "count" || ask.how === "distinct";
  const when = (i: Item) => whenIn(i, ask.grain);
  const size = sized(found.unit, [...(found.items?.map((i) => i.value) ?? []), ...(found.items?.length ? [] : [found.value])]);
  const say = (v: number, unit = size.unit) => formatNumber(fitted(v, size, ask), unit);
  // From 2% to 5% is 3 points, and not 3% more.
  const parts100 = size.unit === "%" || size.unit === "ratio";
  const sayMove = (v: number) => { if (!parts100) return say(v); const n = Number((fitted(v, size, ask) * (size.unit === "ratio" ? 100 : 1)).toPrecision(12)); return `${formatNumber(n)} point${n === 1 ? "" : "s"}`; };
  const where = sayWhere(ask.where?.some((c) => isShareOf(ask, c)) ? { ...ask, where: ask.where.filter((c) => !isShareOf(ask, c)) } : ask, sheet);
  const scope = where ? ` (${where})` : "";
  const what = title(ask.tally ? ask : ({ ...ask, by: undefined, grain: undefined } as unknown as Ask), sheet);
  const items = found.items ?? [];
  const known = items.filter((i) => i.value !== null);
  const rows = rowsIn(ask, sheet);
  const ends = [ask.from, ask.to].flatMap((e) => (e && "span" in e ? [{ said: e.said, name: sayTime(e.span) }] : []));
  const gaps = ask.by && ask.want !== "rows" && items.length > 1 && !known.length ? ` No ${lower(figureLabel(ask.by, sheet))} has a figure.` : found.unknown.length ? ` ${listed(found.unknown.map((u) => formatPoint(u)))} ${found.unknown.length === 1 ? "has" : "have"} no figure${found.value === null && ask.tally !== "average" ? ", so the total is not known" : ""}.` : "";
  const partial = sheet.partial ? ` These are the ${sheet.rows.length} ${rows} that came. There may be more.` : "";
  const cut = (found.short ?? []).map((s) => {
    const value = ask.want === "trend" && !lines ? items.find((i) => i.name === s.name)?.value : undefined;
    const span = stretchOf(s.name, ask.grain);
    const name = span ? (ask.grain === "week" && ask.want !== "change" ? `The week of ${formatPoint(span.from)}` : sayTime(span)) : (ends.find((e) => e.said === s.name)?.name ?? String(s.name));
    return ` ${name} counts only ${s.since ? `from ${formatPoint(s.since)}` : ""}${s.since && s.until ? " " : ""}${s.until ? `up to ${formatPoint(s.until)}` : ""}${value == null ? "" : `: ${say(value)}`}.`;
  }).join("");
  const per = typeof ask.of === "string" && !counting && ask.how !== "min" && ask.how !== "max" && ask.want !== "rows" ? sheet.columns.find((c) => c.key === ask.of)?.once : undefined;
  const once = per ? ` ${figureLabel(ask.of, sheet)} stands on each row of ${an(lower(figureLabel(per, sheet).replace(/ (id|no|number|code|ref)$/i, "")))}, and is counted once for each.` : "";
  const undated = found.undated ? ` ${formatNumber(found.undated.rows)} ${found.undated.rows === 1 ? "other has" : "others have"} no ${found.undated.field ? lower(figureLabel(found.undated.field, sheet)) : "date"}, and ${found.undated.rows === 1 ? "is" : "are"} not in this.` : "";
  const nameless = found.nameless ? ` ${found.nameless === 1 ? "One row has" : `${formatNumber(found.nameless)} rows have`} no ${lower(figureLabel(ask.by, sheet))}${found.value != null && ask.how === "sum" && !ask.having?.length ? (ask.tally === "average" ? ", and that is not in this" : ", and that is in the total only") : ""}.` : "";
  const unplaced = found.unplaced ? ` ${found.unplaced.rows === 1 ? "One row that is counted has" : `${formatNumber(found.unplaced.rows)} rows that are counted have`} no ${lower(figureLabel(found.unplaced.field, sheet))}.` : "";
  const baseless = found.baseless ? ` ${listed(found.baseless.map((n) => formatPoint(n)))} started at nothing or below, so no percentage can be given.` : "";
  const scope0 = sheet.scope?.length ? ` The data was looked up for ${listed(sheet.scope.map((x) => `${lower(x.label)} ${x.value}`), 6)}, and holds nothing else.` : "";
  const tiedWith = found.tied ? ` ${listed(found.tied.map((n) => formatPoint(n)))} ${found.tied.length === 1 ? "has" : "have"} the same.` : "";
  const own = [...new Set(fieldsOf(ask.of))];
  const less = found.without ? ` ${formatNumber(found.without.rows)} of the ${formatNumber(found.without.of)} ${rows} ${found.without.rows === 1 ? "has" : "have"} no ${own.length === 1 ? lower(figureLabel(own[0], sheet)) : "figure"}, and ${found.without.rows === 1 ? "is" : "are"} not in this.` : "";
  const endAfter = (cut: string) => (s: string) => `${s}${tiedWith}${cut}${less}${gaps}${once}${undated}${unplaced}${nameless}${baseless}${partial}${scope0}`;
  const end = endAfter(cut);
  /** With a figure missing, the highest is only the highest of those there are. */
  const of = found.unknown.length ? "Of what is known, " : "";
  const moved = (v: number) => (v > 0 ? "up" : v < 0 ? "down" : "unchanged");
  // A percentage of a loss, or a fall of more than all of it, says nothing.
  const isPart = (i: { before?: number | null; value?: number | null }) => !!i.value && (!parts100 || ask.rankBy === "percent") && !!i.before && i.before > 0 && i.before + i.value >= 0;
  const percent = (i: { before?: number | null; value?: number | null }) => (isPart(i) ? ` (${i.value! > 0 ? "+" : ""}${formatNumber(Math.round((i.value! / i.before!) * 1000) / 10, "%")})` : "");

  if (ask.tally === "average") {
    const name = ask.grain ?? one(lower(figureLabel(ask.by, sheet)));
    const some = ask.having?.length ? `, counting only those with ${ask.having.map((h) => sayHaving(h, found.unit, rows)).join(" and ")}` : "";
    return end(found.value === null || found.value === undefined ? `${what}${scope} is not known.` : `${what}${scope} is ${say(found.value)}${some}. ${items.length === 1 ? `There is one ${name}` : `That is ${say(known.reduce((sum, i) => sum + i.value!, 0))} over ${formatNumber(items.length)} ${plural(name)}`}.`);
  }
  if (ask.tally) return end(found.value === null || found.value === undefined ? `${what}${scope} cannot be counted.` : `${found.value === 0 ? "None" : formatNumber(found.value)}${found.value && ask.having?.length ? ` ${ask.having.map((h) => sayHaving(h, found.unit, rows)).join(" and ").replace(/^(over|under|at)/, `${found.value === 1 ? "is" : "are"} $1`)}` : ""}${found.value && known.length ? `: ${listed(known.map(nameOf), 6)}` : ""}.`);
  if (ask.want === "rows") return end(found.of === 0 ? `No ${rows}${scope}.` : found.of === sheet.rows.length ? `${formatNumber(found.of)} ${found.of === 1 ? one(rows) : rows}${scope}.` : `${formatNumber(found.of)} of ${formatNumber(sheet.rows.length)} ${rows}${scope}.`);
  if (ask.by && !items.length) return end(ask.having?.length ? `No ${ask.grain && ask.grain !== "weekday" ? ask.grain : one(lower(figureLabel(ask.by, sheet)))}${scope} ${ask.having.map((h) => { const s = sayHaving(h, found.unit, rows); return /^(over|under|at) /.test(s) ? `${h.on === "count" ? "has" : "is"} ${s}` : s; }).join(" and ")}.` : `Nothing${scope || " in the data"} matches.`);
  if (ask.want === "change" && !found.mixed) {
    const plain = !counting && ask.how === "sum" && typeof ask.of === "string" && !("key" in (ask.from ?? {}));
    const total = found.value === null || found.value === undefined || ask.having?.length ? "" : `${counting || (ask.how !== "sum" && !("key" in (ask.from ?? {}))) ? title({ ...ask, want: "value", by: undefined, grain: undefined } as unknown as Ask, sheet) : plain ? labelIn(ask, sheet) : ask.how === "sum" ? "The total" : `The ${HOW[ask.how].toLowerCase()}`}${scope} ${plain ? isAre(labelIn(ask, sheet)) : "is"} ${found.value === 0 ? "unchanged" : `${moved(found.value)} ${sayMove(Math.abs(found.value))}${percent(found)}`}, from ${say(found.before!)} to ${say(found.after!)}.`;
    const most = (way: 1 | -1): string | undefined => {
      const those = known.filter((i) => i.value! * way > 0);
      // Asked by how much of itself each moved, the one that did most is another one.
      const size = (i: Item) => (ask.rankBy === "percent" ? (isPart(i) ? (i.value! / i.before!) * way : -1) : i.value! * way);
      const far = Math.max(...those.map(size));
      const tie = those.filter((i) => size(i) === far);
      const by = tie.length ? tie[0]!.value! * way : 0;
      if (ask.rankBy === "percent") return tie.length && far > 0 ? `${listed(tie.map(nameOf))} ${way > 0 ? "rose" : "fell"}${those.length > tie.length ? " the most for its size," : ""} by ${formatNumber(Math.round(far * 1000) / 10, "%")}${tie.length > 1 ? " each" : ` (${way > 0 ? "+" : "−"}${sayMove(by)})`}` : undefined;
      if (!tie.length) return undefined;
      const verb = way > 0 ? "rose" : "fell";
      return tie.length > 1 ? `${listed(tie.map(nameOf))} ${verb}${those.length > tie.length ? " the most, each" : ""} by ${sayMove(by)}${those.length > tie.length ? "" : " each"}` : `${nameOf(tie[0]!)} ${verb}${those.length > 1 ? " the most," : ""} by ${sayMove(by)}${percent(tie[0]!)}`;
    };
    const parts = [most(1), most(-1)].filter(Boolean).map((x) => (x!.includes(" the most") ? `${of}${x}` : x));
    // No figure at one end is no change that can be worked out, and is not the same as none.
    const [was, is] = [found.before, found.after];
    if (!ask.by && found.value == null && (was == null) !== (is == null)) return end(`${what}${scope}: it is not known what changed. It was ${was != null ? `${say(was)} in ${sayEnd(ask.from!, sheet)}, and there is no figure for ${sayEnd(ask.to!, sheet)}` : `${say(is!)} in ${sayEnd(ask.to!, sheet)}, and there is no figure for ${sayEnd(ask.from!, sheet)}`}.`);
    if (!total && !parts.length) return end((items.length || (!ask.by && found.value == null)) && !known.length ? "What changed is not known." : found.unknown.length ? "Nothing changed in what is known." : "Nothing changed.");
    return end(`${total}${parts.length ? `${total ? " " : ""}${parts.join(". ")}.` : ""}`);
  }
  if (!ask.by) return found.value === null || found.value === undefined ? end(`${what}${scope} is not known.`) : end(counting ? `${formatNumber(found.value)} ${((w: string) => (found.value === 1 ? one(w) : w))(ask.how === "count" ? rows : `${ask.figure ? "" : "different "}${plural(lower(labelIn(ask, sheet)))}`)}${scope}.` : `${what}${scope}: ${say(found.value)}.`);
  if (ask.want === "trend") {
    // A part of a month is no month to go from or to. It is said on its own.
    const whole = known.filter((i) => !found.short?.some((s) => s.name === i.name));
    const over = whole.length > 1 ? whole : known;
    const [a, b] = [over[0], over.at(-1)];
    if (!a || !b || a === b) return end(a ? `${what}: ${say(a.value!)} ${when(a)}.` : `${what} is not known.`);
    if (lines) return end(`${what}${scope}${sayLines(lines, over, items, when, say, ask.grain ?? "date")}`);
    const high = Math.max(...over.map((i) => i.value!));
    const at = over.filter((i) => i.value === high);
    const low = over.reduce((m, i) => (i.value! < m.value! ? i : m));
    const flat = a.value === b.value;
    const same = flat && over.every((i) => i.value === a.value);
    if (same) return end(`${what}${scope} was ${say(a.value!)} each time, from ${nameOf(a)} to ${nameOf(b)}.`);
    return end(`${what}${scope} ${flat ? `was ${say(a.value!)} both ${when(a)} and ${when(b)}` : `went from ${say(a.value!)} ${when(a)} to ${say(b.value!)} ${when(b)}`}.${high !== b.value && high !== a.value ? ` ${of ? "Of what is known, the" : "The"} highest was ${say(high)}, ${when(at[0]!)}${at.length > 1 ? ` and ${at[0] && whenOf(at[0].name)?.grain === "day" ? "on" : "in"} ${at.length - 1} other${((g) => (g ? ` ${g === "day" ? "date" : g}` : " place"))(whenOf(at[0]!.name)?.grain)}${at.length > 2 ? "s" : ""}` : ""}.` : ""}${flat && high === a.value ? ` ${of ? "Of what is known, the" : "The"} lowest was ${say(low.value!)}, ${when(low)}.` : ""}`);
  }
  if (found.mixed) return end(`${what}${scope}: ${known.map((i) => formatNumber(i.value!, /^[A-Z]{3}$/.test(String(i.name)) ? String(i.name) : undefined)).join(", ")}. They are in different currencies, so they are not added up.`);
  const [first, second] = ask.order ? known : [...known].sort((a, b) => b.value! - a.value!);
  if (!first) return end(`${what} is not known.`);
  const least = ask.order === "asc";
  const tie = known.filter((i) => i.value === first.value);
  const tied = tie.length > 1;
  const lead = ask.want === "share" && first.share != null && !tied ? `${nameOf(first)} is ${formatNumber(Math.round(first.share * 1000) / 10, "%")} of the total${items.length === 1 && ask.top === undefined && found.value != null ? `: ${say(first.value!)} of ${say(found.value)}` : ""}` : items.length === 1 ? (ask.top === 1 && ask.order ? `${nameOf(first)} is ${least ? "lowest" : "highest"}, at ${say(first.value!)}` : `${nameOf(first)}: ${say(first.value!)}`) : tied ? (tie.length === items.length && tie.length === found.of ? `${tie.length === 2 ? "Both" : `All ${tie.length}`} are the same, at ${say(first.value!)}` : `${listed(tie.map(nameOf))} are ${least ? "lowest" : "highest"}, each at ${say(first.value!)}`) : `${nameOf(first)} is ${least ? "lowest" : "highest"} at ${say(first.value!)}${second ? `, then ${listed(known.filter((i) => i.value === second.value).map(nameOf))} at ${say(second.value!)}` : ""}`;
  const whole = found.value !== null && found.value !== undefined && !ask.having?.length && ask.how === "sum" && items.length === found.of && items.length > 1 && !ask.where?.some((c) => isShareOf(ask, c)) ? ` All together: ${say(found.value)}.` : "";
  const unshared = ask.want === "share" && !found.unknown.length && items.length > 0 && items.every((i) => i.share == null) ? ` There are no shares: ${items.some((i) => i.value! < 0) || found.value !== 0 ? "some figures are below zero" : "the total is zero"}.` : "";
  const over = found.over && cut ? `${cut} Of those that count in full, ${formatPoint(found.over.name)} is ${least ? "lowest" : "highest"}, at ${say(found.over.value)}.` : "";
  return (over ? endAfter(over) : end)(`${of && (known.length > 1 || ask.top !== undefined) && !(ask.want === "share" && first.share != null) ? of : ""}${tied && items.length === 1 ? (of && known.length > 1 ? "among others, " : "Among others, ") : ""}${lead}.${whole}${unshared}`);
}
export const beforeOf = (span: Span): Span | undefined => {
  for (const g of ["day", "week", "month", "quarter", "year"] as const) {
    const a = around(g, span.from);
    if (a.from === span.from && a.to === span.to) return shift(g, span, -1);
  }
  return undefined;
};
