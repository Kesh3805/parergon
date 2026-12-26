/**
 * Works out an ask over a sheet. The order is fixed: rows that match, then groups, then figures, then conditions on
 * figures, then order, then the first few. What is not known is never taken as 0, and is named.
 */
import { metOf, TODAY, type Ask, type Calc, type Condition, type End, type Figure, type Having, type How, type Stop } from "./ask.js";
import { datesOf, figure, isAbsent as absent, isAbsent, isPlain, type Column, type Row, type Sheet } from "./sheet.js";
import { around, daysIn, fromEpoch, monthOf, timeOf, type Grain, type Span } from "./time.js";

export interface Item {
  /** The value of the field the figures are by. */
  readonly name: string | number | boolean;
  /** Nothing when it cannot be known. */
  readonly value: number | null;
  readonly before?: number | null;
  readonly after?: number | null;
  /** Of the whole, 0 to 1. */
  readonly share?: number | null;
  /** Where its rows are in the result. */
  readonly rows: readonly number[];
}
export interface Found {
  readonly ok: true;
  /** One figure over all of it: the answer to "value", the total of a share, the whole change. */
  readonly value?: number | null;
  readonly before?: number | null;
  readonly after?: number | null;
  readonly items?: readonly Item[];
  /** Things whose figure is missing. */
  readonly unknown: readonly string[];
  /** Everything it rests on, as places in the result. */
  readonly rows: readonly number[];
  readonly unit?: string;
  /** Each figure is in the currency its name says: they have no order, no total and no axis in common. */
  readonly mixed?: true;
  /** Rows that do not say whether they are what was left out, and are counted: "not Spain", and no country. */
  readonly unplaced?: { readonly field: string; readonly rows: number };
  /** Rows with no date where a stretch of time was asked for: not in it, and not counted. */
  readonly undated?: { readonly field?: string; readonly rows: number };
  /** Rows that hold nothing to group them by, and are in none of the items. */
  readonly nameless?: number;
  /** Left out of an order by percent, as they started at nothing or below it. */
  readonly baseless?: readonly string[];
  /** Not among the first that were asked for, though they have the same figure as the last of those. */
  readonly tied?: readonly string[];
  /** The first of a ranking that is not cut short, when the first of all is. */
  readonly over?: { readonly name: Item["name"]; readonly value: number };
  /** Stretches of time that the data covers a part of: a month that has only begun is no month to compare with. */
  readonly short?: readonly Short[];
  /** How many there were before the first few were taken. */
  readonly of: number;
  /** Of an average: how many of the rows had no figure, and are not in it. */
  readonly without?: { readonly rows: number; readonly of: number };
}
export interface Short {
  readonly name: string | number | boolean;
  readonly since?: string;
  readonly until?: string;
}
export type Result = Found | (Stop & { readonly ok: false });

const no = (stop: Stop): Result => ({ ok: false, ...stop });
/** Decimals come out as people write them: 0.1 + 0.2 is 0.3. Fifteen digits are what a number holds, so none is lost. */
const clean = (n: number) => Number(n.toPrecision(15));
/** A sum that does not drift with the number of rows: what each step rounds off is added up as well. */
const sumOf = (numbers: readonly number[]): number => {
  let [sum, lost] = [0, 0];
  for (const n of numbers) {
    const next = sum + n;
    lost += Math.abs(sum) >= Math.abs(n) ? sum - next + n : n - next + sum;
    sum = next;
  }
  return sum + lost;
};

/** The days a group stands for. A week goes by the name of its first day. */
export const stretchOf = (name: unknown, grain?: Ask["grain"]): Span | undefined => { const at = whenOf(name); return at && grain === "week" ? around("week", at.from) : at; };
/** When a row is, by a column of dates. */
export const whenOf = (v: unknown): (Span & { readonly grain: Grain }) | undefined => timeOf(v) ?? fromEpoch(v) ?? (/^(19|20)\d\d$/.test(String(v)) ? { from: `${v}-01-01`, to: `${v}-12-31`, grain: "year" } : undefined);
const inside = (a: Span, b: Span) => a.from >= b.from && a.to <= b.to;
/** "AX7" and "Ax7" may be two things, so a name is itself and no other. Which one was meant is settled when an ask is read. */
const same = (a: unknown, b: unknown) => a === b || (typeof a === "string" && typeof b === "string" && a.trim() === b.trim()) || (a !== null && b !== null && a !== undefined && b !== undefined && String(a) === String(b));

