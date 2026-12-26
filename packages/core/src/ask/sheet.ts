/**
 * A tool's rows, with what each column is and what may be done with it.
 *
 * The last is the part JSON does not say. Balances add up over accounts and not over days; a price or a rate adds up
 * over nothing. A name that says so is believed, the app can say it outright (`measures`), and a sum that would make
 * no sense is refused.
 */
import { parsePointer } from "../bindings/pointer.js";
import { resolvePointer } from "../bindings/resolve.js";
import { humanize, isNameField } from "../catalog/format.js";
import { isPlainObject } from "../protocol/guards.js";
import type { DataDescriptor } from "../compose/types.js";
import { CODES, countsThings, MONEY as AMOUNTS } from "../compose/describe.js";
import { readResult, type ReadOptions } from "../compose/read.js";
import { termsOf, type Known, type Terms } from "./terms.js";
import { stems, wordsIn } from "./words.js";
import { fromEpoch, monthOf, timeOf, type Grain, type Span } from "./time.js";

/** `sum`: adds up. `level`: adds up over things and not over time, as a balance does. `rate`: adds up over nothing. */
export type Adds = "sum" | "level" | "rate";
export type Role = "name" | "id" | "measure" | "time" | "flag" | "text" | "unit" | "other";

export interface Column {
  readonly key: string;
  readonly label: string;
  /** Its name in one form, without its unit. */
  readonly stems: readonly string[];
  readonly role: Role;
  readonly adds?: Adds;
  /** As the renderer takes it: "USD", "USD/100", "%", "ms". */
  readonly unit?: string;
  /** The end of a comparison this column holds, when its name says so. */
  readonly period?: Period;
  /** The figure belongs to one of these, and stands again on each of its rows: an order's total on every line of the order. */
  readonly once?: string;
  /** It has more values than the rows here show. */
  readonly more?: true;
  /** What the app says it means. */
  readonly about?: string;
  /** What is left of the name without the period: two columns with the same one are one figure at two times. */
  readonly figure?: string;
}
/** Which of two ends, or which stretch of time, a column is about. */
export type Period = { readonly at: "before" | "after"; readonly said: string } | { readonly at: "span"; readonly span: Span; readonly grain: Grain; readonly said: string };

export type Row = Readonly<Record<string, unknown>>;
export interface Sheet {
  readonly path: string;
  readonly label: string;
  /** What the rows are called: "service", "ticket". */
  readonly nouns: readonly string[];
  readonly columns: readonly Column[];
  /** Without a row that only adds up the others. */
  readonly rows: readonly Row[];
  /** Where each row was in the result. */
  readonly at: readonly number[];
  /** There are more rows than came. */
  readonly partial: boolean;
  /** What the tool was asked for. Rows it left out are not here, whatever the ask says. */
  readonly scope?: readonly { readonly label: string; readonly value: string }[];
  /** The rows are in a database, this many of them. Those here only show what the columns hold. */
  readonly held?: number;
  /** What the app means by its own words. */
  readonly terms?: readonly Known[];
  /** Today, when it was said. A month that is not over holds less than a month. */
  readonly today?: string;
}
/** One figure that stands on its own in the result. */
export interface Fact {
  readonly path: string;
  readonly column: Column;
  readonly value: unknown;
}
export interface Sheets {
  readonly data: unknown;
  readonly sheets: readonly Sheet[];
  readonly facts: readonly Fact[];
}

/** What an app knows about its own measures, by field name. */
export type Measures = Readonly<Record<string, { readonly adds?: Adds; readonly unit?: string; readonly label?: string; readonly also?: readonly string[]; /** What it means, for a model that reads the question. */ readonly about?: string }>>;

