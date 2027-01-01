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
import { humanize, isNameField, isYearField } from "../catalog/format.js";
import { BLOCKED_KEYS, isPlainObject } from "../protocol/guards.js";
import type { JsonValue, Part } from "../protocol/types.js";
import { MAX_BAR_CATEGORIES } from "./compose.js";
import { buildManifest, defined, isPlainList } from "./manifest.js";
import { DEFAULT_COMPOSE_BUDGETS, type DataDescriptor, type FieldNote, type ManifestField } from "./types.js";

type Row = Readonly<Record<string, unknown>>;
type Grain = NonNullable<DataDescriptor["time"]>["grain"];

const MAX_DEPTH = 4;
const MAX_DESCRIPTORS = 24;
const MAX_CHARTS = 3;
const TOTAL = /^(((grand|sub)[ -]?)?totals?|overall|all( .+)?|global|worldwide)$/i;
/** What marks a value as not measured yet. */
const EXPECTED = /^(forecast|projected|projection|estimated?|budget|target|planned|provisional|preliminary)$/i;
/** Measures further apart than this do not share an axis: the smaller would lie flat along the bottom. */
const MOST_APART = 10;
/** A gap this many times the usual one is not one step along a line. */
const LONG_GAP = 4;
/** Objects read before it stops. Parsed JSON is far below this; an object that holds itself many times is not. */
const MAX_VISITS = 1_000;

/** Whether a value can be read whole in a cell. It stops counting at a few hundred parts, so one that holds itself costs nothing. */
const MAX_WHOLE = 300;
function short(value: unknown): boolean {
  let left = MAX_WHOLE;
  const fits = (v: unknown, depth: number): boolean => --left >= 0 && depth < 11 && (typeof v === "string" ? v.length <= 2_000 : typeof v !== "object" || v === null || Object.values(v).every((x) => fits(x, depth + 1)));
  return fits(value, 0);
}

export const set = (words: string) => new Set(words.split(" "));
/** Names that hold a result and say nothing about it. */
const WRAPPERS = set("data items results result rows records response payload output list values edges nodes");
/** Over figures, these say only that figures follow. */
const FIGURES = /^(metrics|stats|statistics|summary)$/i;
/** How a result was fetched, not what it says. A limit is one of these only beside another: on its own it may be a credit limit. */
const PAGING = set("page perpage pagesize offset startat maxresults cursor nextcursor hasmore");
/** How many there are. Beside all of them, it says nothing their rows do not. */
const COUNT = set("count total totalcount totalresults resultcount numresults");
/** Says that there is more than what is shown, which a reader must know: 4 rows of 47 are not the invoices. */
const goesOn = (name: string, v: unknown, shown: number) => {
  if (v !== true && !(typeof v === "number" && v > 1)) return false;
  const word = wordsOf(name).join("");
  return (v === true && /^has(more|next(page)?)$/.test(word)) || (typeof v === "number" && ((/^(pagecount|totalpages|pages|numpages)$/.test(word) && v > 1) || ((COUNT.has(word) || /^(itemcount|totalitems|totalrecords|recordcount)$/.test(word)) && shown > 0 && v > shown)));
};
/** An object that only says where in a list this result is. */
const isPaging = (name: string, v: unknown, shown: number) => isPlainObject(v) && (/^(pagination|paging|page_?info)$/i.test(name) || (/^page$/i.test(name) && Object.values(v).every((x) => x === null || typeof x === "number")) || (/^meta$/i.test(name) && Object.keys(v).every((k) => PAGING.has(wordsOf(k).join("")) || COUNT.has(wordsOf(k).join(""))))) && !Object.entries(v).some(([k, x]) => goesOn(k, x, shown));
export const MONEY = set("revenue sales price cost costs amount subtotal spend profit income expenses fee fees tax budget balance refund refunds mrr arr gmv");
/** Money when nothing else is named: "total" and "amount paid", but not "total errors" or "hours spent". */
const VAGUE = set("total paid spent");
/** Makes a figure out of money that is not money: "percent of sales". */
const RATIO = set("pct percent percentage ratio rate share count number units");
export const CODES = set("usd eur gbp inr jpy cad aud chf cny sek nok dkk nzd sgd brl mxn");
const SUFFIXES: Readonly<Record<string, string>> = { ms: "ms", pct: "%", percent: "%", percentage: "%", kg: "kg", km: "km", kw: "kW", cm: "cm", m2: "m²", kmh: "km/h", mph: "mph", c: "°C", f: "°F", kwh: "kWh", kb: "kB", mb: "MB", gb: "GB", tb: "TB" };
/** One letter is a unit only after one of these: "temp_c" is degrees, and "plan_c" is not. */
const DEGREES = set("temp temperature");
const SIZES = set("kb mb gb tb");
/** Counts of things that come with an amount: not amounts themselves, so nothing about them needs a currency. */
const COUNTED = set("items count quantity qty units number nights days hours minutes guests people seats orders users customers visits sessions population clicks impressions views leads tickets downloads calls messages parcels");
/** The order things come in. Counting up by one, it is not an amount of anything. */
const ORDINAL = set("step position pos rank order no nr number index seq sequence stage stop place");
/** A cell with more than this is read, not looked up. */
const LONG = 40;
/** Dates that belong to a thing: rows with one of these are a list of things, and not a trend. */
const EVENTS = set("created updated seen modified joined born birth due signup expires pushed published started ended closed opened placed shipped posted");
const CLOCK = set("time timestamp ts date day week month hour at dt");
/** Sums so far, and changes, beside plain amounts: the same unit, and not the same kind of figure. */
const RUNNING = set("ytd mtd qtd wtd cumulative running");
const CHANGE = set("change delta diff difference growth lift");
const PERIODS = ["day", "week", "month", "quarter", "year"] as const;
const DONE = set("done completed complete checked finished");

const wordsOf = (name: string): string[] => name.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const has = (name: string, words: ReadonlySet<string>) => wordsOf(name).some((w) => words.has(w));
/** By its name it is a number of things, and no money. */
export const countsThings = (name: string): boolean => has(name, COUNTED);
const names = (key: string) => isNameField(key) || /(status|cursor|attempt)$|^(lat|lon|lng|latitude|longitude)$|^cost_?center$/i.test(key);
/** A moment as a count of seconds, or of milliseconds between 2014 and 2036 under any name. Bars of these would compare nothing. */
const epoch = (name: string, v: unknown): boolean => typeof v === "number" && v >= 1e9 && (moment(name, v) || has(name, EVENTS) || has(name, CLOCK) || (Number.isInteger(v) && v > 1.4e12 && v < 2.1e12));
const MOMENT = set("at time timestamp ts date start end created updated modified expires expiry attempt due since until");
/** A moment sure enough to be written as a date: seconds or milliseconds between 2008 and 2039, under a name that ends as one. A length of time is not. */
const moment = (name: string, v: unknown) => Number.isInteger(v) && MOMENT.has(wordsOf(name).at(-1) ?? "") && !/elapsed|duration|total|response|cpu|(up|down|run|wait)_?time/i.test(name) && [1, 1000].some((n) => (v as number) >= 1.2e9 * n && (v as number) < 2.2e9 * n);
const whole = (v: unknown, from: number, to: number) => Number.isInteger(v) && (v as number) >= from && (v as number) <= to;
const YEARS = set("year yr yob born built founded established vintage");
/** A year by its name: 1871 in "built_from". It is never an amount. */
const yearIn = (name: string, v: unknown) => (wordsOf(name).some((w) => YEARS.has(w)) || /((^|_)(from|to|since|until)|[a-z](From|To|Since|Until))$/.test(name)) && whole(v, 1000, 2100);
/** Whether the rows are named after the field that tells them apart: "regions" by region. Their heading can then say what is compared. */
const plural = (own: string, key: string) => {
  const [many, one] = [own, key].map((n) => wordsOf(n).join(""));
  return many === `${one}s` || many === `${one}es` || many === one!.replace(/y$/, "ies");
};
/** Codes that are written in digits. "900,031" is no supplier. */
const CODED = set("no nr num mrn barcode ean upc gtin isbn pin lot batch serial ref account iban lat lng lon latitude longitude");
const isCoded = (name: string) => CODED.has(wordsOf(name).at(-1) ?? "");
/**
 * How numbers that have no unit are written. Whole ones as they came: 5060, 1987 and 4410 may be a port, a year and a
 * cost centre, and no list of names tells them all from amounts. A wrong comma misleads, and a missing one does not.
 * Orders and visits are counted, and a count is an amount.
 */