/** Whether a row meets it: yes, no, or not known because the row does not say. */
function meets(row: Row, c: Condition & { readonly field: string }, measured: boolean): boolean | undefined {
  const v = row[c.field];
  const isAbsent = (x: unknown) => absent(x, measured);
  if (c.is) return isAbsent(v) ? c.is.some(isAbsent) : c.is.some((x) => same(v, x));
  if (c.not) return isAbsent(v) ? !c.not.some(isAbsent) : !c.not.some((x) => same(v, x));
  if (c.during ?? c.outside) {
    // What has no day has not come yet, and is in no stretch of time.
    if (c.during && isAbsent(v)) return false;
    const at = whenOf(v);
    if (at) return c.during ? inside(at, c.during) : !inside(at, c.outside!);
    // A month with no year is that month, when the span is one.
    const m = typeof v === "string" ? monthOf(v) : undefined;
    return m === undefined ? undefined : Number((c.during ?? c.outside!).from.slice(5, 7)) <= m && m <= Number((c.during ?? c.outside!).to.slice(5, 7)) === !!c.during;
  }
  if (c.than) {
    const [a, b] = [comparable(v), comparable(row[c.than.field])];
    return a === undefined || b === undefined ? undefined : c.than.is === "same" ? a === b : c.than.is === "more" ? a > b : a < b;
  }
  const n = figure(v);
  if (n === undefined) return undefined;
  return (c.above === undefined || n > c.above) && (c.below === undefined || n < c.below) && (c.atLeast === undefined || n >= c.atLeast) && (c.atMost === undefined || n <= c.atMost);
}
const comparable = (v: unknown): number | undefined => figure(v) ?? (whenOf(v) ? Date.parse(typeof v === "string" && /T|:/.test(v) ? v : whenOf(v)!.from) : undefined);

const holds = (n: number, h: Having) => (h.above === undefined || n > h.above) && (h.below === undefined || n < h.below) && (h.atLeast === undefined || n >= h.atLeast) && (h.atMost === undefined || n <= h.atMost);

/** Figures that are of the rows that have one. */
export const ONE_OF: ReadonlySet<How> = new Set(["avg", "median", "min", "max"]);
export function put(how: How, numbers: readonly number[]): number | null {
  if (how === "count") return numbers.length;
  if (!numbers.length) return null;
  const sorted = [...numbers].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  switch (how) {
    case "sum": return clean(sumOf(numbers));
    case "avg": return clean(sumOf(numbers) / numbers.length);
    case "median": return clean(sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2);
    case "min": return sorted[0]!;
    case "max": return sorted.at(-1)!;
    case "distinct": return new Set(numbers).size;
  }
}

/** The column that names a row, for saying which one is not known. */
export function namer(sheet: Sheet): Column | undefined {
  const unique = (c: Column) => new Set(sheet.rows.map((r) => r[c.key])).size === sheet.rows.length && sheet.rows.every((r) => !isAbsent(r[c.key]));
  return sheet.columns.find((c) => c.role === "name" && unique(c)) ?? sheet.columns.find((c) => c.role === "id" && unique(c)) ?? sheet.columns.find((c) => c.role === "time" && unique(c));
}
const callOf = (sheet: Sheet, i: number): string => {
  const c = namer(sheet);
  return c ? String(sheet.rows[i]![c.key]) : `row ${sheet.at[i]! + 1}`;
};

const MOSTLY = 0.9;
/**
 * Which stretches are covered in part. One that runs past today, or past what was asked for, is. One that the data only
 * starts or ends in is as well, if the data fills the others: a list with one row a month never fills any.
 */
export function shortOf(days: readonly Span[], today: string | undefined, spans: readonly { readonly name: Item["name"]; readonly span: Span }[], during: Span | undefined): Short[] {
  if (!days.length) return [];
  const last = days.reduce((m, d) => (d.to > m ? d.to : m), "");
  const first = days.reduce((m, d) => (d.from < m ? d.from : m), "9999");
  const end = [during?.to, today].reduce<string>((m, d) => (d !== undefined && d < m ? d : m), "9999");
  const reach = spans.map(({ span }) => {
    const held = days.filter((d) => inside(d, span));
    const size = daysIn(span);
    return { to: held.length ? daysIn({ from: span.from, to: held.reduce((m, d) => (d.to > m ? d.to : m), "") }) / size : 0, from: held.length ? daysIn({ from: held.reduce((m, d) => (d.from < m ? d.from : m), "9999"), to: span.to }) / size : 0 };
  });
  return spans.flatMap(({ name, span }, i): Short[] => {
    if (span.from === span.to) return [];
    const rest = reach.filter((_, n) => n !== i);
    const filled = (side: "to" | "from") => rest.length > 0 && rest.every((r) => r[side] >= MOSTLY || r[side] === 0) && rest.some((r) => r[side] >= MOSTLY);
    const until = end < span.to && end >= span.from ? (last < end && last >= span.from ? last : end) : inside({ from: last, to: last }, span) && reach[i]!.to < MOSTLY && filled("to") ? last : undefined;
    const since = during && during.from > span.from && during.from <= span.to ? during.from : inside({ from: first, to: first }, span) && reach[i]!.from < MOSTLY && filled("from") ? first : undefined;
    return until || since ? [{ name, ...(since ? { since } : {}), ...(until ? { until } : {}) }] : [];
  });
}

type Op = "minus" | "plus" | "times" | "over";
const partsOf = (of: Exclude<Calc, { readonly met: unknown }>): readonly [Op, Figure, Figure] => {
  const [op, [a, b]] = Object.entries(of)[0] as [Op, [Figure, Figure]];
  return [op, a, b];
};

