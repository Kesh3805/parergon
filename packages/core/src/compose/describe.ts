/**
 * Descriptors from the data alone, for a result nobody has described yet. Fixed rules, no model.
 *
 * It says only what the names and values show. A unit comes from a field's own name ("latencyMs"), or
 * from a currency or a unit beside it, and is left out when neither says. Two things a chart would get
 * wrong keep the rows in a table: measures whose units may differ, and rows in more than one currency.
 * A layout that would leave a field out is not chosen, or the rows follow it as evidence. Rows are never
 * called parts of a whole: nothing in them shows that none is missing or counted twice.
 *
 * The output is plain JSON: print it, correct it, and keep it as your own.
 */
import { formatPointer } from "../bindings/pointer.js";
import { resolvePointer } from "../bindings/resolve.js";
import { isYearField } from "../catalog/format.js";
import { BLOCKED_KEYS, isPlainObject } from "../protocol/guards.js";
import type { JsonValue, Part } from "../protocol/types.js";
import { humanize } from "./compose.js";
import { buildManifest, defined } from "./manifest.js";
import { DEFAULT_COMPOSE_BUDGETS, type DataDescriptor, type ManifestField } from "./types.js";

type Row = Readonly<Record<string, unknown>>;
type Grain = NonNullable<DataDescriptor["time"]>["grain"];

const MAX_DEPTH = 4;
const MAX_DESCRIPTORS = 12;
const MAX_CHARTS = 3;
/** Objects read before it stops. Parsed JSON is far below this; an object that holds itself many times is not. */
const MAX_VISITS = 2_000;

const set = (words: string) => new Set(words.split(" "));
/** Names that hold a result and say nothing about it. */
const WRAPPERS = set("data items results result rows records response payload output list values edges nodes");
/** How a result was fetched, not what it says. A limit is one of these only beside another: on its own it may be a credit limit. */
const PAGING = set("page perpage pagesize offset startat maxresults cursor nextcursor hasmore");
const MONEY = set("revenue sales price cost costs amount subtotal spend profit income expenses fee fees tax budget balance refund refunds mrr arr gmv");
/** Money when nothing else is named: "total" and "amount paid", but not "total errors" or "hours spent". */
const VAGUE = set("total paid spent");
/** Makes a figure out of money that is not money: "percent of sales". */
const RATIO = set("pct percent percentage ratio rate share count number units");
const CODES = set("usd eur gbp inr jpy cad aud chf cny sek nok dkk nzd sgd brl mxn");
const SUFFIXES: Readonly<Record<string, string>> = { ms: "ms", pct: "%", percent: "%", percentage: "%", kg: "kg", km: "km", kwh: "kWh" };
/** Dates that belong to a thing: rows with one of these are a list of things, and not a trend. */
const EVENTS = set("created updated seen modified joined born birth due signup expires pushed published started ended closed opened placed shipped");
const CLOCK = set("time timestamp ts date day week month hour at dt");
const PERIODS = ["day", "week", "month", "quarter", "year"] as const;
const DONE = set("done completed complete checked finished");

const wordsOf = (name: string): string[] => name.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const has = (name: string, words: ReadonlySet<string>) => wordsOf(name).some((w) => words.has(w));
const names = (key: string) => /(^|[_-])id$|[a-z0-9]I[dD]$/.test(key) || /(number|code|status|zip|phone|sku|cursor)$/i.test(key) || isYearField(key);
/** A moment as a count of seconds. Bars of these would compare nothing. */
const epoch = (name: string, v: unknown) => typeof v === "number" && v >= 1e9 && (has(name, EVENTS) || has(name, CLOCK));
/** An amount kept as text, as databases send decimals. It is not a name for anything. */
const numeric = (v: unknown) => typeof v === "string" && /^-?\d[\d,]*(\.\d+)?%?$/.test(v.trim());
/** Capitals only. Payment services that write "usd" send cents under a plain name, and a hundred times too much is worse than no sign. */
const isCode = (v: unknown): v is string => typeof v === "string" && /^[A-Z]{3}$/.test(v);

const isCurrencyField = (name: string) => /^(iso)?currency(code)?$/.test(wordsOf(name).join(""));
/** The currency written here, whatever it looks like, or else the one around it. One that cannot be used still hides the outer one. */
const currencyIn = (value: Row, outer: unknown): unknown => Object.entries(value).find(([k, v]) => isCurrencyField(k) && v != null)?.[1] ?? outer;