const TALLIED = set("total totals stars forks votes likes followers subscribers results records rows points comments replies issues projects sales");
const counted = (name: string) => [COUNTED, TALLIED].some((s) => s.has(wordsOf(name).at(-1) ?? ""));
const writtenAs = (name: string, values: readonly unknown[]): [string, FieldNote][] => {
  const figures = values.filter((v): v is number => typeof v === "number");
  if (!figures.length || values.some((v) => v != null && typeof v !== "number")) return [];
  if (figures.every((v) => v >= 1.2e9) && figures.every((v) => moment(name, v))) return [[name, { unit: "epoch" }]];
  if (isNameField(name)) return [];
  return isCoded(name) || figures.every((v) => names(name) || (!counted(name) && Number.isInteger(v) && figures.some((x) => Math.abs(x) >= 1000))) ? [[name, { unit: "plain" }]] : [];
};
/** An amount kept as text, as databases send decimals. It is not a name for anything. */
const numeric = (v: unknown) => typeof v === "string" && /^-?\d[\d,]*(\.\d+)?%?$/.test(v.trim());
/** Capitals only. Payment services that write "usd" send cents under a plain name, and a hundred times too much is worse than no sign. */
const isCode = (v: unknown): v is string => typeof v === "string" && /^[A-Z]{3}$/.test(v);

const isCurrencyField = (name: string) => /^((iso)?currency(code)?|ccy)$/.test(wordsOf(name).join(""));
/** The currency written here, whatever it looks like, or else the one around it. One that cannot be used still hides the outer one. */
const currencyIn = (value: Row, outer: unknown): unknown => Object.entries(value).find(([k, v]) => isCurrencyField(k) && v != null)?.[1] ?? outer;

const HIGH = set("high");
const LOW = set("low");
const TRADED = set("open opening close closing");
/** What may stand beside "price" or "high" in the name of a quote. Anything else, as in "priority high", makes it something else. */
const MARKET = set("day daily intraday week month year all time session regular market adj adjusted previous prev current last latest share stock trade");
const WEATHER = set("temp temps temperature temperatures weather rain humidity wind forecast conditions sky snow sunrise sunset celsius fahrenheit");
const PRICED = set("price");
const NO_QUOTES: ReadonlySet<string> = new Set();

/**
 * Which of "high", "low", "open" and "close" are prices here. Beside a currency they may as well be deals, tickets
 * or a day's temperatures, and a sign on one of those misleads. So they are amounts only with all of this: a price
 * in the same object, or a close that is no whole number and has no other amount beside it; a part of a unit in one
 * of them, as a count has none; and in every row, no low above a price and no high below one.
 */
function quotesOf(rows: readonly Row[]): ReadonlySet<string> {
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  const found = new Set<string>();
  // Fields that `tidy` brought up belong with those from the same object: "quote.high" and "quote.price".
  const home = (name: string) => name.slice(0, name.lastIndexOf(".") + 1);
  const wordOf = (name: string) => {
    const words = wordsOf(name.slice(home(name).length)).filter((w) => !/^\d+[dwmy]$/.test(w));
    return words.slice(0, -1).every((w) => MARKET.has(w)) ? (words.at(-1) ?? "") : "";
  };
  for (const at of new Set(keys.filter((k) => HIGH.has(wordOf(k)) || LOW.has(wordOf(k)) || TRADED.has(wordOf(k))).map(home))) {
    const beside = keys.filter((k) => home(k) === at);
    if (beside.some((k) => has(k, WEATHER))) continue;
    const some = (words: ReadonlySet<string>) => beside.filter((k) => words.has(wordOf(k)));
    const [highs, lows, traded, prices] = [some(HIGH), some(LOW), some(TRADED), some(PRICED)];
    const quotes = [...highs, ...lows, ...traded];
    const values = (r: Row, names: readonly string[]) => names.map((k) => r[k]).filter((v) => typeof v === "number");
    const parts = (names: readonly string[]) => rows.some((r) => values(r, names).some((v) => v > 1 && !Number.isInteger(v)));
    const closes = traded.filter((k) => /^clos/.test(wordOf(k)));
    const priced = prices.some((k) => rows.some((r) => typeof r[k] === "number")) ? quotes.length > traded.length || closes.length > 0 : parts(closes) && !beside.some((k) => isMoney(k));
    // Yesterday's close may be outside today's range.
    const between = [...prices, ...traded].filter((k) => !/prev/i.test(k));
    const ordered = rows.every((r) => {
      const [high, low, mid] = [values(r, highs), values(r, lows), values(r, between)];
      return Math.max(...low) <= Math.min(...mid, ...high) && Math.max(...mid) <= Math.min(...high) && [...high, ...low, ...mid].every((v) => v >= 0);
    });
    if (priced && parts(quotes) && ordered) for (const k of quotes) found.add(k);
  }
  return found;
}

/** The last word says what a name is: "sales tax" is money, and "total errors", "refund rate" and "cost micros" are not. */
const QUALIFIED = set("invoiced confirmed quoted agreed actual planned expected original old new current previous final before after");
function isMoney(name: string, quotes = NO_QUOTES): boolean {
  if (quotes.has(name)) return true;
  const all = wordsOf(name);
  const words = all.includes("per") ? all.slice(0, all.indexOf("per")) : [...all];
  if (words.length === 0 || words.some((w) => RATIO.has(w))) return false;
  // "Unit price invoiced" is a price as much as the unit price beside it.
  while (words.length > 1 && QUALIFIED.has(words.at(-1)!)) words.pop();
  return MONEY.has(words.at(-1)!) || words.every((w) => MONEY.has(w) || VAGUE.has(w));
}

/** The unit a name ends in. What an amount is for is not its unit: "price per gb". And "revenue gb" and "users gb" may be Great Britain's. */
function suffixOf(name: string): string | undefined {
  const words = wordsOf(name);
  const last = words.at(-1) ?? "";
  if (last.length === 1 && !DEGREES.has(words.at(-2) ?? "")) return undefined;
  return !Object.hasOwn(SUFFIXES, last) || words.includes("per") || (SIZES.has(last) && (has(name, MONEY) || has(name, COUNTED))) ? undefined : SUFFIXES[last];
}