const NOW: Column = { key: TODAY, label: "Today", stems: [], role: "time" };
/** A sheet with the worked-out figure as one more column, or why the two do not go together. */
export function worked(of: Calc, from: Sheet): { sheet: Sheet; key: string; parts: readonly [string, string] } | Stop {
  let sheet = from;
  const keyOf = (f: Figure): string | Stop => {
    if (f === TODAY && sheet.today && !sheet.columns.some((c) => c.key === TODAY)) {
      const day = sheet.today;
      sheet = { ...sheet, rows: sheet.rows.map((r) => ({ ...r, [TODAY]: day })), columns: [...sheet.columns, NOW] };
    }
    if (typeof f === "string") return f;
    const made = worked(f, sheet);
    if ("stop" in made) return made;
    sheet = made.sheet;
    return made.key;
  };
  if ("met" in of) {
    const all: (Condition & { readonly field: string })[] = [];
    for (const c of of.met) {
      const key = keyOf(c.field);
      if (typeof key !== "string") return key;
      all.push({ ...c, field: key });
    }
    const role = (k: string) => sheet.columns.find((c) => c.key === k)?.role;
    const lost = all.find((c) => !role(c.field));
    if (lost) return { stop: "missing", what: lost.field };
    const key = `met ${JSON.stringify(of.met)}`;
    const rows = sheet.rows.map((r) => {
      const each = all.map((c) => meets(r, c, ["measure", "time"].includes(role(c.field)!)));
      return { ...r, [key]: each.includes(false) ? 0 : each.includes(undefined) ? null : 1 };
    });
    return { key, parts: [key, key], sheet: { ...sheet, rows, columns: [...sheet.columns, { key, label: "Share", stems: [], role: "measure", adds: "rate", unit: "ratio" }] } };
  }
  const [op, first, second] = partsOf(of);
  const x = keyOf(first);
  if (typeof x !== "string") return x;
  const y = keyOf(second);
  if (typeof y !== "string") return y;
  const [a, b] = [x, y].map((k) => sheet.columns.find((c) => c.key === k));
  if (!a || !b) return { stop: "missing", what: !a ? x : y };
  const key = `(${x} ${op} ${y})`;
  const dates = a.role === "time" && b.role === "time";
  if (!dates && (a.role !== "measure" || b.role !== "measure")) return { stop: "missing", what: a.role !== "measure" ? x : y };
  if (dates && op !== "minus") return { stop: "no-sum", field: key, why: "units" };
  // "USD/100" and hundredths of something that did not say what: the same amounts, and the first says more.
  const code = (u = "") => u.replace("/100", "");
  const alike = a.unit === b.unit || (a.unit !== undefined && b.unit !== undefined && a.unit.endsWith("/100") === b.unit.endsWith("/100") && (!code(a.unit) || !code(b.unit)));
  const said = code(a.unit) ? a.unit : (b.unit ?? a.unit);
  const share = (c: Column) => c.unit === "%" || c.unit === "ratio";
  if ((op === "minus" || op === "plus") && !dates && !alike) return { stop: "no-sum", field: key, why: "units" };
  if (op === "times" && a.unit && b.unit && !share(a) && !share(b)) return { stop: "no-sum", field: key, why: "units" };
  const scale = op === "times" ? (a.unit === "%" ? 0.01 : 1) * (b.unit === "%" ? 0.01 : 1) : 1;
  const unit = dates ? "s" : op === "minus" || op === "plus" ? said : op === "times" ? (share(a) ? b.unit : share(b) ? a.unit : (a.unit ?? b.unit)) : alike ? "ratio" : b.unit === undefined ? a.unit : undefined;
  const clock = (v: unknown) => typeof v === "number" || (typeof v === "string" && /\d[T ]\d\d:/.test(v));
  // A time that says no zone is read as it is written, and not in the zone of whoever runs this.
  const seconds = (v: unknown) => (typeof v === "number" ? (v > 1e11 ? v / 1000 : v) : typeof v !== "string" ? undefined : clock(v) ? Date.parse(/^\d{4}-\d\d-\d\d[T ][\d:.]+$/.test(v) ? `${v.replace(" ", "T")}Z` : v) / 1000 : ((d) => (d?.grain === "day" ? Date.parse(d.from) / 1000 : undefined))(timeOf(v)));
  // Until today is to the day, whatever clock the other one has.
  const now = a === NOW || b === NOW;
  const dayOf = (v: unknown) => { const s = seconds(typeof v === "string" && /^\d{4}-\d\d-\d\d[T ]/.test(v) ? v.slice(0, 10) : v); return s === undefined ? undefined : Math.floor(s / 86_400) * 86_400; };
  const rows = sheet.rows.map((r) => {
    // From a day to a day is a number of days. From a day to a moment is not known to the hour.
    const [m, n] = dates && now ? [dayOf(r[x]), dayOf(r[y])] : dates ? (clock(r[x]) === clock(r[y]) ? [seconds(r[x]), seconds(r[y])] : [undefined, undefined]) : [figure(r[x]), figure(r[y])];
    const v = m === undefined || n === undefined || Number.isNaN(m) || Number.isNaN(n) ? null : op === "minus" ? m - n : op === "plus" ? m + n : op === "times" ? m * n * scale : n === 0 ? null : m / n;
    return { ...r, [key]: v === null ? null : clean(v) };
  });
  // An order's total less a line's own figure is a figure of neither.
  if (op !== "over" && a.once !== b.once) return { stop: "no-sum", field: (a.once ? a : b).key, why: "repeated", per: (a.once ?? b.once)! };
  const adds = op === "over" ? "rate" : op === "times" ? "sum" : a.adds === "rate" && b.adds === "rate" ? "rate" : a.adds === "level" || b.adds === "level" ? "level" : "sum";
  const label = op === "over" ? `${a.label} per ${b.label.toLowerCase()}` : op === "times" ? `${a.label} \u00d7 ${b.label.toLowerCase()}` : op === "minus" && now ? (x === TODAY ? `Time since ${b.label.toLowerCase()}` : `Time until ${a.label.toLowerCase()}`) : op === "minus" ? `${a.label} less ${b.label.toLowerCase()}` : `${a.label} and ${b.label.toLowerCase()}`;
  return { key, parts: [x, y], sheet: { ...sheet, rows, columns: [...sheet.columns, { key, label, stems: [], role: "measure", adds, ...(a.once && a.once === b.once ? { once: a.once } : {}), ...(unit ? { unit } : {}) }] } };
}

