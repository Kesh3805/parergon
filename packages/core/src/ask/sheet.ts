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
import { readResult, type ReadOptions } from "../compose/read.js";
import { stems } from "./words.js";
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

const set = (words: string) => new Set(words.split(" "));
/** Stems. A figure whose name has one of these is worked out from others. */
const RATE = set("rate ratio percent average mean median price ctr cpc cpm cpa roas roi margin score rat grade gpa utilization utilisation occupancy uptim availability latency p50 p90 p95 p99 percentil speed pac temperature humidity age tenur probability confidenc % per discount_rate accuracy duration_avg position rank yield efficiency adr revpar aov arpu cvr churn_rate share latitud longitud");
const LEVEL = set("balanc stock inventory headcount onhand hand available outstand open_ticket employe member seat subscriber mrr arr backlog reserv capacity follower asset liability debt active");
const CODES = set("usd eur gbp inr jpy cad aud chf cny sek nok dkk nzd sgd brl mxn");
const MINOR = set("cent minor penny paisa pence");
const MONEY = set("revenu sale cost amount subtotal spend profit incom expens fee tax budget balanc refund mrr arr gmv pric pay bill charg salary payroll total valu payment rent gross net wag bonu payout premium");
const UNITS: Readonly<Record<string, string>> = { ms: "ms", percent: "%", "%": "%", kg: "kg", km: "km", kwh: "kWh", mwh: "MWh", kb: "kB", mb: "MB", gb: "GB", tb: "TB" };
const BEFORE = [["last"], ["previou"], ["prev"], ["prior"], ["befor"], ["old"], ["start"], ["open"], ["plan"], ["budget"], ["target"], ["baselin"], ["forecast"], ["py"], ["ly"]].map((w) => w[0]!);
const AFTER = [["this"], ["current"], ["curr"], ["now"], ["after"], ["new"], ["latest"], ["end"], ["close"], ["clos"], ["actual"], ["today"], ["cy"], ["ty"]].map((w) => w[0]!);
/** Each word for "before" goes with some for "after", so that "open" and "new" are no pair. */
const PAIRS: Readonly<Record<string, readonly string[]>> = {
  last: ["this", "current", "curr", "now", "latest", ""], previou: ["current", "this", "curr", "now", "latest", ""], prev: ["current", "this", "curr", "now", "latest", ""], prior: ["current", "this", "curr", "now", ""],
  befor: ["after"], old: ["new"], start: ["end"], open: ["close", "clos"], plan: ["actual"], budget: ["actual"], target: ["actual"], baselin: ["current", "actual"], forecast: ["actual"], py: ["cy", ""], ly: ["ty", ""],
};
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
  return /^-?(\d+|\d{1,3}(,\d{2,3})+)(\.\d+)?\s*%?$/.test(s) ? Number(s.replace(/[,%\s]/g, "")) : undefined;
}
const absent = (v: unknown) => v === null || v === undefined || (typeof v === "string" && /^(|n\/?a|null|none|-|–|—|unknown|pending|tbd)$/i.test(v.trim()));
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

function periodOf(key: string, all: readonly string[]): { period: Period; figure: string } | undefined {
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
export function addsUp(key: string, unit: string | undefined): Adds {
  const words = stems(key);
  if (unit === "%" || unit === "ratio" || unit?.startsWith("\u00b0") || words.some((w) => RATE.has(w))) return "rate";
  return words.some((w) => LEVEL.has(w)) ? "level" : "sum";
}

/** "hours_to_close", "handling_minutes": what a length of time is counted in. "hourly" and "per_hour" are not lengths. */
function lengthIn(key: string): string | undefined {
  const w = /(?:^|[_\s-]|(?<=[a-z]))(hours|hrs|minutes|mins|seconds|secs)(?=$|[_\s-]|[A-Z])/i.exec(/(^|_)per_/i.test(key) ? "" : key)?.[1]?.toLowerCase();
  return w && (w[0] === "h" ? "h" : w[0] === "m" ? "min" : "s");
}

/** "high_c", "temp_f": degrees. A lone letter says so only beside a word that a temperature goes by. */
const degreesIn = (key: string): string | undefined => /^(?:.*_)?(?:temp|temperature|high|low|min|max|feels?_like|dew_?point)(?:_[a-z]+)?_(c|f)$/i.exec(key)?.[1]?.toUpperCase().replace(/^/, "\u00b0");

function columnsOf(rows: readonly Row[], descriptor: DataDescriptor, outer: string | undefined, measures: Measures, cents = false): Column[] {
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const codes = keys.find((k) => currencyKey(k) && rows.some((r) => typeof r[k] === "string"));
  const held = codes ? [...new Set(rows.map((r) => r[codes]).filter((v): v is string => typeof v === "string"))] : [];
  return keys.map((key): Column => {
    const note = descriptor.fields?.[key] || undefined;
    const said = Object.hasOwn(measures, key) ? measures[key]! : undefined;
    const values = rows.map((r) => r[key]).filter((v) => !absent(v));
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
      const currency = words.find((w) => CODES.has(w))?.toUpperCase() ?? (words.some((w) => MONEY.has(w)) || words.every((w) => PERIOD_WORDS.has(w) || BEFORE.includes(w) || AFTER.includes(w)) ? (codes ? (held.length === 1 && /^[A-Z]{3}$/.test(held[0]!) ? held[0] : undefined) : outer) : undefined);
      const small = words.some((w) => MINOR.has(w)) || (cents && currency !== undefined && !words.some((w) => CODES.has(w)));
      const own = words.map((w) => UNITS[w]).find(Boolean) ?? (currency ? undefined : (lengthIn(key) ?? degreesIn(key))) ?? (values.every((v) => typeof v === "string" && /%\s*$/.test(v)) ? "%" : undefined);
      const given = said?.unit ?? (note?.unit && note.unit !== "plain" ? note.unit : undefined) ?? (descriptor.measures?.includes(key) ? descriptor.unit : undefined);
      const unit = given ?? own ?? (currency ? `${currency}${small ? "/100" : ""}` : small ? "/100" : undefined);
      const time = periodOf(key, keys);
      return { ...base, role: "measure", adds: said?.adds ?? addsUp(key, unit), ...(unit ? { unit } : {}), ...(time ? { period: time.period, figure: time.figure } : {}) };
    }
    if (values.every((v) => typeof v === "string")) {
      if (/(^|_)(id|uuid|guid|sha|hash|url|email)$/i.test(key) && !descriptor.key?.includes(key)) return { ...base, role: "id" };
      return { ...base, role: (values as string[]).some((v) => v.length > 60) ? "text" : "name" };
    }
    return { ...base, role: "other" };
  });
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
export function sheetsOf(result: unknown, options: ReadOptions & { readonly measures?: Measures; readonly today?: string | undefined } = {}): Sheets {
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
      const columns = columnsOf(all, d, outer(at.tokens), options.measures ?? {}, inCents(data, at.tokens));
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
      const partial = Object.entries(beside).some(([k, v]) => (v === true && /^has_?(more|next)/i.test(k)) || (typeof v === "number" && /^(total|total_?(count|results|items|records)|count)$/i.test(k) && v > all.length && v < 1e7));
      sheets.push({ path: d.path, /* A list with no name has a label made from its fields, "Trips by city", which names no rows. */ label: (at.tokens.length && !NAMELESS.test(at.tokens.at(-1)!) ? d.label : undefined) ?? "Results", nouns: [...nouns], columns, rows: kept.map((i) => all[i]!), at: kept, partial, ...(options.today ? { today: options.today } : {}) });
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