function unitOf(name: string, currency: string | undefined, quotes?: ReadonlySet<string>): string | undefined {
  const last = wordsOf(name).at(-1) ?? "";
  if (CODES.has(last)) return last.toUpperCase();
  if (last === "cents") return currency && `${currency}/100`;
  const suffix = suffixOf(name);
  if (suffix) return suffix;
  return currency !== undefined && isMoney(name, quotes) ? currency : undefined;
}

const minor = new Map<string, boolean>();
/** Under these names a code says what a figure is about, not what it is in: `inverse_rates.JPY` is in dollars, and `decimals.JPY` is no money at all. */
const NO_AMOUNT = set("rates rate inverse decimals digits precision counts count shares share weights weight percent change changes");
const bareCode = (name: string, own: string | undefined) => CODES.has(wordsOf(name).join("")) && wordsOf(own ?? "").some((w) => NO_AMOUNT.has(w));
/** Whether a currency has a smaller unit. Yen has none, so a whole number of yen is that many yen. */
function hasCents(currency: string): boolean {
  let known = minor.get(currency);
  if (known === undefined) minor.set(currency, (known = new Intl.NumberFormat("en-US", { style: "currency", currency }).resolvedOptions().maximumFractionDigits !== 0));
  return known;
}

/** Whether this field's unit comes from the code beside it and nothing else. */
const borrowed = (name: string, currency: string | undefined, quotes?: ReadonlySet<string>) => currency !== undefined && !CODES.has(wordsOf(name).at(-1) ?? "") && unitOf(name, currency, quotes) === currency;

/**
 * Whether the amounts a currency code covers are whole units or might be cents. 124050 beside "USD" is $124,050 in
 * one service and $1,240.50 in the next, and nothing in it tells them apart. One amount with a part of a unit
 * settles it for all that code covers. A price does not, beside amounts that are all whole: usage is billed at a
 * quarter of a cent, and nobody is billed a quarter of a cent. `open` is what a fix has not settled either.
 */
interface Scale {
  readonly known: boolean;
  readonly open: boolean;
}
const PRICE = set("price unit per rate each");
const SETTLED: Scale = { known: true, open: false };
function scaleOf(value: unknown, currency: string | undefined, tokens: readonly string[], fixed: (tokens: readonly string[]) => boolean): Scale {
  if (currency === undefined || !hasCents(currency)) return SETTLED;
  let known = false;
  let open = false;
  let whole = false;
  let priced = false;
  let visits = 0;
  const look = (v: unknown, at: readonly string[], top: boolean, quotes?: ReadonlySet<string>): void => {
    if (known || at.length > tokens.length + MAX_DEPTH * 2 || ++visits > MAX_VISITS * 10) return;
    if (Array.isArray(v)) {
      const all = quotesOf(v.filter(isPlainObject));
      return v.forEach((item) => look(item, [...at, "*"], top, all));
    }
    if (!isPlainObject(v)) return;
    // Something with another currency is measured by itself.
    if (!top && ![undefined, currency].includes(currencyIn(v, undefined) as string)) return;
    const own = quotes ?? quotesOf([v]);
    for (const [k, inner] of Object.entries(v)) {
      if (typeof inner === "number") {
        if (!borrowed(k, currency, own)) continue;
        const price = has(k, PRICE);
        if (!Number.isInteger(inner)) price ? (priced = true) : (known = true);
        else if (inner !== 0 && !price) whole = true;
        if (!open && !fixed([...at, k])) open = true;
      } else if (typeof inner === "object" && inner !== null) look(inner, [...at, k], false);
    }
  };
  look(value, tokens, true);
  return known || (priced && !whole) ? SETTLED : { known, open };
}

/** 0.042 under "conversion_pct" is 4.2% or 0.042%, and nothing says which. */
const unclear = (unit: string | undefined, values: readonly unknown[]) => unit === "%" && values.some((v) => !Number.isInteger(v)) && values.every((v) => Math.abs(Number(v)) <= 1);

/** Whether dates come at about the same pace. Ones that cannot be measured are taken to. */
function evenly(values: readonly (string | number)[]): boolean {
  const at = values.map((v) => (typeof v === "number" ? v : Date.parse(v)));
  const gaps = at.slice(1).map((t, i) => Math.abs(t - at[i]!));
  const usual = [...gaps].sort((a, b) => a - b)[Math.floor((gaps.length - 1) / 2)]!;
  return !gaps.some((g) => g > usual * LONG_GAP);
}

/** Whether the first or last row adds up the others, whatever it is called. Too few rows would do so by chance. */
function sumsUp(rows: readonly Row[], fields: readonly string[]): boolean {
  if (rows.length < 4) return false;
  const adds = (at: number) =>
    fields.every((f) => {
      const all = rows.map((r) => Number(r[f] ?? 0));
      const rest = all.reduce((a, b) => a + b, 0) - all[at]!;
      return rest !== 0 && Math.abs(rest - all[at]!) <= Math.abs(rest) * 1e-9;
    });
  return adds(0) || adds(rows.length - 1);
}

/** Short forms that stand for one word whatever is around them. "inv", "prod", "desc" and "no" do not, so they stay as they are. */
const SHORT = new Map(Object.entries({ amt: "amount", qty: "quantity", cust: "customer", acct: "account", addr: "address", dept: "department", emp: "employee", mgr: "manager", txn: "transaction", pmt: "payment", usr: "user", yr: "year" }));
/** What has a name. After anything else "nm" may be nanometres or nautical miles. */
const NAMED = set("customer account department employee manager user first last middle full company vendor supplier product item city state country file");

/** A field's name in words, with a short form spelled out when it has one reading: "cust_nm" is "Customer name". One word for one word. */
function speak(name: string): string {
  // "CH-1" is somebody's own code for a thing.
  if (/^[A-Z]+[-_.]?\d[\w.-]*$/.test(name)) return name;
  const parts = name.replace(/([a-z0-9])([A-Z])/g, "$1 $2").split(/[\s._-]+/);
  let before = "";
  return humanize(
    parts
      .map((part, i) => {
        const word = part.toLowerCase();
        // "due_dt" is a date. "dt" alone may be a step in time, and "dv_dt" is a rate.
        const said = word === "nm" && NAMED.has(before) ? "name" : word === "dt" && i === parts.length - 1 && before.length > 2 ? "date" : (SHORT.get(word) ?? part);
        before = said.toLowerCase();
        return said;
      })
      .join(" "),
  );
}

/** A field's name, without the unit its value is shown with. "Cents" stays when no currency is known. */
function labelFor(name: string, unit: string | undefined, said = speak(name)): string {
  const words = wordsOf(name);
  const last = words.at(-1) ?? "";
  const short = unit !== undefined && unit !== "plain" && words.length > 1 && (CODES.has(last) || last === "cents" || suffixOf(name)) ? said.slice(0, said.lastIndexOf(" ")) : said;
  // "p95_ms" is a time. Nothing says of what.
  return /^p\d{2,3}$/i.test(short) && (unit === "ms" || unit === "s") ? `${short} time` : short;
}

/** Says too little by itself: a "name" or a "status" is always something's. */
const BARE = set("id name value amount status type date time code count currency key label title number text unit total");
/** Holds a row's fields and says nothing about them. */
const HOLDERS = set("attributes properties fields details document node");

/** What to call the fields whose own name says it badly: ones from further down, and ones written short. */
function called(names: readonly string[]): ReadonlyMap<string, string> {
  const found = new Map(endings(names));
  for (const name of names) {
    const label = speak(name);
    // Beside a field already called that, the short form is what tells them apart.
    if (!found.has(name) && label !== humanize(name) && !names.some((other) => other !== name && (found.get(other) ?? speak(other)).toLowerCase() === label.toLowerCase())) found.set(name, label);
  }
  return found;
}