/** The dates that rows are kept by. */
export const datedBy = (where: readonly Condition[] | undefined): string[] => [...new Set((where ?? []).flatMap((c) => (c.during && typeof c.field === "string" ? [c.field] : [])))];

/** "The share of the app" is of everything there is. Kept to its own rows, it would be all of them. */
export const isShareOf = (ask: { readonly want: Ask["want"]; readonly by?: string }, c: Condition): boolean => ask.want === "share" && ask.by !== undefined && c.field === ask.by && !!c.is;

export function run(asked: Ask, from: Sheet): Result {
  let sheet = from;
  type Plain = Omit<Ask, "of" | "where"> & { readonly of?: string; readonly where?: readonly (Condition & { readonly field: string })[] };
  let ask = asked as unknown as Plain;
  /** The two fields a rate is made of: their sums are divided, and not the rates averaged. */
  let ratio: readonly [string, string] | undefined;
  if (asked.of !== undefined && typeof asked.of !== "string") {
    const made = worked(asked.of, from);
    if ("stop" in made) return no(made);
    if ("over" in asked.of && (asked.how === "sum" || asked.how === "avg")) ratio = made.parts;
    sheet = made.sheet;
    ask = { ...asked, of: made.key } as Plain;
  }
  if (asked.where?.some((c) => typeof c.field !== "string")) {
    const where: (Condition & { readonly field: string })[] = [];
    for (const c of asked.where) {
      const made = typeof c.field === "string" ? { key: c.field, sheet } : worked(c.field, sheet);
      if ("stop" in made) return no(made);
      sheet = made.sheet;
      where.push({ ...c, field: made.key });
    }
    ask = { ...ask, where };
  }
  let kin: Set<number> | undefined;
  if (ask.among) {
    const { among, ...rest } = ask;
    const { among: deeper, ...plain } = among;
    if (deeper) return no({ stop: "missing", what: "one group of things at a time" });
    const cohort = run(plain, from);
    if (!cohort.ok) return cohort;
    const field = among.by ?? namer(sheet)?.key;
    if (!field || !cohort.items) return no({ stop: "missing", what: "names for the rows" });
    // A month that was found holds days, and its name is none of them.
    const names = new Set(cohort.items.map((i) => String(i.name)));
    const grain = among.grain;
    if (grain) kin = new Set(from.rows.flatMap((row, i) => { const at = whenOf(row[field]); return at && names.has(String(nameAt({ grain }, from.columns.find((c) => c.key === field)!, row[field]))) ? [i] : []; }));
    ask = { ...rest, where: grain ? ask.where : [...(ask.where ?? []), { field, is: cohort.items.map((i) => i.name) }] } as typeof ask;
  }
  const column = (key: string | undefined) => sheet.columns.find((c) => c.key === key);
  for (const key of [ask.of, ask.by, ...(ask.where ?? []).map((c) => c.field), ...[ask.from, ask.to].map((e) => (e && "key" in e ? e.key : undefined))]) if (key !== undefined && !column(key)) return no({ stop: "missing", what: key });
  const odd = unlike(ask, sheet);
  if (odd) return no(odd);
  const unsure: number[] = [];
  let undatedRows = 0;
  const dated = datedBy(ask.where);
  const measures = new Set(sheet.columns.filter((c) => c.role === "measure" || c.role === "time").map((c) => c.key));
  let picked = sheet.rows.flatMap((row, i) => {
    if (kin && !kin.has(i)) return [];
    let [sure, undated] = [true, false];
    for (const c of ask.where ?? []) {
      // Those that were found first are what there is, and not a part of it.
      if (isShareOf(ask, c) && asked.where?.some((w) => w.is === c.is)) continue;
      if (c.during && absent(row[c.field], measures.has(c.field))) { undated = true; continue; }
      const m = meets(row, c, measures.has(c.field));
      if (m === false) return [];
      if (m === undefined) sure = false;
    }
    if (ask.only && ask.by && !ask.only.some((x) => same(row[ask.by!], x))) return [];
    if (undated) { undatedRows++; return []; }
    if (!sure) {
      unsure.push(i);
      return [];
    }
    return [i];
  });
  const out = (ask.where ?? []).flatMap((c) => { const n = c.not && !c.not.some((x) => isAbsent(x)) ? picked.filter((i) => absent(sheet.rows[i]![c.field], measures.has(c.field))).length : 0; return n ? [{ field: c.field, rows: n }] : []; })[0];
  const unplaced = { ...(out ? { unplaced: out } : {}), ...(undatedRows ? { undated: { ...(dated.length === 1 ? { field: dated[0]! } : {}), rows: undatedRows } } : {}) };
  const place = (i: number) => sheet.at[i]!;
  const unknown = new Set(unsure.map((i) => callOf(sheet, i)));

  const measure = column(ask.of ?? (ask.from && "key" in ask.from ? ask.from.key : undefined));
  const time = dateOf(ask, sheet);
  const unit = measure?.unit;
  // A money figure in two currencies is two figures.
  const codes = typeof asked.of === "string" && measure && isPlain(measure) ? undefined : sheet.columns.find((c) => c.role === "unit");
  const adding = ask.how === "sum" || ask.how === "avg" || ask.how === "median" || ask.want === "rank" || ask.want === "share" || ask.want === "change" || ask.how === "max" || ask.how === "min";
  let shared = unit;
  /** One figure for each currency has no total. */
  let mixed = false;
  if (codes && measure && !metOf(asked.of).length && ask.how !== "count" && ask.how !== "distinct" && adding && ask.want !== "rows") {
    const held = new Set(picked.map((i) => sheet.rows[i]![codes.key]).filter((v) => !isAbsent(v)));
    if (held.size > 1 && (ask.by !== codes.key || ask.want === "share")) return no({ stop: "no-sum", field: measure.key, why: "currencies" });
    mixed = held.size > 1;
    if (mixed) shared = undefined;
    const only = [...held][0];
    if (!mixed && !shared && typeof only === "string" && /^[A-Z]{3}$/.test(only) && /amount|total|price|cost|revenue|fee|paid|due|spend/i.test(measure.key)) shared = only;
  }

  // Nothing at all from one of the two stretches is not a figure of 0: the data does not reach there.
  if (ask.want === "change") for (const e of [ask.from, ask.to]) if (e && "span" in e && !sheet.rows.some((r) => { const at = time && whenOf(r[time.key]); return at && inside(at, e.span); })) return no({ stop: "missing", what: `anything for ${e.said}` });

  /** Each order's total once. Split by line, or with some lines left out, it would be a part of no order. */
  const once = [...new Set((ratio ?? (measure ? [measure.key] : [])).map((k) => column(k)?.once))];
  const per = ask.how !== "count" && ask.how !== "distinct" && ask.how !== "min" && ask.how !== "max" && ask.want !== "rows" ? once.find((k) => k !== undefined) : undefined;
  if (per) {
    const first = new Map<string, Row>();
    const cuts = [ask.by, ...(ask.where ?? []).map((c) => c.field)].filter((k): k is string => k !== undefined && k !== per);
    let split = once.length > 1;
    for (const row of sheet.rows) { const at = first.get(String(row[per])); if (!at) first.set(String(row[per]), row); else if (cuts.some((k) => row[k] !== at[k])) split = true; }
    if (split) return no({ stop: "no-sum", field: (ratio ?? [measure!.key]).find((k) => column(k)?.once)!, why: "repeated", per });
    const seen = new Set<string>();
    picked = picked.filter((i) => { const k = String(sheet.rows[i]![per]); return seen.has(k) ? false : !!seen.add(k); });
  }

  const spans = (e: End | undefined) => (e && "span" in e ? e.span : undefined);
  /** One figure of some rows, at one end when there are two. */
  const over = (rows: readonly number[], end?: End): Side | Stop => {
    const side = (value: number | null, blank: readonly number[], used: readonly number[]): Side => ({ value, n: used.length, blank: blank.map((i) => callOf(sheet, i)), rows: used.map(place) });
    const key = end && "key" in end ? end.key : ask.of;
    const span = spans(end);
    const used = span ? rows.filter((i) => { const at = time && whenOf(sheet.rows[i]![time.key]); return at && inside(at, span); }) : [...rows];
    if (ask.how === "count") return side(used.length, [], used);
    if (ask.how === "distinct") return side(new Set(used.map((i) => sheet.rows[i]![key!]).filter((v) => !isAbsent(v)).map((v) => String(v).trim())).size, [], used);
    if (ratio) {
      const blank = used.filter((i) => ratio!.some((k) => figure(sheet.rows[i]![k]) === undefined));
      const [a, b] = ratio.map((k) => sumOf(used.map((i) => figure(sheet.rows[i]![k]) ?? 0))) as [number, number];
      return side(blank.length || b === 0 ? null : clean(a / b), blank, used);
    }
    const c = column(key)!;
    const blank = used.filter((i) => figure(sheet.rows[i]![key!]) === undefined);
    if (ask.how === "sum" && used.length > 1) {
      if (c.adds === "rate") return { stop: "no-sum", field: c.key, why: "rate" };
      if (c.adds === "level" && time) {
        const at = new Set(used.map((i) => String(sheet.rows[i]![time.key])));
        // With no date it cannot be told to be of the same day.
        if (at.size > 1 || used.some((i) => isAbsent(sheet.rows[i]![time.key]))) return { stop: "no-sum", field: c.key, why: "over-time" };
      }
    }
    // Those without a rating take nothing from the average rating, as long as it is said how many they are. A total is short of them.
    if (blank.length && blank.length < used.length && ONE_OF.has(ask.how)) return { ...side(put(ask.how, used.flatMap((i) => figure(sheet.rows[i]![key!]) ?? [])), [], used), left: blank.length };
    return side(blank.length ? null : put(ask.how, used.map((i) => figure(sheet.rows[i]![key!])!)), blank, used);
  };

  if (ask.want === "rows") {
    const order = ask.order ? ask.of : undefined;
    if (order) picked = [...picked].sort((a, b) => { const [x, y] = [comparable(sheet.rows[a]![order]), comparable(sheet.rows[b]![order])]; return Number(x === undefined) - Number(y === undefined) || (x === undefined ? 0 : (x - y!) * (ask.order === "desc" ? -1 : 1)) || a - b; });
    const c = namer(sheet);
    const of = picked.length;
    if (ask.top !== undefined) picked = picked.slice(0, ask.top);
    const items = picked.map((i): Item => ({ name: (c ? sheet.rows[i]![c.key] : sheet.at[i]! + 1) as Item["name"], value: ask.of ? (figure(sheet.rows[i]![ask.of]) ?? null) : null, rows: [place(i)] }));
    return { ok: true, items, unknown: [...unknown], rows: picked.map(place), of, ...unplaced, ...(shared ? { unit: shared } : {}) };
  }

  const changing = ask.want === "change" && ask.from && ask.to;
  const pair = (rows: readonly number[]) => ({ late: over(rows, changing ? ask.to : undefined), ...(changing ? { early: over(rows, ask.from) } : {}) });
  const adds = ask.how === "sum" || ask.how === "count";
  const limit = (ask.where ?? []).find((c) => c.during && c.field === time?.key)?.during;
  const groups = new Map<string, { name: Item["name"]; rows: number[] }>();
  const unnamed: number[] = [];
  if (ask.by !== undefined) for (const i of picked) {
    const raw = sheet.rows[i]![ask.by];
    if (isAbsent(raw)) {
      const at = changing && time ? whenOf(sheet.rows[i]![time.key]) : undefined;
      // One from a month that is not compared is missing from nothing.
      if (!changing || "key" in ask.from! || (at && [ask.from, ask.to].some((e) => e && "span" in e && inside(at, e.span)))) unnamed.push(i);
      continue;
    }
    const name = nameAt(ask, column(ask.by)!, raw);
    const key = String(name);
    if (!groups.has(key)) groups.set(key, { name, rows: [] });
    groups.get(key)!.rows.push(i);
  }
  const rest = ask.want === "share" && unnamed.length ? over(unnamed) : undefined;
  return settle(ask, {
    ...pair(picked),
    ...(ask.by === undefined ? {} : { groups: [...groups.values()].map((g) => ({ name: g.name, ...pair(g.rows) })) }),
    unsure: [...unknown],
    rows: picked.map(place),
    // One day of a month is no month for an average either.
    short: (spans) => (time && (adds || ask.want === "trend") ? shortOf(sheet.rows.flatMap((r) => whenOf(r[time.key]) ?? []), sheet.today, spans, limit) : []),
    ...(rest && "value" in rest ? { least: rest.value } : {}),
    nameless: unnamed.length, mixed, measure, ratio: !!ratio, timed: ask.by !== undefined && ask.by === time?.key,
    ...unplaced,
    ...(shared ? { unit: shared } : {}),
  });
}