/** Each is shortened as the name of a field is, or "price" would never be found in one. */
const set = (words: string) => new Set([...words.split(" "), ...stems(words)]);
/** A figure whose name has one of these is worked out from others. */
const RATE = set("rate ratio average mean median ctr cpc cpm cpa roas roi margin score rat grade gpa utilization utilisation occupancy uptim availability latency p50 p90 p95 p99 percentil speed pac temperature humidity age tenur probability confidenc per accuracy position rank yield efficiency adr revpar aov arpu cvr share latitud longitud");
const LEVEL = set("balanc stock inventory headcount onhand hand available outstand employe member seat subscriber mrr arr backlog reserv capacity follower asset liability debt");
const WHOLE = set("total grand subtotal sum amount");
const PIECE = set("unit list each quantity qty piece");
const MINOR = set("cent minor penny paisa pence");
const MONEY = set([...AMOUNTS].join(" ") + " pay bill charg salary payroll total valu payment rent gross net wag bonu payout premium");
/** Whether a field is no money by its unit or its name, and so adds up whatever currency its row is in. Any other is taken to be. */
export const isPlain = (c: Pick<Column, "key" | "unit" | "stems">): boolean => (c.unit !== undefined && !/^[A-Z]{3}$|\/100$/.test(c.unit)) || (c.unit === undefined && countsThings(c.key) && !c.stems.some((w) => MONEY.has(w)));
const UNITS: Readonly<Record<string, string>> = { ...Object.fromEntries(["ms", "%", "kg", "km", "kWh", "MWh", "kB", "MB", "GB", "TB"].map((u) => [u.toLowerCase(), u])), byte: "B", percent: "%" };
const NOW = ["this", "current", "curr", "now", "latest", ""];
/** Each word for "before" goes with some for "after", so that "open" and "new" are no pair. */
const PAIRS: Readonly<Record<string, readonly string[]>> = {
  last: NOW, previou: NOW, prev: NOW, prior: NOW,
  befor: ["after"], old: ["new"], start: ["end"], open: ["close", "clos"], plan: ["actual"], budget: ["actual"], target: ["actual"], baselin: ["current", "actual"], forecast: ["actual"], py: ["cy", ""], ly: ["ty", ""],
};
const BEFORE = Object.keys(PAIRS);
const AFTER = [...new Set([...Object.values(PAIRS).flat().filter(Boolean), "today"])];
const PERIOD_WORDS = set("month week quarter year day period night");
/** Keys that say only that there is a list. */
const NAMELESS = /^(rows?|data|items|results?|records|list|values|entries|output|response)$/i;
const TOTAL = /^(((grand|sub)[ -]?)?totals?|overall|all|sum)$/i;
/** Names a total may have and a thing may have too: only a total when its figures are what the others come to. */
const MAYBE = /^(all|total|overall|global|worldwide|combined|everything|company|sitewide)\b|\b(total|combined|overall)$/i;

/** A figure, also when a database sent it as text. */
export function figure(v: unknown): number | undefined {
  if (typeof v === "number") return Number.isFinite(v) ? v : undefined;
  if (typeof v !== "string") return undefined;
  const s = v.trim().replace(/^[($€£₹¥]+\s*/, (m) => (m.includes("(") ? "-" : "")).replace(/\)$/, "");
  // "12,50" is twelve and a half in half the world, and is not read as 1250. "12,34,567" is how India writes it.
  return /^-?(\d+|\d{1,3}(,\d{2,3})*,\d{3})(\.\d+)?\s*%?$/.test(s) ? Number(s.replace(/[,%\s]/g, "")) : undefined;
}
/** Nothing there. Where a figure or a date belongs, "pending" and "NA" are nothing too; among statuses and regions they are a status and North America. */
const absent = (v: unknown, measured = false) => v === null || v === undefined || (typeof v === "string" && (/^(|n\/a|null|none|-|–|—)$/i.test(v.trim()) || (measured && /^(na|unknown|pending|tbd)$/i.test(v.trim()))));
export const isAbsent = absent;

const currencyKey = (key: string) => /(^|_)(ccy|cur)$/i.test(key) || /^(iso)?currency(code)?$/.test(stems(key).join("")) || stems(key).at(-1) === "currency";