/**
 * What to call fields that `tidy` brought up from further down: the end of the path, as much of it as tells them
 * from the other fields. "Air temperature" for data.instant.details.air_temperature, but "Customer name".
 */
function endings(names: readonly string[]): ReadonlyMap<string, string> {
  if (!names.some((name) => name.includes("."))) return new Map();
  const paths = names.map((name) => {
    const parts = name.split(".");
    return parts.length <= MAX_DEPTH * 2 && parts.every((p) => p === p.trim() && p !== "") ? parts : [name];
  });
  const end = (parts: readonly string[], n: number) => parts.slice(-n).join(".");
  const seen = new Map<string, number>();
  for (const parts of paths)
    for (let n = 1; n <= parts.length; n++) {
      const tail = end(parts, n).toLowerCase();
      seen.set(tail, (seen.get(tail) ?? 0) + 1);
    }
  return new Map(
    paths.flatMap((parts, i): [string, string][] => {
      if (parts.length < 2) return [];
      const last = wordsOf(parts.at(-1)!);
      let n = parts.length > 2 || last.length > 1 ? 1 : 2;
      if (last.length < 2 && BARE.has(last[0] ?? "")) n = 2;
      if (HOLDERS.has(parts.at(-2)!.toLowerCase())) n = 1;
      while (n < parts.length && seen.get(end(parts, n).toLowerCase())! > 1) n++;
      return [[names[i]!, speak(end(parts, n)).replace(/\b(\w+)( \1)+\b/gi, "$1")]];
    }),
  );
}

/** How far apart dates are: what the field is called, or else how they are written. */
function grainOf(name: string, value: unknown): Grain {
  const v = String(value);
  const named = PERIODS.find((p) => p === wordsOf(name).at(-1));
  return named ?? (v.length === 4 ? "year" : v.includes("Q") ? "quarter" : v.includes("W") ? "week" : v.length === 7 ? "month" : "day");
}

/** The nearest name that says something: "orders" for /data/orders/items, and nothing for /data/items. */
const nameOf = (tokens: readonly string[]) => [...tokens].reverse().find((t) => !WRAPPERS.has(t.toLowerCase()) && !/^\d+$/.test(t));

/**
 * What a developer knows and the data does not say. `label` and `unit` are about a value, or about one field
 * of every row; `unit: null` takes a guessed unit away. `table: true` keeps rows out of a chart. `false` leaves
 * a part out of the answer. That is about what is shown: it does not protect anything.
 */
export type Fix = false | { readonly label?: string; readonly unit?: string | null; readonly table?: true };
/** By path, with "*" for every row: `{ "/orders/*\/amt": { "label": "Amount", "unit": "USD" } }`. */
export type Fixes = Readonly<Record<string, Fix>>;
/**
 * A fix that was not used, and why. Or, with "cents-or-whole", one that is needed: the amounts at `path` are whole
 * numbers beside a currency, and may be cents. They have no currency sign until a fix gives their unit, as "USD"
 * or as "USD/100".
 *
 * The others are about the data. "not-a-date" is the first value, with its row, that is not written as the other
 * dates in its field are, so no line can be drawn. "nested-rows" are rows with nothing at their own level: `tidy`,
 * or `readResult`, opens them. "not-shown" is a part past how deep, or how much, is looked at.
 */
export interface FixProblem {
  readonly path: string;
  /** "no-amounts" comes from `ToolAnswer` only: it was told what amounts are in, and nothing is known to be one. */
  readonly reason: "nothing-there" | "not-a-number" | "mixed-currencies" | "cents-or-whole" | "not-a-date" | "nested-rows" | "not-shown" | "no-amounts";
  /** With "cents-or-whole", the currency beside the amounts. */
  readonly currency?: string;
}

/** Why rows are a table and not a line, or not bars. Noted where the choice is made, so that it cannot say otherwise. */
export interface Reason {
  /** Where the rows are. */
  readonly path: string;
  readonly not: "line" | "bars";
  readonly because:
    | "asked"
    | "one-row"
    | "stray-date"
    | "dates-repeat"
    | "several-a-day"
    | "out-of-order"
    | "uneven-dates"
    | "expected-beside-actual"
    | "second-unit"
    | "too-many-figures"
    | "mixed-currencies"
    | "units-unknown"
    | "holds-its-total"
    | "nothing-names-a-row"
    | "too-many-rows"
    | "rows-say-more";
}

interface Fixing {
  readonly why: (tokens: readonly string[], not: Reason["not"], because: Reason["because"]) => void;
  /** The fix for a path. Asking marks it as used. */
  readonly of: (tokens: readonly string[]) => Fix | undefined;
  /** Whether a fix gives, or takes away, the unit at a path. */
  readonly has: (tokens: readonly string[]) => boolean;
  readonly problem: (tokens: readonly string[], reason: FixProblem["reason"], currency?: string) => void;
}

/** What is worked out about fields, under what a fix says of them. */
function merged(fixed: DataDescriptor["fields"], ...found: readonly (readonly [string, FieldNote])[][]): DataDescriptor["fields"] {
  const out: Record<string, FieldNote | false> = { ...fixed };
  for (const [name, note] of found.flat()) if (out[name] !== false) out[name] = { ...note, ...(out[name] || undefined) };
  return Object.keys(out).length ? out : fixed;
}

/** The fields that say one thing for each run of rows, when the others are what one outer row held: "lines.sku" beside "order". The first tells the runs apart. */
function outerOf(rows: readonly Row[], names: readonly string[]): readonly string[] | undefined {
  const [lead] = names;
  if (rows.length < 2 || lead === undefined) return undefined;
  const starts = rows.flatMap((r, i) => (i === 0 || r[lead] !== rows[i - 1]![lead] ? [i] : []));
  if (starts.length === rows.length || new Set(starts.map((i) => rows[i]![lead])).size < starts.length) return undefined;
  for (const field of new Set(names.filter((n) => n.includes(".")).map((n) => n.split(".")[0]!))) {
    const outer = names.filter((n) => !n.startsWith(`${field}.`));
    if (outer[0] === lead && rows.every((r, i) => starts.includes(i) || outer.every((n) => r[n] === rows[i - 1]![n]))) return outer;
  }
  return undefined;
}

/** What to say about single fields, or nothing when there is nothing to say. A unit that `refuses` is reported and left out. */
function notes(fields: readonly string[], fixOf: (name: string) => Fix | undefined, refuses: (name: string) => FixProblem["reason"] | undefined, report: (name: string, reason: FixProblem["reason"]) => void): DataDescriptor["fields"] {
  const said = fields.flatMap((name): [string, FieldNote][] => {
    const fix = fixOf(name);
    if (fix === undefined) return [];
    const reason = fix && fix.unit != null ? refuses(name) : undefined;
    if (reason) report(name, reason);
    return [[name, fix && defined({ label: fix.label, unit: (reason ? undefined : fix.unit) ?? undefined })]];
  });
  return said.length ? Object.fromEntries(said) : undefined;
}