/** The last word says what a name is: "sales tax" is money, and "total errors", "refund rate" and "cost micros" are not. */
function isMoney(name: string): boolean {
  const all = wordsOf(name);
  const words = all.includes("per") ? all.slice(0, all.indexOf("per")) : all;
  if (words.length === 0 || words.some((w) => RATIO.has(w))) return false;
  return MONEY.has(words.at(-1)!) || words.every((w) => MONEY.has(w) || VAGUE.has(w));
}

function unitOf(name: string, currency: string | undefined): string | undefined {
  const last = wordsOf(name).at(-1) ?? "";
  if (CODES.has(last)) return last.toUpperCase();
  if (last === "cents") return currency && `${currency}/100`;
  if (Object.hasOwn(SUFFIXES, last)) return SUFFIXES[last];
  return currency !== undefined && isMoney(name) ? currency : undefined;
}

/** A field's name, without the unit its value is shown with. "Cents" stays when no currency is known. */
function labelFor(name: string, unit: string | undefined): string {
  const said = humanize(name);
  const words = wordsOf(name);
  const last = words.at(-1) ?? "";
  return unit !== undefined && words.length > 1 && (CODES.has(last) || last === "cents" || Object.hasOwn(SUFFIXES, last)) ? said.slice(0, said.lastIndexOf(" ")) : said;
}

/** How far apart dates are: what the field is called, or else how they are written. */
function grainOf(name: string, value: unknown): Grain {
  const v = String(value);
  const named = PERIODS.find((p) => p === wordsOf(name).at(-1));
  return named ?? (v.length === 4 ? "year" : v.includes("Q") ? "quarter" : v.includes("W") ? "week" : v.length === 7 ? "month" : "day");
}

/** The nearest name that says something: "orders" for /data/orders/items, and nothing for /data/items. */
const nameOf = (tokens: readonly string[]) => [...tokens].reverse().find((t) => !WRAPPERS.has(t.toLowerCase()) && !/^\d+$/.test(t));