/** A stretch of time in a column's own name: "2025", "oct_2026", "q3_2026", "jan". */
function spanIn(key: string): { span: Span; grain: Grain; rest: string } | undefined {
  const found = /(?:^|[_\s.-]|(?<=[a-z]))((?:19|20)\d\d[-_]?(?:q[1-4]|0[1-9]|1[0-2])|q[1-4][-_ ]?(?:19|20)\d\d|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[-_ ]?(?:(?:19|20)\d\d|\d\d)|(?:19|20)\d\d)(?=$|[_\s.-])/i.exec(key);
  if (!found) return undefined;
  const said = found[1]!.replace(/[_ ]/g, "-");
  const time = timeOf(said) ?? timeOf(said.replace("-", " ")) ?? timeOf(said.replace(/^([a-z]+)-?(\d+)$/i, "$1 $2")) ?? (/^(19|20)\d\d$/.test(said) ? { from: `${said}-01-01`, to: `${said}-12-31`, grain: "year" as const } : undefined);
  return time && { span: { from: time.from, to: time.to }, grain: time.grain, rest: key.replace(found[1]!, " ") };
}

export function periodOf(key: string, all: readonly string[]): { period: Period; figure: string } | undefined {
  const words = stems(key);
  const span = spanIn(key);
  // One year in a name may be part of it. Two columns that differ only there are two times.
  if (span) {
    const rest = stems(span.rest).join(" ");
    if (all.some((k) => k !== key && spanIn(k) && stems(spanIn(k)!.rest).join(" ") === rest)) return { period: { at: "span", span: span.span, grain: span.grain, said: humanize(key) }, figure: rest };
  }
  if (/opened|closed/i.test(key)) return undefined;
  const without = (w: string) => words.filter((x) => x !== w && !PERIOD_WORDS.has(x)).join(" ");
  for (const [at, list] of [["before", BEFORE], ["after", AFTER]] as const) {
    for (const w of list) {
      if (!words.includes(w)) continue;
      const rest = without(w);
      const mates = at === "before" ? (PAIRS[w] ?? []) : Object.keys(PAIRS).filter((b) => PAIRS[b]!.includes(w));
      const pair = all.some((k) => {
        if (k === key) return false;
        const other = stems(k);
        return mates.some((m) => (m === "" ? other.filter((x) => !PERIOD_WORDS.has(x)).join(" ") === rest && !other.some((x) => AFTER.includes(x) || BEFORE.includes(x)) : other.includes(m) && other.filter((x) => x !== m && !PERIOD_WORDS.has(x)).join(" ") === rest));
      });
      if (pair) return { period: { at, said: humanize(key) }, figure: rest };
    }
  }
  // "sales" beside "sales_last_month" is the later of the two.
  if (all.some((k) => k !== key && BEFORE.some((b) => PAIRS[b]!.includes("") && stems(k).includes(b) && stems(k).filter((x) => x !== b && !PERIOD_WORDS.has(x)).join(" ") === words.filter((x) => !PERIOD_WORDS.has(x)).join(" ")))) return { period: { at: "after", said: humanize(key) }, figure: words.filter((x) => !PERIOD_WORDS.has(x)).join(" ") };
  return undefined;
}

/** How a figure adds up, from its name. "Average order value" is a rate, whatever "value" is. */
export function addsUp(key: string, unit: string | undefined, beside: readonly string[] = []): Adds {
  const words = stems(key);
  const pieces = words.includes("pric") && !words.some((w) => WHOLE.has(w)) && [key, ...beside].flatMap(stems).some((w) => PIECE.has(w));
  // A price beside a quantity is of one piece. "Shares" of a post are counted, and a share is a part.
  if (pieces || unit === "%" || unit === "ratio" || unit?.startsWith("\u00b0") || words.some((w) => RATE.has(w) && !(w === "shar" && wordsIn(key).some((x) => /^shares$/i.test(x))))) return "rate";
  return words.some((w) => LEVEL.has(w)) || (words.includes("activ") && !/minute|hour|time|calori/i.test(key)) ? "level" : "sum";
}

