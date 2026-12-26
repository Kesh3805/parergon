/**
 * The same asks, over a table in a database. It is asked for one line for each group and never for the rows, and from
 * there on the code is the one that rows go through: conditions on figures, shares, order, ties and the sentence.
 *
 * Nothing in a statement is written by a model or a browser. Tables and columns are those the app declares, and every
 * value is a parameter. Who may see which rows is the app's to say, in `only`, with each question.
 */
import { humanize } from "../catalog/format.js";
import { fieldsOf, metOf, TODAY, type Ask, type Condition, type End, type Figure, type Stop } from "./ask.js";
import { checkAsk, sayStop } from "./check.js";
import type { DeskAnswer } from "./desk.js";
import { datedBy, isShareOf, nameAt, ONE_OF, settle, shortOf, unlike, whenOf, worked, type Item, type Result, type Side } from "./run.js";
import { addsUp, isPlain, periodOf, type Adds, type Column, type Row, type Sheet, type Sheets } from "./sheet.js";
import { otherOf, sayChoice } from "./beside.js";
import type { Step } from "./steps.js";
import { heldTurn, turnOf } from "./talk.js";
import { asksOf } from "./split.js";
import { termsOf, type Terms } from "./terms.js";
import { addDays, type Span } from "./time.js";
import { stems } from "./words.js";

export type Dialect = "postgres" | "sqlite";
export interface TableColumn {
  /**
   * `name`: things to group and narrow by. `id`: one for each row. `figure`: a number. `date`: a calendar day.
   * `flag`: yes or no. `currency`: the code that the row's figures are in.
   */
  readonly is: "name" | "id" | "figure" | "date" | "flag" | "currency";
  /** Where it comes from when that is more than a column: `(placed_at at time zone 'Europe/Berlin')::date`. It goes into the statement as it is, so write it yourself. */
  readonly sql?: string;
  readonly label?: string;
  /** For figures: "EUR", "EUR/100" for cents, "%", "s". */
  readonly unit?: string;
  /** For figures: `sum` adds up, `level` adds up over things and not over days, `rate` never does. Otherwise told from the name. */
  readonly adds?: Adds;
  /** Other words for it. */
  readonly also?: readonly string[];
  /** What it means, for the model. */
  readonly about?: string;
  /** For names: all there are. Without it, the database is asked for the first few hundred. */
  readonly values?: readonly (string | number | boolean)[];
}
export interface Table {
  /** What the rows are called: "orders". */
  readonly name: string;
  /** The table or view, when it is not `name`: `reporting.orders_v`. It goes into the statement as it is. */
  readonly from?: string;
  readonly columns: Readonly<Record<string, TableColumn>>;
  /** What your team means by its own words, made of these columns. */
  readonly terms?: Terms;
}
type Allowed = string | number | bigint | boolean;
/** Rows somebody may see, by columns of the table: `{ tenant_id: 42, region: ["EU", "UK"] }`. An empty list is no rows. Never part of an ask. */
export type Only = Readonly<Record<string, Allowed | readonly Allowed[]>>;
export interface Statement {
  readonly sql: string;
  readonly params: readonly (string | number | null)[];
}
export interface SourceOptions {
  readonly table: Table;
  readonly dialect: Dialect;
  /** Runs one statement and gives back its rows as objects. Give it a connection that can only read, and a time limit. */
  readonly query: (sql: string, params: readonly (string | number | null)[]) => Promise<readonly Row[]> | readonly Row[];
  /** Which rows this person may see. Say `"all"` when it is every one. */
  readonly only: Only | "all";
  /** The day it is, as "2026-12-01". */
  readonly today?: string;
}
export interface Source {
  /** What the table holds, as a check of an ask needs it. */
  readonly sheets: Sheets;
  /**
   * Answers an ask, wherever it came from: a model, or a press in a browser. It is checked against the table again, and
   * only the rows of `only` are looked at, so an ask is a question and never a permission.
   */
  /** Whether it matters which meaning is picked, in a sentence. One query for each. */
  weigh(next: readonly Step[]): Promise<string>;
  answer(question: string, ask: unknown, /** Said under the answer, as the check found them. */ notes?: readonly string[]): Promise<DeskAnswer>;
}

/** Most values of a name that a model and the checks are told of. */
const MOST_NAMES = 200;
/** Most groups one ask may bring back. */
const MOST_GROUPS = 5000;