/** What a row is put under: its value, or the stretch of time that value is in. */
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export function nameAt(ask: Pick<Ask, "grain">, by: Column, raw: unknown): Item["name"] {
  const at = ask.grain && by.role === "time" ? whenOf(raw) : undefined;
  // A month has no day of the week.
  if (ask.grain === "weekday") return at?.from === at?.to && at ? DAYS[(new Date(`${at.from}T00:00:00Z`).getUTCDay() + 6) % 7]! : "no day";
  return at ? labelOf(ask.grain!, around(ask.grain!, at.from)) : ((typeof raw === "string" ? raw.trim() : raw) as Item["name"]);
}

/** Why two columns cannot be told as one that changed: dollars that became euros are no fall. */
export function unlike(ask: Pick<Ask, "from" | "to" | "how">, sheet: Pick<Sheet, "columns">): Stop | undefined {
  const ends = [ask.from, ask.to].flatMap((e) => (e && "key" in e ? (sheet.columns.find((c) => c.key === e.key) ?? []) : []));
  const rate = ask.how === "sum" ? ends.find((c) => c.adds === "rate") : undefined;
  if (ends.length === 2 && ends[0]!.unit && ends[1]!.unit && ends[0]!.unit !== ends[1]!.unit) return { stop: "no-sum", field: ends[1]!.key, why: "units" };
  return rate && ends.some((c) => c.adds !== "rate") ? { stop: "no-sum", field: rate.key, why: "rate" } : undefined;
}