/** "hours_to_close", "handling_minutes": what a length of time is counted in. "hourly" and "per_hour" are not lengths. */
function lengthIn(key: string): string | undefined {
  const w = /(?:^|[_\s-]|(?<=[a-z]))(hours|hrs|minutes|mins|seconds|secs)(?=$|[_\s-]|[A-Z])/i.exec(/(^|_)per_/i.test(key) ? "" : key)?.[1]?.toLowerCase();
  return w && (w[0] === "h" ? "h" : w[0] === "m" ? "min" : "s");
}

/** "high_c", "temp_f": degrees. A lone letter says so only beside a word that a temperature goes by. */
const degreesIn = (key: string): string | undefined => /^(?:.*_)?(?:temp|temperature|high|low|min|max|feels?_like|dew_?point)(?:_[a-z]+)?_(c|f)$/i.exec(key)?.[1]?.toUpperCase().replace(/^/, "\u00b0");

/** What the app says of a field. One inside others, "last_month.parcels", is what is said of each: "parcels" its unit and how it adds up, "last_month" what it is about. */
function saidOf(key: string, measures: Measures, keys: readonly string[]): Measures[string] | undefined {
  const own = (k: string) => (Object.hasOwn(measures, k) ? measures[k] : undefined);
  const whole = own(key);
  const path = key.split(".");
  if (whole || path.length < 2) return whole;
  // A field that has just that name is the one it was said of.
  const last = keys.includes(path.at(-1)!) ? undefined : own(path.at(-1)!);
  const about = [last, ...path.slice(0, -1).map(own)].flatMap((m) => m?.about ?? []).join(" ");
  // Its label is not taken: two months would go by the same one.
  const { label: _, about: __, ...rest } = last ?? {};
  return last || about ? { ...rest, ...(about ? { about } : {}) } : undefined;
}

