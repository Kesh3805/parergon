/**
 * What a tool's result is drawn as, and what a developer should know about it. `ToolAnswer` draws what this returns,
 * so the two cannot disagree. Nothing here is a model, and nothing is sent anywhere.
 */
import { compose as layOut, readResult, type DataDescriptor, type FixProblem, type Fixes, type JsonValue, type Problem, type Reason } from "@parergon/core";
import { blueprintOf, CURRENCY, figure, locate, num, read, restOf, score, tells, type Spec } from "../packs/card.js";
import { businessCatalog, compose } from "../packs/index.js";

export interface InspectOptions {
  /**
   * What whole amounts of money are in, for all of the result: 2500 beside "USD" is $2,500 in one service and $25.00 in
   * the next. Until this or a fix says so, such amounts have no currency sign and make no receipt.
   */
  readonly amounts?: "whole" | "cents" | undefined;
  /** Corrections, as `readResult` takes them: `{ "/total": { unit: "USD/100" } }` for an amount in cents. */
  readonly fixes?: Fixes | undefined;
  /** With false, a result never becomes a finished card, such as a receipt. */
  readonly cards?: boolean | undefined;
}
export interface Inspected {
  /** The components it is drawn with, from the top. Empty when there is nothing to draw, and the fallback stands. */
  readonly draws: readonly string[];
  /** The finished card, when the result as a whole is something there is a card for. */
  readonly card?: { readonly type: string; readonly message: { readonly id: string; readonly parts: readonly object[] }; readonly data: JsonValue };
  /** What went wrong, when the tool said so in its data. It stands over the rest. */
  readonly error?: { readonly text: string; readonly message: { readonly id: string; readonly parts: readonly object[] } };
  /** What `ParergonMessage` takes, for the automatic layout. */
  readonly data: JsonValue;
  readonly descriptors: readonly DataDescriptor[];
  /** What should be looked at: an amount that may be in cents, a date nobody can read, a fix that fits nothing. */
  readonly problems: readonly Problem[];
  /** Why rows are a table where a chart might be expected. */
  readonly reasons: readonly Reason[];
}