/** One figure of some rows. */
export interface Side {
  readonly value: number | null;
  /** How many rows there were. */
  readonly n: number;
  /** Those with no figure, by name. */
  readonly blank: readonly string[];
  /** How many had none, and were left out of an average. */
  readonly left?: number;
  readonly rows: readonly number[];
}
/** Rows put together, here or by a database. All that follows is one piece of code for both. */
export interface Sums {
  /** All of them, at the later end when two are compared. */
  readonly late: Side | Stop;
  readonly early?: Side | Stop;
  readonly groups?: readonly { readonly name: Item["name"]; readonly late: Side | Stop; readonly early?: Side | Stop }[];
  /** Rows of which it is not known whether they match. */
  readonly unsure: readonly string[];
  readonly rows: readonly number[];
  readonly short: (spans: readonly { readonly name: Item["name"]; readonly span: Span }[]) => readonly Short[];
  readonly nameless: number;
  readonly unplaced?: { readonly field: string; readonly rows: number };
  readonly undated?: Found["undated"];
  readonly mixed: boolean;
  readonly unit?: string;
  readonly measure: Column | undefined;
  /** One sum divided by another. */
  readonly ratio: boolean;
  /** The groups are stretches of time. */
  readonly timed: boolean;
  /** The lowest figure among what `groups` does not hold: rows with no name, and groups that a database kept to itself. */
  readonly least?: number | null;
  /** How many of those groups have no figure. */
  readonly bare?: number;
}