function columnsOf(rows: readonly Row[], descriptor: DataDescriptor, outer: string | undefined, measures: Measures, cents = false): Column[] {
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const codes = keys.find((k) => currencyKey(k) && rows.some((r) => typeof r[k] === "string"));
  const held = codes ? [...new Set(rows.map((r) => r[codes]).filter((v): v is string => typeof v === "string"))] : [];
  const columns = keys.map((key): Column => {
    const note = descriptor.fields?.[key] || undefined;
    const said = saidOf(key, measures, keys);
    const there = rows.map((r) => r[key]).filter((v) => !absent(v));
    const some = there.filter((v) => !absent(v, true));
    const values = some.length ? some : there;
    const label = said?.label ?? note?.label ?? humanize(degreesIn(key) ? key.slice(0, -2) : key);
    const words = stems(key);
    const base = { key, label, ...(said?.about ? { about: said.about } : {}), stems: [...words.filter((w) => !CODES.has(w) && !MINOR.has(w)), ...(said?.also ?? []).flatMap(stems)] };
    if (!values.length) return { ...base, role: "other" };
    if (key === codes) return { ...base, role: "unit" };
    if (values.every((v) => typeof v === "boolean")) return { ...base, role: "flag" };
    if (values.every((v) => timeOf(v)) || (values.every((v) => fromEpoch(v)) && (note?.unit === "epoch" || /(_at|at|time|date|ts|on|created|updated)$/i.test(key) || (/_m?s$|_epoch$|_unix$/i.test(key) && values.every((v) => Number.isInteger(v)))))) return { ...base, role: "time" };
    if (values.every((v) => typeof v === "string" && monthOf(v)) && /month|period|mon$/i.test(key)) return { ...base, role: "time" };
    if (/(^|_)(year|yr)$/i.test(key) && values.every((v) => Number.isInteger(Number(v)) && Number(v) > 1900 && Number(v) < 2200)) return { ...base, role: "time" };
    const numeric = values.every((v) => figure(v) !== undefined);
    if (numeric && !said?.adds && !said?.unit && (isNameField(key) || /(^|_)(no|nr|num|code|zip|phone|lat|lng|lon)$/i.test(key))) return { ...base, role: "id" };
    if (numeric) {
      const currency = words.find((w) => CODES.has(w))?.toUpperCase() ?? (words.some((w) => MONEY.has(w)) || words.every((w) => MINOR.has(w) || PERIOD_WORDS.has(w) || BEFORE.includes(w) || AFTER.includes(w)) ? (codes ? (held.length === 1 && /^[A-Z]{3}$/.test(held[0]!) ? held[0] : undefined) : outer) : undefined);
      const small = words.some((w) => MINOR.has(w)) || (cents && currency !== undefined && !words.some((w) => CODES.has(w)));
      const own = words.map((w) => UNITS[w]).find(Boolean) ?? (currency ? undefined : (lengthIn(key) ?? degreesIn(key))) ?? (values.every((v) => typeof v === "string" && /%\s*$/.test(v)) ? "%" : undefined);
      const given = said?.unit ?? (note?.unit && note.unit !== "plain" ? note.unit : undefined) ?? (descriptor.measures?.includes(key) ? descriptor.unit : undefined);
      const unit = given ?? own ?? (currency ? `${currency}${small ? "/100" : ""}` : small ? "/100" : undefined);
      const time = periodOf(key, keys);
      return { ...base, role: "measure", adds: said?.adds ?? addsUp(key, unit, keys), ...(unit ? { unit } : {}), ...(time ? { period: time.period, figure: time.figure } : {}) };
    }
    if (values.every((v) => typeof v === "string")) {
      if (/(^|_)(id|uuid|guid|sha|hash|url|email)$/i.test(key) && !descriptor.key?.includes(key)) return { ...base, role: "id" };
      return { ...base, role: (values as string[]).some((v) => v.length > (/(name|title|label)$/i.test(key) ? 200 : 60)) ? "text" : "name" };
    }
    return { ...base, role: "other" };
  });
  // With nothing else to call the rows by, long names are what they are called.
  const long = columns.some((c) => c.role === "name" || c.role === "id") ? undefined : columns.find((c) => c.role === "text" && rows.every((r) => typeof r[c.key] === "string" && (r[c.key] as string).length <= 200) && new Set(rows.map((r) => r[c.key])).size === rows.length);
  return long ? columns.map((c) => (c === long ? { ...c, role: "name" as const } : c)) : columns;
}

/** Things that have lines, as an order does. Stems. */
const DEALS = new Set("order invoice booking cart basket shipment purchase transaction receipt quote bill payment".split(" ").flatMap(stems));
/** "order: 1001" in a list of orders, or in one with no name: a number each row has of its own. "orders: 12" is how many. */
function numbered(columns: Column[], rows: readonly Row[], list: string, given: Measures): Column[] {
  return columns.map((c) => {
    if (c.role !== "measure" || c.unit || saidOf(c.key, given, columns.map((x) => x.key)) || c.key.length < 3 || /s$/i.test(c.key) || rows.length < 2 || c.stems.some((w) => MONEY.has(w))) return c;
    const own = NAMELESS.test(list) ? /^(order|invoice|ticket|booking|shipment|case|issue)$/i.test(c.key) : stems(list).at(-1) === c.stems.join(" ");
    return own && new Set(rows.map((r) => r[c.key])).size === rows.length && rows.every((r) => Number.isInteger(r[c.key]) && (r[c.key] as number) >= 0) ? { ...c, role: "id" as const } : c;
  });
}
/** Marks a figure that stands on every row of the thing it belongs to: added up as it is, an order of three lines counts three times. */
function repeated(columns: Column[], rows: readonly Row[]): Column[] {
  const keys = columns.filter((c) => c.role === "id" || c.role === "name");
  const groups = new Map(keys.map((k) => { const of = new Map<string, Row[]>(); for (const r of rows) if (!isAbsent(r[k.key])) { const name = String(r[k.key]); const g = of.get(name); if (g) g.push(r); else of.set(name, [r]); } return [k.key, [...of.values()].filter((g) => g.length > 1)] as const; }));
  const one = (g: readonly Row[], key: string) => g.every((r) => r[key] === g[0]![key]);
  return columns.map((c) => {
    if (c.role !== "measure" || c.adds === "rate") return c;
    const words = stems(c.key);
    const per = keys.find((k) => {
      const own = stems(k.key).filter((w) => !["id", "no", "number", "code", "ref", "key", "name"].includes(w));
      const named = own.length > 0 && own.every((w) => words.includes(w)) && words.length > own.length;
      const total = k.role === "id" && words.every((w) => WHOLE.has(w)) && words.includes("total");
      const again = groups.get(k.key)!;
      const sure = k.role === "id" || own.some((w) => DEALS.has(w));
      if (!(named && again.length >= (sure ? 1 : 2)) && !(total && again.length > 1)) return false;
      // The same figure on another day is another figure.
      return again.every((g) => one(g, c.key) && columns.every((x) => x.role !== "time" || one(g, x.key)) && columns.some((x) => x !== c && !one(g, x.key)));
    });
    return per ? { ...c, once: per.key } : c;
  });
}