function describeRows(rows: readonly Row[], tokens: readonly string[], outer: unknown): DataDescriptor[] {
  const path = formatPointer(tokens);
  const entry = buildManifest(rows, [{ path: "", kind: "table" }]).entries[0];
  const own = nameOf(tokens);
  const label = humanize(own ?? tokens.at(-1) ?? "results");
  // Rows past the engine's limits are still named, so that drawing them reports why they are missing.
  if (entry?.status === "invalid") return [{ path, kind: "table", label }];
  const fields = entry?.fields;
  if (!fields?.length) return [];
  const shown = fields.filter((f) => f.type !== "other" && f.type !== "mixed" && f.type !== "null" && f.name !== "unit" && !isCurrencyField(f.name));
  const said = shown.filter((f) => !names(f.name));
  // Rows that keep what they say one level down, as GraphQL edges do. A table of their cursors would pass for the answer.
  if (said.length === 0 && fields.some((f) => f.type === "other")) return [];

  // A row that does not say is not the same as the others, unless something around the rows says it for them.
  const codes = new Set(rows.map((r) => currencyIn(r, outer)));
  const units = new Set(rows.map((r) => r["unit"] ?? undefined));
  const [code] = codes;
  const [rowUnit] = units;
  const currency = isCode(code) ? code : undefined;

  const distinct = (f: ManifestField) => !f.nullable && new Set(rows.map((r) => r[f.name])).size === rows.length;
  const text = (f: ManifestField) => f.type === "string" && !rows.some((r) => numeric(r[f.name]));
  // "2024" could be a year or a part number, so only a field called a year is one.
  const dated = (f: ManifestField) => (isYearField(f.name) ? f.type === "date" || f.type === "number" : f.type === "date" && !names(f.name) && !rows.some((r) => String(r[f.name]).length === 4));
  const things = said.some((f) => text(f) && distinct(f));
  const time = shown.find((f) => !things && !has(f.name, EVENTS) && dated(f) && distinct(f));
  const numbers = said.filter((f) => f.type === "number" && f !== time && !rows.some((r) => epoch(f.name, r[f.name])));
  const key = shown.find((f) => text(f) && distinct(f)) ?? shown.find((f) => names(f.name) && f !== time && f.type !== "boolean" && distinct(f));
  const table = (extra: { readonly [K in keyof DataDescriptor]?: DataDescriptor[K] | undefined }): DataDescriptor => defined({ path, kind: "table" as const, label, key: key?.name, whole: false, ...extra }) as DataDescriptor;

  // Money in two currencies on one axis would set 500 dollars below 90,000 yen.
  if (codes.size > 1 || units.size > 1) return [table({ measures: [] })];

  /** Whether drawing only these would lose something. A row's own id, and a unit the drawing already carries, are not lost. */
  const loses = (drawn: readonly ManifestField[], carried: readonly (string | undefined)[] = []) =>
    fields.some((f) => {
      if (f.type === "other" || f.type === "null" || f.name === "id" || drawn.includes(f)) return false;
      if (f.name === "unit") return !carried.includes(String(rowUnit));
      return !isCurrencyField(f.name) || currency === undefined || !carried.some((u) => u?.startsWith(currency));
    });

  // Things to do and things that happen, when there is nothing else to say about them.
  const texts = said.filter((f) => text(f) && !f.nullable);
  const marks = said.filter((f) => !f.nullable && (f.type === "date" || (f.type === "boolean" && has(f.name, DONE))));
  if (texts.length === 1 && marks.length === 1 && !loses([...texts, ...marks])) return [{ path, kind: "list", label }];

  // A unit beside the figure is about it only when there is one figure. Beside a price, "kg" is what the price is for.
  const beside = numbers.length === 1 && typeof rowUnit === "string" && rowUnit !== "" && (isCode(rowUnit) || !isMoney(numbers[0]!.name)) ? rowUnit : undefined;
  const unit = (name: string) => unitOf(name, currency) ?? beside;

  // Measures known to share a unit share a chart. One whose unit is not known has a chart of its own.
  const groups: { unit: string | undefined; fields: string[] }[] = [];
  for (const { name } of numbers) {
    const u = unit(name);
    const same = u === undefined ? undefined : groups.find((g) => g.unit === u);
    if (same) same.fields.push(name);
    else groups.push({ unit: u, fields: [name] });
  }

  if (time && groups.length > 0 && groups.length <= MAX_CHARTS && rows.length >= 2) {
    const values = rows.map((r) => r[time.name] as string | number);
    const each = (test: (a: string | number, b: string | number) => boolean) => values.every((v, i) => i === 0 || (String(v).length === String(values[0]).length && test(values[i - 1]!, v)));
    // No grain is finer than a day, so several readings in one day stay in a table.
    const apart = new Set(values.map((v) => String(v).slice(0, 10))).size === rows.length;
    // Dollars, for each kilogram: the rows name a second unit that the axis could not say.
    const agree = typeof rowUnit !== "string" || groups.every((g) => g.unit === undefined || g.unit === rowUnit);
    // Newest first is how a database gives them. Any other order is somebody's own, and stays a table.
    if (apart && agree && (each((a, b) => a < b) || each((a, b) => a > b))) {
      const grain = grainOf(time.name, values[0]);
      // Dates written in full may be a day apart or a month, so "by day" is only said when the field says it.
      const by = grain === "day" && wordsOf(time.name).at(-1) !== "day" ? "date" : grain;
      const lines = groups.map((g) => defined({ path, kind: "series" as const, label: `${g.fields.map((f) => labelFor(f, g.unit)).join(" and ")} by ${by}`, unit: g.unit, time: { field: time.name, grain }, measures: g.fields }) as DataDescriptor);
      return loses([time, ...numbers], groups.map((g) => g.unit)) ? [...lines, table({ role: "evidence", measures: [] })] : lines;
    }
  }

  // Beside a table one set of bars is enough: the measures with a unit that is known, or the only one there is.
  const group = groups.find((g) => g.unit !== undefined) ?? (groups.length === 1 ? groups[0] : undefined);
  if (!group) return [table({ measures: [] })];
  return [table({ unit: group.unit, measures: group.fields, ...(own === undefined && numbers.length === 1 && key ? { label: `${labelFor(group.fields[0]!, group.unit)} by ${humanize(key.name).toLowerCase()}` } : {}) })];
}