/** From the figures of the groups to the answer: conditions on figures, shares, order, the first few. */
export function settle(ask: Omit<Ask, "of">, { late: whole, early, groups, unsure, rows, short, nameless, unplaced: out, undated, mixed, unit: shared, measure, ratio, timed, least, bare }: Sums): Result {
  const unknown = new Set(unsure);
  const unplaced = { ...(out ? { unplaced: out } : {}), ...(undated ? { undated } : {}) };
  const changing = ask.want === "change" && ask.from && ask.to;
  const ends = [ask.from, ask.to].flatMap((e) => (e && "span" in e ? [{ name: e.said, span: e.span }] : []));
  const sides = [whole, early].flatMap((s) => (s && !("stop" in s) ? [s] : []));
  const without = sides.some((s) => s.left) ? { without: { rows: sides.reduce((n, s) => n + (s.left ?? 0), 0), of: sides.reduce((n, s) => n + s.n, 0) } } : {};
  const parted = (spans: Parameters<typeof short>[0]) => { const s = short(spans); return s.length ? { short: s } : {}; };
  const diff = (a: number | null, b: number | null) => (a === null || b === null ? null : clean(b - a));

  if (!groups) {
    if ("stop" in whole) return no(whole);
    if (early && "stop" in early) return no(early);
    for (const name of [...whole.blank, ...(early?.blank ?? [])]) unknown.add(name);
    const known = !unsure.length;
    const used = [...new Set([...whole.rows, ...(early?.rows ?? [])])];
    if (early) return { ok: true, value: known ? diff(early.value, whole.value) : null, before: known ? early.value : null, after: known ? whole.value : null, unknown: [...unknown], rows: used, of: 1, ...unplaced, ...without, ...parted(ends), ...(shared ? { unit: shared } : {}) };
    return { ok: true, value: known ? whole.value : null, unknown: [...unknown], rows: used, of: 1, ...unplaced, ...without, ...(ask.how !== "count" && ask.how !== "distinct" && shared ? { unit: shared } : {}) };
  }

  let items: (Item & { readonly n: number })[] = [];
  for (const g of groups) {
    const b = g.late;
    if ("stop" in b) return no(b);
    if (changing) {
      const a = g.early!;
      if ("stop" in a) return no(a);
      if (!a.n && !b.n) continue;
      // Nothing sold is 0. The rate or the average of nothing is not.
      const none = ask.how === "count" || ask.how === "distinct" || (ask.how === "sum" && !ratio && measure?.adds !== "rate") ? 0 : null;
      const [x, y] = [a.n ? a.value : none, b.n ? b.value : none];
      const both = [...new Set([...a.rows, ...b.rows])];
      items.push({ name: g.name, value: diff(x, y), before: x, after: y, rows: both, n: "key" in ask.from! ? b.n : a.n + b.n });
    } else items.push({ name: g.name, value: b.value, rows: b.rows, n: b.n });
  }
  for (const i of items) if (i.value === null) unknown.add(String(i.name));
  if (bare) unknown.add(`${bare.toLocaleString("en-US")} more`);
  // The whole of it, where one can be had. A rate has none, and that is no reason to give no list.
  const top = "stop" in whole ? undefined : whole;
  const low = early && !("stop" in early) ? early : undefined;
  const total = unsure.length ? null : (top?.value ?? null);
  const sums = top && !mixed && ask.how !== "avg" && ask.how !== "median" && ask.how !== "min" && ask.how !== "max";
  if (ask.want === "share") {
    if ("stop" in whole) return no(whole);
    // An average, a highest or a rate is a part of nothing.
    if (measure && ((ask.how !== "sum" && ask.how !== "count") || ratio || measure.adds === "rate")) return no({ stop: "no-sum", field: measure.key, why: ask.how === "sum" || ask.how === "count" ? "rate" : "parts" });
    // Of 100 with a loss of 50 in it, 150 is no share.
    const parts = !((least ?? 0) < 0) && items.every((i) => i.value === null || i.value >= 0);
    items = items.map((i) => ({ ...i, share: i.value === null || !total || !parts ? null : clean(i.value / total) }));
    const asked = (ask.where ?? []).filter((c) => isShareOf(ask, c));
    items = items.filter((i) => asked.every((c) => c.is!.some((x) => same(i.name, x))));
  }
  const measured = (i: Item): number | null => (ask.rankBy === "percent" ? (i.value === null || !((i.before ?? 0) > 0) ? null : clean(i.value / i.before!)) : i.value);
  for (const h of ask.having ?? []) {
    items = items.filter((i) => {
      const n = h.on === "percent" ? (i.value === null || !((i.before ?? 0) > 0) ? null : (i.value / i.before!) * 100) : h.on === "before" ? (i.before ?? null) : h.on === "count" ? i.n : i.value;
      return n !== null && holds(n, h);
    });
  }
  if (ask.want !== "trend") {
    if (ask.order) items = items.map((item, n) => ({ item, n, v: measured(item) })).sort((a, b) => Number(a.v === null) - Number(b.v === null) || (a.v === null ? 0 : (a.v - b.v!) * (ask.order === "desc" ? -1 : 1)) || a.n - b.n).map((x) => x.item);
  } else items = [...items].sort((a, b) => (whenOf(a.name)?.from ?? "").localeCompare(whenOf(b.name)?.from ?? ""));
  const baseless = ask.rankBy === "percent" && (ask.top !== undefined || ask.having) ? items.filter((i) => i.value !== null && measured(i) === null).map((i) => String(i.name)) : [];
  if (ask.want === "rank" || ask.want === "change") if (ask.top !== undefined || ask.having) items = items.filter((i) => measured(i) !== null);
  const of = items.length;
  // The month that has just begun is the lowest one, and nobody asks for that.
  const spansIn = (list: readonly Item[]) => list.flatMap((i) => { const span = stretchOf(i.name, ask.grain); return span ? [{ name: i.name, span }] : []; });
  const begun = ask.want === "rank" && ask.grain && ask.order && timed ? parted(spansIn(items)).short : undefined;
  const over = begun?.some((s) => s.name === items[0]?.name) ? items.find((i) => i.value !== null && !begun.some((s) => s.name === i.name)) : undefined;
  // A place that several share goes to all of them, or it is said that others have the same.
  const last = ask.top !== undefined ? items[ask.top - 1] : undefined;
  const tied = last && last.value !== null && !mixed ? items.slice(ask.top).filter((i) => measured(i) === measured(last)).map((i) => String(i.name)) : [];
  if (ask.top !== undefined) items = items.slice(0, ask.top);
  const list = items.map(({ n: _, ...i }): Item => i);
  const rest = sums ? { value: changing ? (unsure.length ? null : diff(low?.value ?? null, top!.value)) : total, ...(changing ? { before: unsure.length ? null : (low?.value ?? null), after: total } : {}) } : {};
  if (ask.tally === "average") {
    const known = items.flatMap((i) => (i.value === null ? [] : [i.value]));
    return { ok: true, value: known.length && known.length === of && !unknown.size && !mixed ? clean(sumOf(known) / of) : null, items: list, unknown: [...unknown], rows, of, ...(nameless ? { nameless } : {}), ...unplaced, ...(timed ? parted(spansIn(items)) : {}), ...(ask.how !== "count" && ask.how !== "distinct" && shared ? { unit: shared } : {}) };
  }
  if (ask.tally) return { ok: true, value: unknown.size && ask.having ? null : of, items: list, unknown: [...unknown], rows, of };
  const stretches = changing ? ends : ask.want === "trend" && timed ? spansIn(items) : [];
  const here = begun?.filter((s) => list.some((i) => i.name === s.name));
  return { ok: true, ...(mixed ? { mixed: true } : {}), ...parted(stretches), ...(here?.length ? { short: here } : {}), ...(over ? { over: { name: over.name, value: over.value! } } : {}), ...(nameless ? { nameless } : {}), ...(baseless.length ? { baseless } : {}), ...(tied.length ? { tied } : {}), ...unplaced, ...without, ...rest, items: list, unknown: [...unknown], rows, of, ...(ask.how !== "count" && ask.how !== "distinct" && shared ? { unit: shared } : {}) };
}

/**
 * The date an ask goes by: the one it compares by, or is put together by. With neither, the one that is
 * only a day, as "date" beside "paid_on" says when the row itself is of. Never the first there is: the order of the fields says nothing.
 */
export function dateOf(ask: Ask, sheet: Sheet): Column | undefined {
  const dates = datesOf(sheet);
  const on = [ask.from, ask.to].flatMap((e) => (e && "span" in e && e.on ? [e.on] : []))[0] ?? ask.by;
  const rank = (c: Column) => `${/^(as_?of|snapshot|date|day|week|month|quarter|year)/i.test(c.key) ? 0 : 1}${c.key}`;
  return dates.find((c) => c.key === on) ?? dates.sort((a, b) => (rank(a) < rank(b) ? -1 : 1))[0];
}
/** A stretch of time under the name data would give it. */
export function labelOf(grain: Grain, span: Span): string {
  const [y, m] = [span.from.slice(0, 4), Number(span.from.slice(5, 7))];
  return grain === "month" ? span.from.slice(0, 7) : grain === "quarter" ? `${y}-Q${Math.ceil(m / 3)}` : grain === "year" ? y : span.from;
}