const WRITTEN = /^\d{4}-\d\d(-\d\d([T ].*)?)?$/;
/** The first value that breaks a field of dates. What "03/04/2026" means cannot be known, so it is told and not guessed. */
function strayDate(rows: readonly Row[], name: string, found: (row: number) => void): void {
  const isWritten = (r: Row) => typeof r[name] === "string" && WRITTEN.test(r[name]);
  const count = rows.filter(isWritten).length;
  if (count >= 2 && count * 2 > rows.length) {
    const row = rows.findIndex((r) => r[name] != null && !isWritten(r));
    if (row >= 0) found(row);
  }
}

function describeRows(rows: readonly Row[], tokens: readonly string[], outer: unknown, scale: Scale, fixing: Fixing): DataDescriptor[] {
  const path = formatPointer(tokens);
  const whole = fixing.of(tokens) || undefined;
  const fixes = new Map<string, Fix | undefined>();
  const fixOf = (name: string): Fix | undefined => {
    if (!fixes.has(name)) fixes.set(name, fixing.of([...tokens, "*", name]));
    return fixes.get(name);
  };
  const entry = buildManifest(rows, [{ path: "", kind: "table" }]).entries[0];
  const own = nameOf(tokens);
  const label = whole?.label ?? speak(own ?? tokens.at(-1) ?? "results");
  // Rows past the engine's limits are still named, so that drawing them reports why they are missing.
  if (entry?.status === "invalid") return [{ path, kind: "table", label }];
  const all = entry?.fields;
  if (!all?.length) return [];
  const fields = all.filter((f) => fixOf(f.name) !== false);
  if (!fields.length) return [];
  // A layout looks for a name among all the text there is, so it is told which text is left.
  const left = fields.length < all.length ? { dimensions: fields.filter((f) => f.type === "string" && f.name !== "unit").map((f) => f.name) } : {};
  const shown = fields.filter((f) => f.type !== "other" && f.type !== "list" && f.type !== "mixed" && f.type !== "null" && f.name !== "unit" && !isCurrencyField(f.name));
  const said = shown.filter((f) => !names(f.name));
  // Rows that keep what they say one level down, as GraphQL edges do. A table of their cursors would pass for the answer.
  if (said.length === 0 && fields.some((f) => f.type === "other")) return fixing.problem(tokens, "nested-rows"), [];
  let stray = false;
  for (const f of fields)
    if (f.type === "string")
      strayDate(rows, f.name, (row) => {
        stray = true;
        fixing.problem([...tokens, String(row), f.name], "not-a-date");
      });

  // A row that does not say is not the same as the others, unless something around the rows says it for them.
  const codes = new Set(rows.map((r) => currencyIn(r, outer)));
  const units = new Set(rows.map((r) => r["unit"] ?? undefined));
  const [code] = codes;
  const [rowUnit] = units;
  const currency = codes.size === 1 && isCode(code) ? code : undefined;
  const unsure = !(rows.some((r) => currencyIn(r, undefined) !== undefined) ? scaleOf(rows, currency, tokens, fixing.has) : scale).known;
  // One unit over rows that name several would be wrong for some of them, so the fix waits and says so.
  const mixed = codes.size > 1 || units.size > 1;
  const quotes = quotesOf(rows);
  // A currency its amounts already carry as a sign is not said again.
  const signed = (name: string): Fix | undefined => fixOf(name) ?? (currency !== undefined && isCurrencyField(name) && shown.some((f) => f.type === "number" && unitOf(f.name, currency, quotes) === currency && !(unsure && borrowed(f.name, currency, quotes))) ? false : undefined);
  // Rows that `tidy` brought out of the rows that held them. What is the outer row's own is its heading, or its total would stand beside each part.
  const heading = outerOf(rows, fields.map((f) => f.name));
  const within = (name: string) => (heading && !heading.includes(name) ? name.slice(name.indexOf(".") + 1) : name);
  const inside = heading ? called(all.map((f) => f.name).filter((n) => !heading.includes(n)).map(within)) : undefined;
  const short = new Map(called(all.map((f) => f.name)));
  if (inside) for (const { name } of all) if (within(name) !== name) short.set(name, inside.get(within(name)) ?? humanize(within(name)));
  const fixed = notes(
    all.map((f) => f.name),
    signed,
    (name) => (mixed ? "mixed-currencies" : all.find((f) => f.name === name)!.type !== "number" ? "not-a-number" : undefined),
    (name, reason) => fixing.problem([...tokens, "*", name], reason),
  );
  const moments = fields.flatMap((f) => ((fixOf(f.name) || undefined)?.unit === undefined && unitOf(f.name, currency, quotes) === undefined ? writtenAs(f.name, rows.map((r) => r[f.name])) : []));
  const about = merged(fixed, [...short].map(([name, label]) => [name, { label }]), moments);

  const distinct = (f: ManifestField) => !f.nullable && new Set(rows.map((r) => r[f.name])).size === rows.length;
  const text = (f: ManifestField) => f.type === "string" && !rows.some((r) => numeric(r[f.name]));
  // "2024" could be a year or a part number, so only a field called a year is one.
  const dated = (f: ManifestField) => (isYearField(f.name) ? f.type === "date" || f.type === "number" : f.type === "date" && !names(f.name) && !rows.some((r) => String(r[f.name]).length === 4));
  const things = said.some((f) => text(f) && distinct(f));
  const time = shown.find((f) => !things && !has(f.name, EVENTS) && dated(f) && distinct(f));
  const counts = (f: ManifestField) => ORDINAL.has(wordsOf(f.name).at(-1) ?? "") && rows.length > 1 && rows.every((r, i) => r[f.name] === Number(rows[0]![f.name]) + i) && Number(rows[0]![f.name]) <= 1;
  const numbers = said.filter((f) => f.type === "number" && f !== time && !counts(f) && !isCoded(f.name) && !rows.some((r) => epoch(f.name, r[f.name]) || yearIn(f.name, r[f.name])));
  // "Harbour Foods" says more than "pay_81".
  const key = said.find((f) => text(f) && distinct(f)) ?? shown.find((f) => text(f) && distinct(f)) ?? shown.find((f) => names(f.name) && f !== time && f.type !== "boolean" && distinct(f));
  // A day over its fixtures: the first thing each row says, when rows that say the same are together and most say it again.
  const [lead] = shown;
  const runs = lead ? rows.filter((r, i) => i === 0 || r[lead.name] !== rows[i - 1]![lead.name]).length : 0;
  const headed = lead && !lead.nullable && lead.type !== "boolean" && shown.length > 2 && runs > 1 && runs * 1.5 <= rows.length && runs === new Set(rows.map((r) => r[lead.name])).size && (lead.type !== "number" || has(lead.name, CLOCK)) ? lead : undefined;
  const table = (extra: { readonly [K in keyof DataDescriptor]?: DataDescriptor[K] | undefined }): DataDescriptor => defined({ path, kind: "table" as const, label, key: key?.name, group: headed?.name, whole: false, fields: about, ...left, ...extra }) as DataDescriptor;

  const headedBy = (notes: DataDescriptor["fields"]) => table({ group: heading![0], measures: [], fields: merged(notes, heading!.map((name) => [name, { group: true }])) });

  // Money in two currencies on one axis would set 500 dollars below 90,000 yen.
  if (mixed) return numbers.length && fixing.why(tokens, "bars", "mixed-currencies"), [heading ? headedBy(about) : table({ measures: [] })];

  /** Whether drawing only these would lose something. A row's own id, and a unit the drawing already carries, are not lost. */
  const loses = (drawn: readonly ManifestField[], carried: readonly (string | undefined)[] = []) =>
    fields.some((f) => {
      if (f.type === "null" || f.name === "id" || drawn.includes(f)) return false;
      if (f.name === "unit") return !carried.includes(String(rowUnit));
      return !isCurrencyField(f.name) || currency === undefined || !carried.some((u) => u?.startsWith(currency));
    });

  // Things to do and things that happen, when there is nothing else to say about them.
  const texts = said.filter((f) => text(f) && !f.nullable);
  const marks = said.filter((f) => !f.nullable && (f.type === "date" || (f.type === "boolean" && has(f.name, DONE))));
  if (fields.length === all.length && texts.length === 1 && marks.length === 1 && !loses([...texts, ...marks])) return [{ path, kind: "list", label }];

  // A unit beside the figure is about it only when there is one figure. Beside a price, "kg" is what the price is for.
  const beside = numbers.length === 1 && typeof rowUnit === "string" && rowUnit !== "" && (isCode(rowUnit) || !isMoney(numbers[0]!.name, quotes)) ? rowUnit : undefined;
  const unit = (name: string) => {
    const said = (fixOf(name) || undefined)?.unit;
    if (said !== undefined) return said ?? undefined;
    if (unsure && borrowed(name, currency, quotes)) return void fixing.problem([...tokens, "*", name], "cents-or-whole", currency);
    const guess = unitOf(name, currency, quotes) ?? beside;
    return unclear(guess, rows.map((r) => r[name]).filter((v) => v != null)) ? undefined : guess;
  };
  /** Fields whose unit is shown with each value are not named after it as well: "Latency" over 212 ms. */
  const spoken = (fields: readonly string[], u: string | undefined): DataDescriptor["fields"] => {
    const shorter = fields.filter((f) => !(fixed?.[f] || undefined)?.label && labelOf(f, u) !== humanize(f)).map((f): [string, FieldNote] => [f, { ...(about?.[f] || undefined), label: labelOf(f, u) }]);
    return shorter.length ? { ...about, ...Object.fromEntries(shorter) } : about;
  };
  const labelOf = (name: string, u: string | undefined) => (fixOf(name) || undefined)?.label ?? labelFor(name, u, short.get(name) ?? humanize(name));

  // Measures known to share a unit share a chart, if they are of a size. One whose unit is not known has a chart of its own.
  const groups: { unit: string | undefined; sort: number; fields: string[]; most: number }[] = [];
  for (const { name } of numbers) {
    const u = unit(name);
    const most = Math.max(...rows.map((r) => Math.abs(Number(r[name] ?? 0))));
    const sort = has(name, RUNNING) ? 1 : has(name, CHANGE) ? 2 : 0;
    const same = u === undefined ? undefined : groups.find((g) => g.unit === u && g.sort === sort && Math.max(g.most, most) <= Math.min(g.most, most) * MOST_APART);
    if (same) same.fields.push(name);
    else groups.push({ unit: u, sort, fields: [name], most });
  }

  /** What to say about each figure of a table that no chart has said the units of. */
  const every = (drawn?: (typeof groups)[number]): DataDescriptor["fields"] => {
    const rest = drawn ? spoken(drawn.fields, drawn.unit) : about;
    const units = groups.filter((g) => g !== drawn).flatMap((g) => g.fields.map((f): [string, FieldNote] => [f, defined({ ...(spoken([f], g.unit)?.[f] || undefined), unit: g.unit })])).filter(([, note]) => Object.keys(note as object).length);
    return units.length ? { ...rest, ...Object.fromEntries(units) } : rest;
  };
  if (heading) return fixing.why(tokens, "bars", "rows-say-more"), [headedBy(every())];

  const noLine = (because: Reason["because"]) => fixing.why(tokens, "line", because);
  if (groups.length > 0) {
    if (stray) noLine("stray-date");
    else if (time) {
      if (whole?.table) noLine("asked");
      else if (groups.length > MAX_CHARTS) noLine("too-many-figures");
      else if (rows.length < 2) noLine("one-row");
    } else if (!things && shown.some((f) => dated(f) && !has(f.name, EVENTS) && !distinct(f) && !f.nullable)) noLine("dates-repeat");
  }
  if (time && !whole?.table && groups.length > 0 && groups.length <= MAX_CHARTS && rows.length >= 2) {
    const values = rows.map((r) => r[time.name] as string | number);
    const each = (test: (a: string | number, b: string | number) => boolean) => values.every((v, i) => i === 0 || (String(v).length === String(values[0]).length && test(values[i - 1]!, v)));
    // No grain is finer than a day, so several readings in one day stay in a table.
    const apart = new Set(values.map((v) => String(v).slice(0, 10))).size === rows.length;
    // A line through what happened and what is hoped for would make them look alike.
    const expected = (r: Row) => Object.values(r).some((v) => typeof v === "string" && EXPECTED.test(v.trim()));
    const alike = rows.every((r) => expected(r) === expected(rows[0]!));
    // Dollars, for each kilogram: the rows name a second unit that the axis could not say.
    const agree = typeof rowUnit !== "string" || groups.every((g) => g.unit === undefined || g.unit === rowUnit);
    // Newest first is how a database gives them. Any other order is somebody's own, and stays a table.
    const ordered = each((a, b) => a < b) || each((a, b) => a > b);
    const no = !apart ? "several-a-day" : !agree ? "second-unit" : !alike ? "expected-beside-actual" : !ordered ? "out-of-order" : !evenly(values) ? "uneven-dates" : undefined;
    if (no) noLine(no);
    else {
      const grain = grainOf(time.name, values[0]);
      // Dates written in full may be a day apart or a month, so "by day" is only said when the field says it.
      const by = grain === "day" && wordsOf(time.name).at(-1) !== "day" ? "date" : grain;
      const lines = groups.map((g) => defined({ path, kind: "series" as const, label: whole?.label !== undefined && groups.length === 1 ? whole.label : `${g.fields.map((f) => labelOf(f, g.unit)).join(" and ")} by ${by}`, unit: g.unit, time: { field: time.name, grain }, measures: g.fields, fields: spoken(g.fields, g.unit) }) as DataDescriptor);
      return loses([time, ...numbers], groups.map((g) => g.unit)) ? [...lines, table({ role: "evidence", measures: [], fields: every() })] : lines;
    }
  }

  // Beside a table one set of bars is enough: the measures with a unit that is known, or the only one there is.
  const group = groups.find((g) => g.unit !== undefined) ?? (groups.length === 1 ? groups[0] : undefined);
  const noBars = (because: Reason["because"]) => fixing.why(tokens, "bars", because);
  if (!group) return groups.length && noBars("units-unknown"), [table({ measures: [] })];
  // A total beside its own parts would be the longest bar and say nothing, so such rows have nothing to be compared by.
  const totalled = sumsUp(rows, group.fields) || texts.some((f) => rows.some((r) => TOTAL.test(String(r[f.name]).trim())));
  if (whole?.table) noBars("asked");
  else if (totalled) noBars("holds-its-total");
  else if (!key) noBars("nothing-names-a-row");
  else if (rows.length > MAX_BAR_CATEGORIES) noBars("too-many-rows");
  // A repair with a customer, a bike and a day it is due is looked up, not compared by what it costs.
  const described = said.filter((f) => f !== key && !names(f.name) && !isCurrencyField(f.name) && (f.type === "string" || f.type === "date" || f.type === "boolean") && !rows.some((r) => numeric(r[f.name]))).length;
  // Invoices and tasks have a status and a date besides: each is looked up. A status is not among what is said above.
  const tracked = shown.some((f) => /(^|_)status$|[a-z]Status$/i.test(f.name) && rows.some((r) => typeof r[f.name] === "string"));
  // Bars of one measure, over rows compared on several or described in sentences, pick out what nobody asked about.
  const more = numbers.filter((f) => !group.fields.includes(f.name)).length > 1 || described > (tracked ? 0 : 2) || texts.some((f) => rows.some((r) => String(r[f.name]).length > LONG));
  if (more && !totalled && !whole?.table && key && rows.length <= MAX_BAR_CATEGORIES) {
    noBars("rows-say-more");
    return [table({ measures: [], fields: every() })];
  }
  return [
    table({
      unit: group.unit,
      measures: group.fields,
      fields: every(group),
      ...(whole?.label === undefined && key && (own === undefined ? numbers.length === 1 : group.fields.length === 1 && plural(own, key.name)) ? { label: `${labelOf(group.fields[0]!, group.unit)} by ${(short.get(key.name) ?? humanize(key.name)).toLowerCase()}` } : {}),
      ...(totalled || whole?.table ? { key: undefined, dimensions: [] } : {}),
    }),
  ];
}