type Row = Readonly<Record<string, unknown>>;
const isRow = (v: unknown): v is Row => typeof v === "object" && v !== null && !Array.isArray(v);
const step = (key: string) => key.replace(/~/g, "~0").replace(/\//g, "~1");
const steps = (path: string) => path.split("/").slice(1).map((t) => t.replace(/~1/g, "/").replace(/~0/g, "~"));

const NOTHING = Symbol("nothing");
const MCP = new Set(["content", "structuredContent", "isError", "_meta"]);
/** JSON that a tool sent as text. Any other text is words, and stays the app's to show. */
function parsed(text: string): unknown {
  if (!/^\s*[[{]/.test(text)) return NOTHING;
  try {
    return JSON.parse(text);
  } catch {
    return NOTHING;
  }
}
/** The data in what a tool gave back. A result of the Model Context Protocol is known by having its fields and no others. */
function dataOf(result: unknown): unknown {
  if (typeof result === "string") return parsed(result);
  if (typeof result !== "object" || result === null) return NOTHING;
  if (isRow(result) && Array.isArray(result["content"]) && Object.keys(result).every((k) => MCP.has(k)) && result["content"].every((c) => isRow(c) && typeof c["type"] === "string")) {
    if (result["isError"] === true) return NOTHING;
    if (isRow(result["structuredContent"])) return result["structuredContent"];
    const [only, ...others] = result["content"] as Row[];
    return only && !others.length && typeof only["text"] === "string" ? parsed(only["text"]) : NOTHING;
  }
  return Object.keys(result).length ? result : NOTHING;
}

const DECIMAL = /^-?\d{1,15}(\.\d{1,12})?$/;
/**
 * The same data with every sign of money made plain: a card reads "usd" and "108.50" as well, and the check on cents
 * does not. "12.00" has said that it is not in cents, so it is given a part of a unit. With `whole`, no figure has a part,
 * so that every amount is asked about. Only ever looked at, never drawn.
 */
function plainly(v: unknown, whole = false, depth = 0): unknown {
  if (depth > 12) return v;
  if (Array.isArray(v)) return v.map((x) => plainly(x, whole, depth + 1));
  if (isRow(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, typeof x === "string" && /^[a-z]{3}$/.test(x) && /^(currency|ccy|currency_?code)$/i.test(k) ? x.toUpperCase() : plainly(x, whole, depth + 1)]));
  if (typeof v === "string" && DECIMAL.test(v)) return whole ? Math.ceil(Number(v)) : Number(v) + (/\.0+$/.test(v) ? 0.5 : 0);
  return whole && typeof v === "number" ? Math.ceil(v) : v;
}

/** The data with the amounts at these paths in whole units. Nothing when a path leads to no amount: drawn as it is, that amount would be a hundred times too large. */
function inWhole(data: unknown, paths: readonly string[]): unknown {
  let missed = false;
  let found = 0;
  const at = (v: unknown, tokens: readonly string[]): unknown => {
    const [first, ...rest] = tokens;
    if (first === undefined) {
      if (v === null || v === undefined) return v;
      if (typeof v !== "number") return (missed = true), v;
      found++;
      return v / 100;
    }
    if (Array.isArray(v) && first === "*") return v.map((x) => at(x, rest));
    if (!isRow(v)) return (missed = true), v;
    if (!Object.hasOwn(v, first)) return v;
    return { ...v, [first]: at(v[first], rest) };
  };
  const out = paths.reduce((d, path) => {
    found = 0;
    const next = at(d, steps(path));
    missed ||= !found;
    return next;
  }, data);
  return missed ? NOTHING : out;
}

/**
 * Where a card shows amounts of money. A card knows that "delivery" is what it cost, which the name alone does not say, so
 * what the app says of its money has to reach those as well: in the card, and under "All fields".
 */
function pricesOf(record: unknown, spec: Spec, path: string, outer?: string): (readonly [path: string, value: unknown, currency: string | undefined])[] {
  if (!isRow(record)) return [];
  const currency = read(record, CURRENCY).currency ?? outer;
  return locate(record, spec).flatMap(([name, key]) => {
    if (key === undefined) return [];
    const [at, v] = [`${path}/${step(key)}`, record[key]];
    if (spec[name]!.is === "list") return Array.isArray(v) ? v.flatMap((x) => pricesOf(x, { ...PRICES, ...spec[name]!.of }, `${at}/*`, currency)) : [];
    return AMOUNT.has(name) && figure(v) ? [[at, v, currency] as const] : [];
  });
}

/** Where the result itself is, under names that hold nothing else: `{ "order": { … } }`. */
function wholeOf(data: unknown): string {
  let [path, v] = ["", data];
  for (let i = 0; i < 4 && isRow(v); i++) {
    const [key, ...others] = Object.keys(v);
    const inner = key === undefined ? undefined : v[key];
    if (others.length || typeof inner !== "object" || inner === null) break;
    [path, v] = [`${path}/${step(key!)}`, inner];
  }
  return path;
}

/**
 * What a record must have, any one of them, before it is taken for one of these with nobody asked. A name and a date are
 * in a user of your app and in a support case, and a list of prices with no total is not a receipt.
 */
const PROOF: Readonly<Record<string, readonly string[]>> = {
  Receipt: ["total"],
  Product: ["was", "stock", "rating", "brand"],
  Stay: ["checkIn", "night"],
  Flight: ["number", "carrier"],
  Quote: ["previous", "low", "high", "history"],
  Ledger: ["date"],
  Case: ["messages", "priority", "customer"],
  Recipe: ["steps", "serves", "minutes"],
  Menu: ["section"],
  Vitals: ["low", "high"],
  Listing: ["beds", "baths", "area"],
  Person: ["role", "company", "email", "phone"],
  Pass: ["seat", "gate", "holder", "section"],
  Match: ["homeScore", "awayScore", "league"],
};
/** The same by the name as it is written, where one of the card's other names is too common: a company has a history too. */
const NAMED: Readonly<Record<string, RegExp>> = { Parcel: /track|carrier|courier|shipment|deliver/i };
/** How much of a record a card has to show. The rest is under "All fields", and that should not be most of it. */
const SHARE = 1 / 3;
const SAMPLE = 50;
/** The cards' names for amounts of money, and the names of those in their rows. */
const AMOUNT = new Set("price was amount total subtotal shipping tax tip discount night deposit previous limit spent".split(" "));
/** Both, as a line may have a price for one and an amount for the line. */
const PRICES: Spec = { price: num(["unitPrice"]), amount: num(["lineTotal", "total", "subtotal"]) };

/** A card for the result as a whole. One that suits only a part of it would hide the rest. */
function cardFor(data: unknown, fixes: Fixes): (NonNullable<Inspected["card"]> & { readonly prices: ReturnType<typeof pricesOf> }) | undefined {
  const cents = Object.entries(fixes).flatMap(([path, fix]) => (fix && fix.unit?.endsWith("/100") ? [path] : []));
  const drawn = cents.length ? inWhole(data, cents) : data;
  if (drawn === NOTHING) return undefined;
  const path = wholeOf(drawn);
  const whole = steps(path).reduce<unknown>((v, k) => (v as Row)[k], drawn);
  const rows: readonly unknown[] = Array.isArray(whole) ? whole : [whole];
  let best: { readonly type: string; readonly shown: number } | undefined;
  for (const [type, entry] of Object.entries(businessCatalog)) {
    const plan = blueprintOf(entry);
    if (!plan || plan.many !== Array.isArray(whole) || !rows.length || !rows.every((r) => isRow(r) && score(r, plan.spec) > 0)) continue;
    const some = rows.slice(0, SAMPLE) as Row[];
    const proof = PROOF[type];
    const lists = Object.entries(plan.spec).filter(([, f]) => f.of && Object.keys(f.of).length);
    if (!some.every((r) => { const own = read(r, plan.spec); return lists.every(([k, f]) => own[k] === undefined || (own[k] as readonly unknown[]).every((x) => score(x, f.of!) > 0)); })) continue;
    // A parcel with no events yet may be on its way or not: a card would have to say which.
    if (Object.entries(plan.spec).some(([k, f]) => f.needed && f.is === "list" && some.some((r) => (read(r, plan.spec)[k] as readonly unknown[] | undefined)?.length === 0))) continue;
    const named = NAMED[type];
    if (!some.every((r) => tells(r, plan.spec) && (!named || Object.keys(r).some((k) => named.test(k)))) || (proof && !some.every((r) => { const own = read(r, plan.spec); return proof.some((k) => own[k] !== undefined); }))) continue;
    // Null and empty fields have nothing to hide.
    const shown = Math.min(...some.map((r) => { const found = score(r, plan.spec); return found / (found + restOf(r, plan.spec).length); }));
    if (shown >= SHARE && shown > (best?.shown ?? 0)) best = { type, shown };
  }
  return best && { prices: rows.flatMap((r) => pricesOf(r, blueprintOf(businessCatalog[best.type]!)!.spec, Array.isArray(whole) ? `${path}/*` : path)), type: best.type, message: { id: "answer", parts: [{ type: "surface", id: "answer", surface: compose("answer", [{ node: { type: best.type, props: { data: { path } } } }]) }] }, data: drawn as JsonValue };
}

/** Only where a unit has a hundred parts. Dinars have a thousand, so `amounts` cannot speak for them. */
const digits = (currency: string) => new Intl.NumberFormat("en-US", { style: "currency", currency }).resolvedOptions().maximumFractionDigits;
const hundredths = (currency: string) => digits(currency) === 2;
const CODE = /^[A-Z]{3}(\/100)?$/;
const signed = (all: readonly DataDescriptor[]) => all.some((d) => CODE.test(d.unit ?? "") || Object.values(d.fields ?? {}).some((f) => f && CODE.test(f.unit ?? "")));
const figures = (v: unknown): boolean => (typeof v === "object" && v !== null ? Object.values(v).some(figures) : typeof v === "number" || (typeof v === "string" && DECIMAL.test(v)));
const asked = (data: unknown, fixes: Fixes): FixProblem[] => {
  const out: FixProblem[] = [];
  readResult(data, { fixes, onProblem: (p) => p.reason === "cents-or-whole" && out.push(p) });
  return out;
};

/** An error that came as data, and where its words are. A record with a status of "failed" may be what was asked for, so that is none. */
function errorIn(data: unknown): readonly [path: string, text: string] | undefined {
  if (!isRow(data)) return undefined;
  const { error, message } = data;
  const inner = isRow(error) ? error["message"] : undefined;
  const failed = data["ok"] === false || data["success"] === false || data["status"] === "error" || error === true;
  const [path, text] = typeof error === "string" ? ["/error", error] : inner !== undefined ? ["/error/message", inner] : failed ? ["/message", message] : ["", undefined];
  return typeof text === "string" && text.trim() ? [path, text] : undefined;
}

export function inspectResult(result: unknown, { amounts, fixes: own = {}, cards = true }: InspectOptions = {}): Inspected {
  const given = dataOf(result);
  if (given === NOTHING) return { draws: [], data: null, descriptors: [], problems: [], reasons: [] };
  const money = amounts ? asked(plainly(given, true), own).filter((p) => p.currency && (amounts === "whole" || hundredths(p.currency))) : [];
  // A label for an amount does not take back what it is in. Only a unit of its own, or leaving it out, does.
  const fixes: Record<string, Fixes[string]> = { ...own };
  for (const p of money) if (own[p.path] !== false) fixes[p.path] = { unit: amounts === "cents" ? `${p.currency}/100` : p.currency!, ...(own[p.path] || undefined) };
  // An amount that may be a hundred times too large has no sign in the automatic layout. In a receipt it would have one.
  const unsure = asked(plainly(given), fixes);
  let found = cards && !unsure.length ? cardFor(given, fixes) : undefined;
  if (found && amounts === "cents") {
    const left = found.prices.filter(([path]) => fixes[path] !== false && !(fixes[path] || undefined)?.unit);
    const codes = left.map(([, , c]) => (c !== undefined && /^[a-z]{3}$/i.test(c) ? c.toUpperCase() : undefined));
    const lost = left.filter(([path], i) => { const c = codes[i]; return c === undefined || (digits(c) !== 0 && !hundredths(c)) || left.some(([p], j) => p === path && codes[j] !== c); });
    if (lost.length) {
      found = undefined;
      // Nobody can divide these: no currency is named, it has no hundredths, or there are two of them under one name.
      for (const path of new Set(lost.map(([at]) => at))) unsure.push({ path, reason: "cents-or-whole" });
    }
    else if (left.length) {
      left.forEach(([path], i) => { fixes[path] = { ...(fixes[path] || undefined), unit: hundredths(codes[i]!) ? `${codes[i]}/100` : codes[i]! }; });
      found = cardFor(given, fixes);
    }
  }
  const card = found && { type: found.type, message: found.message, data: found.data };
  const problems: Problem[] = [];
  const wrong = card ? undefined : errorIn(given);
  // Said once, over the rest.
  if (wrong) fixes[wrong[0]] = false;
  const { data, descriptors, reasons } = readResult(given, { fixes, onProblem: (p) => problems.push(p) });
  for (const p of unsure) if (!problems.some((q) => q.path === p.path && q.reason === p.reason)) problems.push(p);
  if (amounts && !signed(descriptors) && figures(given)) problems.push({ path: "", reason: "no-amounts" });
  const nodes = Object.values(layOut({ messageId: "answer", data, descriptors }).surface?.nodes ?? {}).map((n) => n.type);
  const error = wrong && { text: wrong[1], message: { id: "error", parts: [{ type: "surface", id: "error", surface: compose("error", [{ node: { type: "Callout", props: { title: "The tool reported an error", text: wrong[1], tone: "danger" } } }]) }] } };
  return { draws: card ? [card.type] : [...(error ? ["Callout"] : []), ...nodes.filter((t) => !["Stack", "Row", "Grid", "Card", "Tabs"].includes(t))], ...(card ? { card } : {}), ...(error ? { error } : {}), data, descriptors, problems, reasons };
}