type Param = string | number | null;
/** A class, so that nothing out of an ask can pass for one. */
class Piece {
  constructor(readonly text: readonly string[], readonly values: readonly Param[] = []) {}
}
const raw = (text: string): Piece => new Piece([text]);
const YES = raw("(1 = 1)");
// Not "FALSE": SQLite takes that for a column, in a table that has one called so.
const NO = raw("(1 = 0)");
/** What `trim` takes away here, so that a name is the same name there. */
const BLANKS = "\t\n\v\f\r \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff";
/** Text between the values, so that a value can only ever become a parameter. */
function sql(strings: TemplateStringsArray, ...parts: readonly (Piece | Param)[]): Piece {
  const text = [strings[0]!];
  const values: Param[] = [];
  parts.forEach((p, i) => {
    if (p instanceof Piece) {
      text[text.length - 1] += p.text[0]!;
      text.push(...p.text.slice(1));
      values.push(...p.values);
      text[text.length - 1] += strings[i + 1]!;
    } else {
      values.push(p);
      text.push(strings[i + 1]!);
    }
  });
  return new Piece(text, values);
}
const join = (pieces: readonly Piece[], by: string): Piece => pieces.reduce((a, b, i) => (i ? sql`${a}${raw(by)}${b}` : b), raw(""));
const written = ({ text, values }: Piece, dialect: Dialect): Statement => ({ sql: text.reduce((a, b, i) => `${a}${dialect === "postgres" ? `$${i}` : "?"}${b}`), params: values });
/** SQLite reads "a name it does not know" as text, and would add up the name. In backticks it says there is no such column. */
const quoted = (name: string, dialect: Dialect): string => {
  if (!name || name.includes("\0")) throw new Error(`"${name}" is no name for a column or a table.`);
  return dialect === "postgres" ? `"${name.replace(/"/g, '""')}"` : `\`${name.replace(/`/g, "``")}\``;
};

const not = (stop: Stop): Result => ({ ok: false, ...stop });
const own = (table: Table, key: string): TableColumn | undefined => (Object.hasOwn(table.columns, key) ? table.columns[key] : undefined);