/** Says what is in `data`, for automatic mode. Lists of plain values are left out: there is nothing to call them. */
export function describeData(data: unknown): DataDescriptor[] {
  const out: DataDescriptor[] = [];
  let figures = 0;
  let visits = 0;
  const walk = (value: unknown, tokens: readonly string[], outer: unknown): void => {
    if (tokens.length > MAX_DEPTH || out.length >= MAX_DESCRIPTORS || ++visits > MAX_VISITS) return;
    if (Array.isArray(value)) {
      if (value.length > 0 && value.every(isPlainObject)) out.push(...describeRows(value as readonly Row[], tokens, outer));
      return;
    }
    if (!isPlainObject(value)) {
      if (tokens.length === 0 && typeof value === "number" && Number.isFinite(value)) out.push({ path: "", kind: "metric", label: "Result" });
      return;
    }
    const around = currencyIn(value, outer);
    const currency = isCode(around) ? around : undefined;
    const entries = Object.entries(value).filter(([k]) => !BLOCKED_KEYS.has(k));
    const nested = entries.filter(([, v]) => typeof v === "object" && v !== null);
    const word = (k: string) => wordsOf(k).join("");
    const paged = entries.some(([k]) => PAGING.has(word(k)));
    // A request that worked goes without saying. One that failed does not. And a page may be "/home".
    const fetched = ([k, v]: [string, unknown]) => (/^(ok|success)$/.test(word(k)) && v === true) || (word(k) === "page" ? typeof v === "number" : PAGING.has(word(k))) || (word(k) === "limit" && paged);
    // A currency that cannot be used is still a fact about the amount beside it.
    const facts = entries.filter((e) => e[1] !== null && typeof e[1] !== "object" && !(isCurrencyField(e[0]) && isCode(e[1])) && !(nested.length > 0 && fetched(e)));
    const numbers = facts.filter(([k, v]) => typeof v === "number" && !names(k));
    const empty = nested.length === 0 && entries.some(([, v]) => v === null);
    const own = nameOf(tokens);
    if (numbers.length > 0 && numbers.length === facts.length && !empty && figures + numbers.length <= DEFAULT_COMPOSE_BUDGETS.maxKpis) {
      figures += numbers.length;
      for (const [k] of numbers) {
        const unit = unitOf(k, currency);
        const said = labelFor(k, unit);
        out.push(defined({ path: formatPointer([...tokens, k]), kind: "metric" as const, label: own === undefined ? said : `${humanize(own)}: ${said.toLowerCase()}`, unit }) as DataDescriptor);
      }
    } else if (facts.length > 0) {
      const money = numbers.map(([k]) => k).filter((k) => unitOf(k, currency) === currency);
      out.push(defined({ path: formatPointer(tokens), kind: "record" as const, label: own === undefined ? "Details" : humanize(own), ...(currency && money.length ? { unit: currency, measures: money } : {}) }) as DataDescriptor);
    }
    for (const [k, v] of nested) walk(v, [...tokens, k], around);
  };
  walk(data, [], undefined);
  return out.slice(0, MAX_DESCRIPTORS);
}

/** What each tool returns, with paths from its own output. "auto" works them out from the output. */
export type ToolDescriptions = Readonly<Record<string, readonly DataDescriptor[] | "auto">>;

/**
 * Descriptors for the tool results in a message, wherever its calls put them. Only results you
 * trusted are in the message's data, so only those are described. When a call repeats a label of
 * an earlier one, all of its labels are numbered: "Revenue (2)". Its `factId`s are numbered with them,
 * so that a second answer is not taken for the first one said again.
 */
export function toolDescriptors(message: { readonly parts?: readonly Part[]; readonly data?: JsonValue }, tools: ToolDescriptions): DataDescriptor[] {
  const used = new Map<string, number>();
  return (message.parts ?? []).flatMap((part) => {
    if (part.type !== "tool" || part.dataPath === undefined || !Object.hasOwn(tools, part.toolName)) return [];
    const said = tools[part.toolName]!;
    const at = part.dataPath;
    const output = resolvePointer(message.data, at);
    const list = said === "auto" ? describeData(output.state === "present" ? output.value : undefined) : said;
    // Without a label or a path of its own, a part would be named after the end of its path here: the call's id.
    const labels = list.map((d) => d.label ?? (d.path.split("/").at(-1) || humanize(part.toolName)));
    const nth = 1 + Math.max(0, ...labels.map((l) => used.get(l) ?? 0));
    for (const l of labels) used.set(l, nth);
    return list.map((d, i) => ({ ...d, path: at + d.path, label: nth > 1 ? `${labels[i]} (${nth})` : labels[i]!, ...(nth > 1 && d.factId !== undefined ? { factId: `${d.factId} (${nth})` } : {}) }));
  });
}