/**
 * Says what is in `data`, for automatic mode. A list of plain values is a fact, written as its items. What is past
 * the limits is told to `onProblem` as "not-shown".
 *
 * `fixes` correct it by path, and are applied before a layout is picked, since a unit decides what may share an
 * axis. They stay right when rows, order or other fields change. One that finds nothing to correct is not used,
 * and `onProblem` is told. `onReason` is told why rows are a table where a chart might be expected.
 */
export function describeData(data: unknown, fixes: Fixes = {}, onProblem?: (problem: FixProblem) => void, onReason?: (reason: Reason) => void): DataDescriptor[] {
  const used = new Set<string>();
  const said = new Set<string>();
  const fixing: Fixing = {
    of: (tokens) => {
      const path = formatPointer(tokens);
      if (!Object.hasOwn(fixes, path)) return undefined;
      used.add(path);
      return fixes[path];
    },
    why: (tokens, not, because) => onReason?.({ path: formatPointer(tokens), not, because }),
    has: (tokens) => {
      const fix = Object.hasOwn(fixes, formatPointer(tokens)) ? fixes[formatPointer(tokens)] : undefined;
      return fix === false || fix?.unit !== undefined;
    },
    problem: (tokens, reason, currency) => {
      const path = formatPointer(tokens);
      if (said.has(`${reason} ${path}`)) return;
      said.add(`${reason} ${path}`);
      onProblem?.(defined({ path, reason, currency }) as FixProblem);
    },
  };
  const out: DataDescriptor[] = [];
  let figures = 0;
  let visits = 0;
  let deep = 0;
  const walk = (value: unknown, tokens: readonly string[], outer: unknown, inherited: Scale): void => {
    // One that is further in than parts are made of is still a part, with all it holds in its lines.
    const here = tokens.length === MAX_DEPTH + 1 ? formatPointer(tokens) : "";
    if (tokens.length === MAX_DEPTH + 1 && out.length < MAX_DESCRIPTORS && ++deep <= MAX_DESCRIPTORS && isPlainObject(value) && !Object.keys(fixes).some((p) => p === here || p.startsWith(`${here}/`)) && short(value)) {
      out.push({ path: here, kind: "record", label: speak(nameOf(tokens) ?? "Details"), fields: Object.fromEntries(Object.keys(value).filter((k) => !BLOCKED_KEYS.has(k)).map((k) => [k, { label: speak(k) }])) });
      return;
    }
    if (tokens.length > MAX_DEPTH || out.length >= MAX_DESCRIPTORS || ++visits > MAX_VISITS) {
      if (onProblem && typeof value === "object" && value !== null && Object.keys(value).length > 0 && fixing.of(tokens) !== false) fixing.problem(tokens, "not-shown");
      return;
    }
    if (tokens.length > 0 && fixing.of(tokens) === false) return;
    if (Array.isArray(value)) {
      if (value.length > 0 && value.every(isPlainObject)) out.push(...describeRows(value as readonly Row[], tokens, outer, inherited, fixing));
      return;
    }
    if (!isPlainObject(value)) {
      if (tokens.length === 0 && typeof value === "number" && Number.isFinite(value)) out.push({ path: "", kind: "metric", label: "Result" });
      return;
    }
    const around = currencyIn(value, outer);
    const currency = isCode(around) ? around : undefined;
    const declares = currencyIn(value, undefined) !== undefined;
    const scale = declares ? scaleOf(value, currency, tokens, fixing.has) : inherited;
    // While its amounts carry no sign, the code beside them is said for itself.
    const unsaid = declares && scale.open;
    const at = (k: string) => fixing.of([...tokens, k]);
    const entries = Object.entries(value).filter(([k, v]) => !BLOCKED_KEYS.has(k) && !((typeof v !== "object" || v === null || isPlainList(v)) && at(k) === false));
    // Rows that will be shown are counted by looking at them.
    const sizes = new Set(entries.map(([, v]) => (Array.isArray(v) && isPlainObject(v[0]) && Object.entries(v[0]).some(([name, x]) => typeof x !== "object" && !names(name)) ? v.length : -1)));
    const most = Math.max(...sizes);
    const plain = (v: unknown) => v === null || typeof v !== "object" || isPlainList(v);
    const nested = entries.filter(([k, v]) => !plain(v) && !isPaging(k, v, most));
    const word = (k: string) => wordsOf(k).join("");
    const paged = entries.some(([k]) => PAGING.has(word(k)));
    // A request that worked goes without saying. One that failed does not. And a page may be "/home".
    const fetched = ([k, v]: [string, unknown]) => !goesOn(k, v, most) && ((/^(ok|success)$/.test(word(k)) && v === true) || (COUNT.has(word(k)) && sizes.has(v as number) && !(word(k) === "total" && entries.some(([n]) => word(n) === "currency"))) || (word(k) === "page" ? typeof v === "number" : PAGING.has(word(k)) || word(k).endsWith("cursor")) || (word(k) === "limit" && paged));
    // A currency that cannot be used is still a fact about the amount beside it.
    const facts = entries.filter((e) => e[1] !== null && plain(e[1]) && !(isCurrencyField(e[0]) && isCode(e[1]) && !unsaid) && !((/^(pagination|paging|page_?info|meta)$/i.test(tokens.at(-1) ?? "") || entries.some(([, v]) => typeof v === "object" && v !== null)) && fetched(e)));
    const numbers = facts.filter(([k, v]) => typeof v === "number" && !names(k) && !isCoded(k) && !epoch(k, v));
    const lists = facts.filter(([, v]) => typeof v === "object");
    const empty = nested.length === 0 && entries.some(([, v]) => v === null);
    const own = nameOf(tokens);
    const quotes = quotesOf([value]);
    const unitAt = (k: string) => (bareCode(k, own) ? undefined : unitOf(k, currency, quotes));
    /** Whether the amount needs its unit from a fix. Says so when there is none. */
    const unknown = (k: string) => {
      if (scale.known || !borrowed(k, currency, quotes) || (at(k) || undefined)?.unit !== undefined) return false;
      fixing.problem([...tokens, k], "cents-or-whole", currency);
      return true;
    };
    if (numbers.length > 0 && numbers.length === facts.length - lists.length - +unsaid && !empty && figures + numbers.length <= DEFAULT_COMPOSE_BUDGETS.maxKpis) {
      figures += numbers.length;
      for (const [k] of numbers) {
        const fix = at(k) || undefined;
        const guess = unknown(k) ? undefined : unitAt(k);
        const unit = fix?.unit === undefined ? (unclear(guess, [value[k]]) ? undefined : (guess ?? (!counted(k) && Number.isInteger(value[k]) && Math.abs(value[k] as number) >= 1000 && !unknown(k) ? "plain" : undefined))) : (fix.unit ?? undefined);
        const said = fix?.label ?? labelFor(k, unit);
        out.push(defined({ path: formatPointer([...tokens, k]), kind: "metric" as const, label: own === undefined || FIGURES.test(own) || fix?.label !== undefined ? said : `${speak(own)}: ${said.toLowerCase()}`, unit }) as DataDescriptor);
      }
      if (lists.length || (unsaid && entries.some(([k]) => isCurrencyField(k)))) out.push({ path: formatPointer(tokens), kind: "record", label: own === undefined ? "Details" : speak(own), fields: Object.fromEntries(Object.keys(value).filter((k) => at(k) === false || (!(unsaid && isCurrencyField(k)) && !lists.some(([l]) => l === k))).map((k) => [k, false])) });
    } else if (facts.length > 0) {
      const money = numbers.map(([k]) => k).filter((k) => unitAt(k) === currency && (at(k) || undefined)?.unit !== null && !unknown(k));
      const hidden = Object.keys(value).filter((k) => at(k) === false);
      const fixed = notes([...facts.map(([k]) => k), ...hidden], at, (k) => (typeof value[k] === "number" ? undefined : "not-a-number"), (k, reason) => fixing.problem([...tokens, k], reason));
      const short = called(facts.map(([k]) => k));
      const unitFor = (k: string, v: unknown): string | undefined => {
        const fix = at(k) || undefined;
        if (typeof v !== "number" || names(k) || epoch(k, v)) return undefined;
        if (fix?.unit !== undefined) return fix.unit ?? undefined;
        const u = money.includes(k) ? currency : unitAt(k);
        return (u === currency && !money.includes(k)) || unclear(u, [v]) ? undefined : u;
      };
      const about = facts.flatMap(([k, v]): [string, FieldNote | false][] => {
        const u = unitFor(k, v);
        const label = labelFor(k, u, short.get(k));
        const note = defined({ label: short.has(k) || label !== labelFor(k, undefined) ? label : undefined, unit: money.includes(k) ? undefined : u, ...(fixed?.[k] || undefined) });
        return Object.keys(note).length ? [[k, note]] : [];
      });
      // As in rows: a currency is not said again where every amount carries it as a sign. An amount without one, or one kept as text, still needs it said.
      const isSigned = ([k, v]: [string, unknown]) => (typeof v === "number" ? names(k) || epoch(k, v) || COUNTED.has(wordsOf(k).at(-1) ?? "") || unitFor(k, v) !== undefined : !(numeric(v) && isMoney(k)));
      const signs = facts.some(([k, v]) => currency !== undefined && unitFor(k, v)?.startsWith(currency)) && facts.every(isSigned);
      const again = signs ? Object.keys(value).filter((k) => isCurrencyField(k) && isCode(value[k]) && at(k) === undefined) : [];
      const moments = facts.flatMap(([k, v]) => ((at(k) || undefined)?.unit === undefined && unitAt(k) === undefined ? writtenAs(k, [v]) : []));
      const passed = /^(pagination|paging|page_?info|meta)$/i.test(own ?? "") ? entries.filter(fetched) : [];
      const fields = merged({ ...fixed, ...Object.fromEntries([...passed.map(([k]): [string, false] => [k, false]), ...about, ...again.map((k): [string, false] => [k, false])]) }, moments);
      out.push(defined({ path: formatPointer(tokens), kind: "record" as const, label: (fixing.of(tokens) || undefined)?.label ?? (own === undefined ? "Details" : speak(own)), fields: Object.keys(fields ?? {}).length ? fields : undefined, ...(currency && money.length ? { unit: currency, measures: money } : {}) }) as DataDescriptor);
    }
    for (const [k, v] of nested) walk(v, [...tokens, k], around, scale);
  };
  walk(data, [], undefined, SETTLED);
  for (const path of Object.keys(fixes)) if (!used.has(path)) onProblem?.({ path, reason: "nothing-there" });
  return out.slice(0, MAX_DESCRIPTORS);
}