/** A statement's parts for one table and one person. */
function writer(table: Table, dialect: Dialect, only: Only | "all") {
  const pg = dialect === "postgres";
  const name = (key: string): string => quoted(key, dialect);
  const keys = Object.keys(table.columns);
  // Under names of our own, which no column of the table can have.
  const alias = (key: string): string => `prg_${keys.indexOf(key)}`;
  const place = (key: string): Piece => {
    if (!own(table, key)) throw new Error(`"${key}" is not declared.`);
    return raw(alias(key));
  };
  const named = (key: string): boolean => ["name", "id", "currency"].includes(own(table, key)!.is);
  /** A value as `rows` gives it: names and ids are text, whatever they are kept as. */
  const value = (v: unknown, key: string): Param => (named(key) ? String(v).trim() : pg ? String(v) : Number(v === true || v === "true" || v === 1));
  const number = (p: Piece): Piece => (pg ? sql`(${p})::numeric` : sql`(CASE WHEN typeof(${p}) IN ('integer', 'real') THEN ${p} END)`);
  const amount = (n: unknown): Piece => {
    if (typeof n !== "number" || !Number.isFinite(n)) throw new Error("A limit is a number.");
    return pg ? sql`${String(n)}::numeric` : sql`${n}`;
  };
  /** Worked-out figures keep fifteen digits, as they do in rows: 0.1 + 0.2 is 0.3, and not above it. */
  const clean = (p: Piece): Piece => (pg ? sql`((${p})::float8)::numeric` : sql`CAST(printf('%.15g', ${p}) AS REAL)`);
  const day = (key: string): Piece => (pg ? sql`to_char(${place(key)}, 'YYYY-MM-DD')` : sql`substr(${place(key)}, 1, 10)`);
  /** With its clock: stock counted in the morning and again at night is not twice the stock. */
  const moment = (key: string): Piece => (pg ? sql`(${place(key)})::text` : place(key));
  // Half-open, so a day with a clock is in it to its last second.
  const during = (key: string, { from, to }: Span): Piece => {
    const at = place(key);
    const end = pg ? raw("::date") : raw("");
    const parts = [...(from > "0001-01-01" ? [sql`${at} >= ${from}${end}`] : []), ...(to < "9999-12-31" ? [sql`${at} < ${addDays(to, 1)}${end}`] : [])];
    return parts.length ? sql`(${join(parts, " AND ")})` : sql`(${at} IS NOT NULL)`;
  };
  const dated = (f: Figure): boolean => typeof f === "string" && (own(table, f)?.is === "date" || (f === TODAY && !own(table, f)));
  /** Seconds from one time to another. From a day to a moment is not known to the hour, and until today is to the day. */
  const length = (a: string, b: string, today: string | undefined): Piece => {
    const now = [a, b].some((f) => f === TODAY && !own(table, f));
    const at = (f: string): Piece => (f === TODAY && !own(table, f) ? (pg ? sql`${today ?? null}::date` : sql`${today ?? null}`) : now ? (pg ? sql`${place(f)}::date` : sql`substr(${place(f)}, 1, 10)`) : place(f));
    const [x, y] = [at(a), at(b)];
    if (pg) return now ? sql`((${x} - ${y}) * 86400)::numeric` : sql`(CASE WHEN (pg_typeof(${x}) = 'date'::regtype) = (pg_typeof(${y}) = 'date'::regtype) THEN (EXTRACT(EPOCH FROM ${x}) - EXTRACT(EPOCH FROM ${y}))::numeric END)`;
    return sql`(CASE WHEN (length(${x}) > 10) = (length(${y}) > 10) THEN ROUND((julianday(${x}) - julianday(${y})) * 86400.0, 3) END)`;
  };
  /** A figure of one row. Nothing when a part of it is not there, or it would be divided by nothing. */
  const figure = (of: Figure, sheet: Pick<Sheet, "columns" | "today">): Piece => {
    if (typeof of === "string") return number(place(of));
    if ("met" in of) {
      const all = sql`(${join(of.met.map((c) => (c.during ? sql`(${place(c.field as string)} IS NOT NULL AND ${meets(c, sheet)})` : meets(c, sheet))), " AND ")})`;
      return sql`(CASE WHEN ${all} THEN 1 WHEN NOT ${all} THEN 0 END)`;
    }
    const [op, [a, b]] = Object.entries(of)[0] as [string, [Figure, Figure]];
    if (op === "minus" && [a, b].every((f) => dated(f))) return length(a as string, b as string, sheet.today);
    const [x, y] = [figure(a, sheet), figure(b, sheet)];
    const share = (f: Figure) => typeof f === "string" && sheet.columns.find((c) => c.key === f)?.unit === "%";
    const made = op === "over" ? sql`(${raw(pg ? "" : "1.0 * ")}${x} / NULLIF(${y}, 0))` : op === "times" ? sql`(${x} * ${y}${raw(share(a) ? " * 0.01" : "")}${raw(share(b) ? " * 0.01" : "")})` : sql`(${x} ${raw(op === "minus" ? "-" : "+")} ${y})`;
    return pg ? clean(made) : sql`(CASE WHEN ${made} IS NOT NULL THEN ${clean(made)} END)`;
  };
  /** Whether a row meets it. Null when the row does not hold what it needs. */
  const meets = (c: Condition, sheet: Pick<Sheet, "columns" | "today">): Piece => {
    const key = c.field as string;
    if (c.is || c.not) {
      const all = (c.is ?? c.not)!;
      const known = all.filter((v) => v !== null);
      const at = place(key);
      const has = known.length ? sql`(${at} IS NOT NULL AND ${at} IN (${join(known.map((v) => sql`${value(v, key)}`), ", ")}))` : NO;
      const none = all.includes(null) ? sql`${at} IS NULL` : NO;
      return c.is ? sql`(${has} OR ${none})` : sql`(NOT ${has} AND NOT ${none})`;
    }
    if (c.during) return during(key, c.during);
    if (c.outside) return sql`(NOT ${during(key, c.outside)})`;
    const sign = c.than && (c.than.is === "more" ? ">" : c.than.is === "less" ? "<" : "=");
    if (c.than) return own(table, key)?.is === "date" ? sql`(${day(key)} ${raw(sign!)} ${day(c.than.field)})` : sql`(${figure(key, sheet)} ${raw(sign!)} ${figure(c.than.field, sheet)})`;
    const n = figure(c.field, sheet);
    return sql`(${join(([["above", ">"], ["below", "<"], ["atLeast", ">="], ["atMost", "<="]] as const).flatMap(([k, s]) => (c[k] === undefined ? [] : [sql`${n} ${raw(s)} ${amount(c[k])}`])), " AND ")})`;
  };
  const allowed = only === "all" ? [] : Object.entries(only).map(([k, v]) => {
    const values = (Array.isArray(v) ? v : [v]).map((x: unknown): Piece => {
      if (typeof x === "string" || typeof x === "bigint") return sql`${String(x)}`;
      if (typeof x === "boolean") return sql`${pg ? String(x) : Number(x)}`;
      if (typeof x !== "number") throw new Error(`"only" has no value for "${k}".`);
      if (!Number.isSafeInteger(x)) throw new Error(`"only" has a number for "${k}" that is not whole or not exact. Give it as text.`);
      // SQLite gets every number as a decimal, and to a column of text 42 would be "42.0".
      return pg ? sql`${String(x)}` : sql`CAST(${x} AS INTEGER)`;
    });
    return values.length ? sql`${raw(name(k))} IN (${join(values, ", ")})` : NO;
  });
  if (only !== "all" && !allowed.length) throw new Error('`only` is empty, which says nothing about whose rows these are. Say "all" when it is every one.');
  const whole = raw(table.from ?? name(table.name));
  /** The rows somebody may see, with the declared columns under their own names. All else is asked of this. */
  const rows = (keys: readonly string[]): Piece => {
    const columns = keys.map((k) => {
      const c = own(table, k)!;
      const at = raw(c.sql === undefined ? name(k) : `(${c.sql})`);
      const held = !named(k) ? at : pg ? sql`btrim(${at}::text, ${BLANKS})` : sql`trim(CAST(${at} AS TEXT), ${BLANKS})`;
      return sql`${named(k) ? sql`(CASE WHEN lower(${held}) NOT IN ('', 'n/a', 'null', 'none', '-', '–', '—') THEN ${held} END)` : held} AS ${raw(alias(k))}`;
    });
    return sql`FROM (SELECT ${columns.length ? join(columns, ", ") : raw("1 AS prg_1")} FROM ${allowed.length ? sql`(SELECT * FROM ${whole} WHERE ${join(allowed, " AND ")})` : whole} t) t`;
  };
  return { pg, place, day, moment, during, figure, meets, rows, write: (p: Piece) => written(p, dialect) };
}