/** What a lookup was narrowed to, in words, and how many rows it was allowed. */
function scopeOf(input: unknown): { readonly scope: readonly { readonly label: string; readonly value: string }[]; readonly most?: number } {
  if (!isPlainObject(input)) return { scope: [] };
  let most: number | undefined;
  const scope = Object.entries(input).flatMap(([k, v]) => {
    if (/^(limit|top|take|first|count|(page|batch)_?size|per_?page|max_?(rows|results|items|records)?)$/i.test(k)) { if (typeof v === "number" && v > 0) most = v; return []; }
    if (/^(page|offset|cursor|skip|after|before_?cursor|sort|sort_?by|order|order_?by|direction|fields|select|columns|include|format)$/i.test(k)) return [];
    const said = (Array.isArray(v) ? v : [v]).filter((x) => typeof x === "string" || typeof x === "number" || typeof x === "boolean").map((x) => (typeof x === "boolean" ? (x ? "yes" : "no") : String(x).trim()));
    // A whole query or a paragraph is no name for what was left out.
    return said.length && said.length <= 6 && said.every((x) => x && x.length <= 40 && !/[<>{}\n]/.test(x)) ? [{ label: humanize(k), value: said.join(", ") }] : [];
  });
  return { scope, ...(most !== undefined ? { most } : {}) };
}

/** Whether something around the rows says that amounts are in hundredths: `"unit": "cents"`. */
function inCents(data: unknown, at: readonly string[]): boolean {
  let v: unknown = data;
  for (const step of [undefined, ...at]) {
    if (step !== undefined) v = isPlainObject(v) || Array.isArray(v) ? (v as Record<string, unknown>)[step] : undefined;
    if (isPlainObject(v) && Object.entries(v).some(([k, x]) => typeof x === "string" && /unit|scale|denomination|amounts?_in|money|format/i.test(k) && /\b(cents?|minor|pence)\b/i.test(x.replace(/_/g, " ")))) return true;
  }
  return false;
}