/**
 * A result that is one value ("Done", an empty list, a list of anything) has no name to go under, and drew nothing.
 * Nothing on the screen looks like a fault, so it goes under "result" and is shown as it is.
 */
export function named(data: unknown, fixes: Fixes = {}): { result: JsonValue } | undefined {
  // What a fix hides stays hidden, so nothing is shown whole that it may be in.
  if (data === undefined || typeof data === "number" || Object.values(fixes).includes(false) || !short(data) || describeData(data).length) return undefined;
  return { result: data as JsonValue };
}
export const WHOLE: DataDescriptor = { path: "", kind: "record", label: "Result", fields: { result: { label: "Returned" } } };
const isWhole = (v: unknown) => isPlainObject(v) && Object.keys(v).join() === "result" && named(v["result"]) !== undefined;

/** What each tool returns, with paths from its own output. "auto" works them out from the output, and fixes correct what it works out. */
export type ToolDescriptions = Readonly<Record<string, readonly DataDescriptor[] | Fixes | "auto">>;

/**
 * Descriptors for the tool results in a message, wherever its calls put them. Only results you
 * trusted are in the message's data, so only those are described. When a call repeats a label of
 * an earlier one, all of its labels are numbered: "Revenue (2)". Its `factId`s are numbered with them,
 * so that a second answer is not taken for the first one said again.
 *
 * `onProblem` is told what `describeData` would tell it, and the tool. Its paths are from the tool's own output, as fixes are.
 */