const ROLE = { name: "name", id: "id", figure: "measure", date: "time", flag: "flag", currency: "unit" } as const;
function columnsOf(table: Table): Column[] {
  const keys = Object.keys(table.columns);
  return keys.map((key): Column => {
    const c = table.columns[key]!;
    const base = { key, label: c.label ?? humanize(key), role: ROLE[c.is], stems: [...stems(key), ...(c.also ?? []).flatMap(stems)], ...(c.about ? { about: c.about } : {}) };
    if (c.is !== "figure") return base;
    const time = periodOf(key, keys);
    return { ...base, adds: c.adds ?? addsUp(key, c.unit, keys), ...(c.unit ? { unit: c.unit } : {}), ...(time ? { period: time.period, figure: time.figure } : {}) };
  });
}

const plain = (v: unknown): unknown => (typeof v === "bigint" ? (Number.isSafeInteger(Number(v)) ? Number(v) : String(v)) : v);
const numeric = (v: unknown): number => (v === null || v === undefined ? 0 : Number(v));
/** A figure as the database sent it: "12.50" from one driver, 12.5 from another. */
const figureIn = (v: unknown): number | null => {
  const n = v === null || v === undefined ? NaN : Number(v);
  return Number.isFinite(n) ? n : null;
};

/** The statement for an ask, and what to make of its rows. Nothing is run. */
export function compile(ask: Ask, sheet: Sheet, table: Table, dialect: Dialect, only: Only | "all"): Stop | { readonly statement: Statement; readonly answer: (rows: readonly Row[], /** Without `top`: the first among the rest. */ all?: boolean) => Result } {
  const w = writer(table, dialect, only);
  const refuse = (what: string): Stop => ({ stop: "not-asked", what });
  if (ask.want === "rows") return refuse("a list of single rows");
  if (ask.how === "median") return refuse("a median");
  if (ask.among) return refuse("a question inside a question");
  const calcs = [ask.of, ...[...metOf(ask.of), ...(ask.where ?? [])].map((c) => c.field)].filter((f): f is Exclude<Figure, string> => f !== undefined && typeof f !== "string");
  let made: Column | undefined;
  for (const f of calcs) {
    const x = worked(f, sheet);
    if ("stop" in x) return x;
    if (f === ask.of) made = x.sheet.columns.at(-1)!;
  }
  const column = (key: string | undefined) => sheet.columns.find((c) => c.key === key);
  const asked = [...fieldsOf(ask.of), ask.by, ...(ask.where ?? []).flatMap((c) => [...fieldsOf(c.field), ...(c.than ? [c.than.field] : [])]), ...[ask.from, ask.to].flatMap((e) => (e ? ("key" in e ? [e.key] : e.on ? [e.on] : []) : []))];
  for (const key of asked) if (key !== undefined && key !== TODAY && !own(table, key)) return { stop: "missing", what: key };

  const odd = unlike(ask, sheet);
  if (odd) return odd;
  const measure = made ?? column((ask.of as string | undefined) ?? (ask.from && "key" in ask.from ? ask.from.key : undefined));
  if (ask.how !== "count" && ask.how !== "distinct" && measure?.role !== "measure") return { stop: "missing", what: "a figure for that" };
  const on = [ask.from, ask.to].flatMap((e) => (e && "span" in e && e.on ? [e.on] : []))[0];
  const time = column(on) ?? sheet.columns.find((c) => c.role === "time");
  const codes = !made && measure && isPlain(measure) ? undefined : sheet.columns.find((c) => c.role === "unit");
  const by = column(ask.by);
  const counting = ask.how === "count" || ask.how === "distinct";
  const ratio = typeof ask.of === "object" && "over" in ask.of && (ask.how === "sum" || ask.how === "avg") ? ask.of.over : undefined;
  if (ask.how === "sum" && !ratio && measure?.adds === "rate") return { stop: "no-sum", field: measure.key, why: "rate" };
  const changing = ask.want === "change" && ask.from && ask.to;
  const ends: readonly (End | undefined)[] = changing ? [ask.to, ask.from] : [undefined];

  // Days are put together into weeks and quarters here. Different things in a month are not those of its days added up.
  const daily = by?.role === "time";
  const part = daily && ask.how === "distinct" ? { month: 7, year: 4, day: 10, week: 0, quarter: 0, weekday: 0 }[ask.grain ?? "day"] : 10;
  if (part === 0) return refuse(`how many different ones there were ${ask.grain === "weekday" ? "on a day of the week" : `in a ${ask.grain}`}`);
  const group = by && (daily ? (part === 10 ? w.day(by.key) : sql`substr(${w.day(by.key)}, 1, ${raw(String(part))})`) : w.place(by.key));

  const kept = (ask.where ?? []).filter((c) => !isShareOf(ask, c));
  const conditions = [...kept.map((c) => w.meets(c, sheet)), ...(ask.only && ask.by ? [w.meets({ field: ask.by, is: ask.only }, sheet)] : [])];
  const every = conditions.length ? join(conditions, " AND ") : YES;
  // Said once more where an index can use it: these leave out only rows that surely do not match.
  const early = kept.flatMap((c) => (typeof c.field !== "string" ? [] : c.is && !c.is.includes(null) ? [w.meets(c, sheet)] : c.during ? [sql`(${w.during(c.field, c.during)} OR ${w.place(c.field)} IS NULL)`] : []));
  const used = [...new Set([...asked.filter((k) => k !== TODAY || own(table, TODAY)), time?.key, codes?.key, ...(measure && own(table, measure.key) ? [measure.key] : [])])].filter((k): k is string => k !== undefined);
  const left = (ask.where ?? []).find((c) => c.not && !c.not.includes(null));
  const dated = datedBy(ask.where);
  const level = ask.how === "sum" && measure?.adds === "level" && !!time;
  const sides = ends.map((e, i): readonly (readonly [string, Piece])[] => {
    const inIt = e && "span" in e ? sql`prg_m AND ${w.during(time!.key, e.span)}` : raw("prg_m");
    const when = (p: Piece) => sql`CASE WHEN ${inIt} THEN ${p} END`;
    const figures = counting ? [] : ratio ? ratio.map((f) => w.figure(f, sheet)) : [w.figure(e && "key" in e ? e.key : ask.of!, sheet)];
    const of = ask.how === "distinct" ? [w.place(e && "key" in e ? e.key : (ask.of as string))] : figures;
    const put = ask.how === "distinct" ? "COUNT(DISTINCT " : ask.how === "min" ? "MIN(" : ask.how === "max" ? "MAX(" : "SUM(";
    return [
      [`n${i}`, sql`COUNT(${when(raw("1"))})`],
      ...of.map((p, x) => [`v${i}${x}`, sql`${raw(put)}${when(p)})`] as const),
      ...(figures.length ? [[`k${i}`, sql`COUNT(${when(ratio ? sql`${figures[0]!} + ${figures[1]!}` : figures[0]!)})`] as const] : []),
      ...(level ? [[`a${i}`, sql`MIN(${when(w.moment(time!.key))})`] as const, [`z${i}`, sql`MAX(${when(w.moment(time!.key))})`] as const, [`d${i}`, sql`COUNT(${when(w.moment(time!.key))})`] as const] : []),
    ];
  });
  const money = codes && measure && !counting && !metOf(ask.of).length;
  const shown = [
    ...sides.flat(),
    ["u", sql`COUNT(CASE WHEN prg_m IS NULL THEN 1 END)`] as const,
    ...(dated.length ? [["y", sql`COUNT(CASE WHEN prg_m IS NULL AND (${join(dated.map((k) => sql`${w.place(k)} IS NULL`), " OR ")}) THEN 1 END)`] as const] : []),
    ...(left ? [["o", sql`COUNT(CASE WHEN prg_m AND ${w.place(left.field as string)} IS NULL THEN 1 END)`] as const] : []),
    ...(money ? [["ca", sql`MIN(CASE WHEN prg_m THEN ${w.place(codes.key)} END)`] as const, ["cz", sql`MAX(CASE WHEN prg_m THEN ${w.place(codes.key)} END)`] as const] : []),
  ];
  const selected = join(shown.map(([name, p]) => sql`${p} AS ${raw(name)}`), ", ");
  // Whether a row matches is worked out once, as a column beside its own. A row that surely does not is left behind.
  const matched = sql`FROM (SELECT t.*, (${every}) AS prg_m ${w.rows(used)}${raw(early.length ? " WHERE " : "")}${join(early, " AND ")}) t WHERE COALESCE(prg_m, ${YES})`;
  const first = ask.order === "asc" ? raw("ASC") : raw("DESC");
  const sorter = ratio ? sql`(CASE WHEN n0 = k0 THEN 1.0 * v00 / NULLIF(v01, 0) END)` : counting ? raw(ask.how === "count" ? "n0" : "v00") : ask.how === "avg" ? raw("(1.0 * v00 / NULLIF(k0, 0))") : ask.how === "min" || ask.how === "max" ? raw("v00") : raw("(CASE WHEN n0 = k0 THEN v00 END)");
  // One statement, so that the whole and its parts are of one moment. Said by `prg_is`: the whole, a group, a day there is.
  const names = shown.map(([name]) => name);
  const none = (keys: readonly string[]) => keys.map((k) => `NULL AS ${k}`).join(", ");
  const blank = none(names);
  const ordered = sql`SELECT s.*, ROW_NUMBER() OVER (ORDER BY ${sorter} IS NULL, ${sorter} ${first}, g) AS i, MIN(${sorter}) OVER () AS least, COUNT(CASE WHEN n0 > 0 AND ${sorter} IS NULL THEN 1 END) OVER () AS bare FROM (SELECT ${group ?? raw("NULL")} AS g, ${selected} ${matched} GROUP BY ${group ?? raw("1")}) s`;
  const columnsOut = raw(names.join(", "));
  const statement = w.write(join([
    sql`SELECT 0 AS prg_is, ${selected}, ${group ? sql`COUNT(DISTINCT CASE WHEN prg_m THEN ${group} END)` : raw("0")} AS groups, NULL AS d ${raw(group ? `, ${none(["g", "i", "least", "bare"])}` : "")} ${matched}`,
    ...(group ? [sql`SELECT 1 AS prg_is, ${columnsOut}, NULL AS groups, NULL AS d, g, i, least, bare FROM (${ordered}) r WHERE i <= ${raw(String(MOST_GROUPS + 1))}`] : []),
    ...(time && (changing || (daily && by!.key === time.key)) ? [sql`SELECT 2 AS prg_is, ${raw(blank)}, NULL AS groups, d ${raw(group ? `, ${none(["g", "i", "least", "bare"])}` : "")} FROM (SELECT DISTINCT ${w.day(time.key)} AS d ${w.rows([time.key])}) t`] : []),
  ], " UNION ALL "));

  const answer = (results: readonly Row[], all = false): Result => {
    const { top, ...rest } = ask;
    const taken = all || top === undefined ? (rest as Ask) : ask;
    const total = results.find((r) => numeric(r["prg_is"]) === 0) ?? {};
    const lines = results.filter((r) => numeric(r["prg_is"]) === 1).sort((a, b) => numeric(a["i"]) - numeric(b["i"]));
    const days = results.flatMap((r) => (numeric(r["prg_is"]) === 2 ? (whenOf(r["d"]) ?? []) : []));
    if (changing) for (const e of [ask.from, ask.to]) if (e && "span" in e && !days.some((d) => d.from >= e.span.from && d.to <= e.span.to)) return not({ stop: "missing", what: `anything for ${e.said}` });
    const cut = lines.length > MOST_GROUPS;
    if (cut && (daily || changing || ask.having?.length || ask.tally)) return not({ stop: "too-many", field: by!.label.toLowerCase(), most: MOST_GROUPS });

    const held = new Set((money ? [total["ca"], total["cz"]] : []).filter((v) => v !== null && v !== undefined).map(String));
    if (held.size > 1 && (ask.by !== codes!.key || ask.want === "share")) return not({ stop: "no-sum", field: measure!.key, why: "currencies" });
    const mixed = held.size > 1;
    const unit = mixed ? undefined : (measure?.unit ?? (held.size && /^[A-Z]{3}$/.test([...held][0]!) ? [...held][0] : undefined));

    /** Lines that belong together: the days of a month, or one line. */
    const side = (rows: readonly Row[], i: number): Side | Stop => {
      const add = (k: string) => rows.reduce((n, r) => n + numeric(r[k]), 0);
      const n = add(`n${i}`);
      const out = (value: number | null, blank = 0): Side => ({ value: value === null ? null : Number(value.toPrecision(15)), n, blank: blank ? [`${blank.toLocaleString("en-US")} ${blank === 1 ? "row" : "rows"}`] : [], rows: [] });
      if (ask.how === "count") return out(n);
      if (ask.how === "distinct") return out(numeric(rows[0]?.[`v${i}0`]));
      const known = add(`k${i}`);
      const got = rows.flatMap((r) => figureIn(r[`v${i}0`]) ?? []);
      if (level && n > 1) {
        const from = rows.map((r) => r[`a${i}`]).filter(Boolean).sort()[0];
        if (add(`d${i}`) < n || from !== rows.map((r) => r[`z${i}`]).filter(Boolean).sort().at(-1)) return { stop: "no-sum", field: measure!.key, why: "over-time" };
      }
      const some = ONE_OF.has(ask.how) && !ratio && known > 0;
      if ((known < n && !some) || (n > 0 && !got.length)) return out(null, Math.max(1, n - known));
      const left = some && known < n ? { left: n - known } : {};
      if (ratio) { const under = add(`v${i}1`); return out(under === 0 ? null : add(`v${i}0`) / under); }
      if (!n) return out(null);
      const sum = got.reduce((a, b) => a + b, 0);
      return { ...out(ask.how === "sum" ? sum : ask.how === "avg" ? sum / known : ask.how === "min" ? Math.min(...got) : Math.max(...got)), ...left };
    };
    const pair = (rows: readonly Row[]) => ({ late: side(rows, 0), ...(changing ? { early: side(rows, 1) } : {}) });
    const groups = new Map<string, { name: Item["name"]; rows: Row[] }>();
    let nameless = 0;
    for (const line of lines) {
      let g = plain(line["g"]);
      const n = numeric(line["n0"]) + numeric(line["n1"]);
      if (g === null || g === undefined || g === "") { nameless += "key" in (ask.from ?? {}) ? numeric(line["n0"]) : n; continue; }
      if (!n && !changing) continue;
      if (by!.role === "flag") g = g === true || g === 1 || g === "true" || g === "t";
      const name = nameAt(ask, by!, g);
      const at = groups.get(String(name));
      if (at) at.rows.push(line); else groups.set(String(name), { name, rows: [line] });
    }
    // What has no day is in no stretch of time.
    const undated = numeric(total["y"]);
    const unsure = numeric(total["u"]) - undated;
    const missing = numeric(total["o"]);
    const limit = (ask.where ?? []).find((c) => c.during && c.field === time?.key)?.during;
    const r = settle(taken, {
      ...pair([total]),
      ...(group ? { groups: [...groups.values()].map((x) => ({ name: x.name, ...pair(x.rows) })) } : {}),
      unsure: unsure ? [`${unsure.toLocaleString("en-US")} ${unsure === 1 ? "row" : "rows"}`] : [],
      rows: [], nameless, mixed, measure, ratio: !!ratio, timed: daily && by!.key === time?.key,
      short: (spans) => (time && (ask.how === "sum" || ask.how === "count" || ask.want === "trend") ? shortOf(days, sheet.today, spans, limit) : []),
      ...(undated ? { undated: { ...(dated.length === 1 ? { field: dated[0]! } : {}), rows: undated } } : {}),
      ...(missing ? { unplaced: { field: left!.field as string, rows: missing } } : {}),
      ...(unit ? { unit } : {}),
      least: figureIn(lines[0]?.["least"]),
      ...(cut ? { bare: numeric(lines[0]?.["bare"]) - lines.filter((l) => numeric(l["n0"]) > 0 && l["g"] !== null && figureIn(l["k0"]) !== numeric(l["n0"]) && !counting).length } : {}),
    });
    return r.ok && cut ? { ...r, of: Math.max(r.of, numeric(total["groups"])) } : r;
  };
  return { statement, answer };
}