/** Opens a result as `readResult` does, and says what its columns are. */
export function sheetsOf(result: unknown, options: ReadOptions & { readonly measures?: Measures; readonly terms?: Terms; readonly today?: string | undefined; /** What the tool that gave the result was called with. */ readonly input?: unknown } = {}): Sheets {
  const { scope, most } = scopeOf(options.input);
  const { data, descriptors } = readResult(result, options);
  const sheets: Sheet[] = [];
  const facts: Fact[] = [];
  const outer = (at: readonly string[]): string | undefined => {
    let v: unknown = data;
    let found: string | undefined;
    for (const step of [undefined, ...at]) {
      if (step !== undefined) v = isPlainObject(v) || Array.isArray(v) ? (v as Record<string, unknown>)[step] : undefined;
      if (isPlainObject(v)) for (const [k, x] of Object.entries(v)) if (currencyKey(k) && typeof x === "string" && /^[A-Z]{3}$/.test(x)) found = x;
    }
    return found;
  };
  const seen = new Set<string>();
  for (const d of descriptors) {
    const at = parsePointer(d.path);
    const found = resolvePointer(data, d.path);
    if (!at.ok || found.state !== "present" || seen.has(d.path)) continue;
    seen.add(d.path);
    const value = found.value;
    if (Array.isArray(value)) {
      const all = value.filter(isPlainObject) as Row[];
      if (all.length !== value.length || !all.length) continue;
      const own = at.tokens.at(-1) ?? "rows";
      const given = options.measures ?? {};
      const columns = repeated(numbered(columnsOf(all, d, outer(at.tokens), given, inCents(data, at.tokens)), all, own, given), all);
      const names = columns.filter((c) => c.role === "name");
      const figures = columns.filter((c) => c.role === "measure" && c.adds !== "rate");
      // Every figure it has is what the others come to. One that is near by chance leaves the rest far off.
      const adds = (row: Row) => {
        const own = figures.flatMap((c) => { const n = figure(row[c.key]); return n === undefined ? [] : [{ n, rest: all.reduce((sum, x) => (x === row ? sum : sum + (figure(x[c.key]) ?? 0)), 0) }]; });
        return own.some(({ n }) => n !== 0) && own.every(({ n, rest }) => Math.abs(rest - n) <= Math.abs(n) * 0.001);
      };
      const kept = all.flatMap((r, i) => (names.some((c) => typeof r[c.key] === "string" && (TOTAL.test((r[c.key] as string).trim()) || (MAYBE.test((r[c.key] as string).trim()) && adds(r)))) ? [] : [i]));
      const nouns = new Set([...stems(at.tokens.at(-1) ?? ""), ...stems(d.label ?? "")]);
      for (const c of columns) if ((c.role === "id" || c.role === "name") && (c.key === d.key || columns[0] === c)) for (const w of c.stems) if (!["id", "name", "number", "code", "titl", "key", "label"].includes(w)) nouns.add(w);
      const holder = at.tokens.length ? resolvePointer(data, d.path.slice(0, d.path.lastIndexOf("/"))) : undefined;
      const beside = holder?.state === "present" && isPlainObject(holder.value) ? (holder.value as Row) : {};
      const partial = (most !== undefined && all.length >= most) || Object.entries(beside).some(([k, v]) => (v === true && /^has_?(more|next)/i.test(k)) || (typeof v === "number" && /^(total|total_?(count|results|items|records)|count)$/i.test(k) && v > all.length && v < 1e7));
      sheets.push({ path: d.path, /* What a chart of it would be called, "Trips by city", names no rows. */ label: (options.fixes?.[d.path] || undefined)?.label ?? (NAMELESS.test(own) ? "Results" : humanize(own)), nouns: [...nouns], columns, rows: kept.map((i) => all[i]!), at: kept, partial, ...(scope.length ? { scope } : {}), ...(options.terms ? { terms: termsOf(options.terms, columns, options.today) } : {}), ...(options.today ? { today: options.today } : {}) });
    } else if (d.kind === "metric") {
      const key = at.tokens.at(-1) ?? "result";
      const [column] = columnsOf([{ [key]: value }], d, outer(at.tokens), options.measures ?? {});
      if (column) facts.push({ path: d.path, column: { ...column, ...(d.unit ? { unit: d.unit } : {}), label: d.label ?? column.label }, value });
    } else if (isPlainObject(value)) {
      for (const column of columnsOf([value as Row], d, outer(at.tokens), options.measures ?? {})) if (typeof (value as Row)[column.key] !== "object") facts.push({ path: `${d.path}/${column.key.replace(/~/g, "~0").replace(/\//g, "~1")}`, column, value: (value as Row)[column.key] });
    }
  }
  return { data, sheets, facts };
}

/** Every field that says when. */
export const datesOf = (sheet: Sheet): Column[] => sheet.columns.filter((c) => c.role === "time");