export function toolDescriptors(message: { readonly parts?: readonly Part[]; readonly data?: JsonValue }, tools: ToolDescriptions, onProblem?: (problem: FixProblem, toolName: string) => void): DataDescriptor[] {
  const used = new Map<string, number>();
  return (message.parts ?? []).flatMap((part) => {
    if (part.type !== "tool" || part.dataPath === undefined || !Object.hasOwn(tools, part.toolName)) return [];
    const said = tools[part.toolName]!;
    const at = part.dataPath;
    const output = resolvePointer(message.data, at);
    const list = Array.isArray(said) ? (said as readonly DataDescriptor[]) : output.state === "present" && isWhole(output.value) && !(said !== "auto" && Object.values(said as Fixes).includes(false)) ? [WHOLE] : describeData(output.state === "present" ? output.value : undefined, said === "auto" ? {} : (said as Fixes), (problem) => onProblem?.(problem, part.toolName));
    // Without a label or a path of its own, a part would be named after the end of its path here: the call's id.
    const labels = list.map((d) => d.label ?? (d.path.split("/").at(-1) || humanize(part.toolName)));
    const nth = 1 + Math.max(0, ...labels.map((l) => used.get(l) ?? 0));
    for (const l of labels) used.set(l, nth);
    return list.map((d, i) => ({ ...d, path: at + d.path, label: nth > 1 ? `${labels[i]} (${nth})` : labels[i]!, ...(nth > 1 && d.factId !== undefined ? { factId: `${d.factId} (${nth})` } : {}) }));
  });
}