/** Opens a table: asks the database what its columns hold, once, and answers asks over it. */
export async function openTable({ dialect, query, today, ...given }: SourceOptions): Promise<Source> {
  if (given.only === undefined || given.only === null) throw new Error('`openTable` needs `only`: the rows this person may see, or "all".');
  // As they are now: what a caller does to its own objects later is not a change of who may see what.
  if (given.only !== "all" && (typeof given.only !== "object" || Array.isArray(given.only) || Reflect.ownKeys(given.only).length !== Object.keys(given.only).length || ![Object.prototype, null].includes(Object.getPrototypeOf(given.only)))) throw new Error('`only` is "all", or a plain object of columns and values.');
  const only = given.only === "all" ? given.only : Object.fromEntries(Object.entries(given.only).map(([k, v]) => [k, Array.isArray(v) ? [...v] : v])) as Only;
  const table: Table = { ...given.table, columns: Object.fromEntries(Object.entries(given.table.columns).map(([k, c]) => [k, { ...c }])) };
  const w = writer(table, dialect, only);
  const go = async ({ sql: text, params }: Statement): Promise<readonly Row[]> => query(text, params);
  const columns = columnsOf(table);
  const kinds = columns.map((c) => table.columns[c.key]!);
  const outline = await go(w.write(sql`SELECT COUNT(*) AS n${join(columns.map((c, i) => {
    const at = c.role === "time" ? w.day(c.key) : c.role === "measure" ? w.figure(c.key, { columns }) : w.place(c.key);
    const kind = c.role === "time" && w.pg ? sql`, MIN(pg_typeof(${w.place(c.key)})::text) AS ${raw(`t${i}`)}` : raw("");
    return c.role === "flag" ? sql`, COUNT(${at}) AS ${raw(`k${i}`)}` : sql`, COUNT(${at}) AS ${raw(`k${i}`)}, MIN(${at}) AS ${raw(`a${i}`)}, MAX(${at}) AS ${raw(`z${i}`)}${kind}`;
  }), "")} ${w.rows(columns.map((c) => c.key))}`));
  const facts = outline[0] ?? {};
  const count = numeric(facts["n"]);
  const held = await Promise.all(columns.map(async (c, i): Promise<{ readonly values: readonly unknown[]; readonly more?: true }> => {
    const blank = numeric(facts[`k${i}`]) < count ? [null] : [];
    if (String(facts[`t${i}`] ?? "") === "timestamp with time zone") throw new Error(`"${c.key}" is a moment, and which day that is depends on where. Say so in its "sql", as in: (${c.key} at time zone 'Europe/Berlin')::date`);
    if (c.role === "flag") return { values: [true, false, ...blank] };
    if (c.role === "name" || c.role === "unit") {
      if (kinds[i]!.values) return { values: [...kinds[i]!.values, ...blank] };
      const found = await go(w.write(sql`SELECT DISTINCT ${w.place(c.key)} AS v ${w.rows([c.key])} WHERE ${w.place(c.key)} IS NOT NULL ORDER BY 1 LIMIT ${raw(String(MOST_NAMES + 1))}`));
      return { values: [...found.slice(0, MOST_NAMES).map((r) => plain(r["v"])), ...blank], ...(found.length > MOST_NAMES ? { more: true as const } : {}) };
    }
    const ends = [facts[`a${i}`], facts[`z${i}`]].filter((v) => v !== null && v !== undefined).map((v) => (c.role === "measure" ? Number(v) : plain(v)));
    return { values: [...new Set(ends), ...blank], ...(c.role === "id" ? { more: true as const } : {}) };
  }));
  const rows = Array.from({ length: Math.max(0, ...held.map((h) => h.values.length)) }, (_, r): Row => Object.fromEntries(columns.map((c, i) => [c.key, held[i]!.values[r % (held[i]!.values.length || 1)] ?? null])));
  const terms = termsOf(table.terms ?? {}, columns, today);
  for (const t of terms) if (t.lacks.length) throw new Error(`"${t.name}" is made of "${t.lacks[0]}", which is no column of "${table.name}".`);
  const label = humanize(table.name);
  const sheet: Sheet = { path: `/${table.name}`, label, nouns: stems(table.name), columns: columns.map((c, i) => (held[i]!.more ? { ...c, more: true as const } : c)), rows, at: rows.map((_, i) => i), partial: false, held: count, terms, ...(today ? { today } : {}) };
  const sheets: Sheets = { data: undefined, sheets: [sheet], facts: [] };
  const work = async (ask: Ask): Promise<readonly [Result, Result | undefined]> => {
    const made = compile(ask, sheet, table, dialect, only);
    if ("stop" in made) return [not(made), undefined];
    const results = await go(made.statement);
    return [made.answer(results), made.answer(results, true)];
  };
  return {
    sheets,
    async weigh(next) {
      const each = next.filter((s) => s.reading !== undefined);
      const found = await Promise.all(each.map((s) => work(s.ask)));
      return sayChoice(each.map((s, i) => ({ name: s.reading!, ask: s.ask, found: found[i]![1] ?? found[i]![0] })));
    },
    async answer(question, said, notes = []) {
      const read = checkAsk(said, sheets);
      const second = read.ok ? otherOf(read.ask) : undefined;
      const [[found, whole], other, lines] = read.ok ? await Promise.all([work(read.ask), second && work(second), read.ask.split ? Promise.all(asksOf(read.ask, sheet).map(async (l) => ({ name: l.name, found: (await work(l.ask))[0] }))) : undefined]) : [[undefined, undefined], undefined, undefined];
      const turn = found && !found.ok ? heldTurn("answer-1", question, found, undefined, sayStop(found)) : read.ok ? turnOf("answer-1", question, read.ask, sheet, found, whole, notes, other?.[0], lines) : heldTurn("answer-1", question, { stop: "not-read", problems: read.problems });
      const text = turn.message.parts.map((p) => (p.type === "text" ? p.text : "")).join("");
      if (!turn.ok) return { ok: false, question, message: turn.message, text };
      return { ok: true, question, ask: turn.ask, source: table.name, message: turn.message, text, ...(notes.length ? { notes } : {}), ...(today ? { today } : {}), kept: { choices: turn.choices, parts: turn.parts, next: turn.next } };
    },
  };
}
