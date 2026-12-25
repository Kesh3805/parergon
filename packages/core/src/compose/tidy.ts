/**
 * Plain rows from results that keep a row's values further down, under dates as names, or as arrays with the
 * column names elsewhere. The input is not changed, no value is converted, and every value can be traced
 * back to where it was.
 */
import { isNameField } from "../catalog/format.js";
import { formatPointer, parsePointer } from "../bindings/pointer.js";
import { resolvePointer } from "../bindings/resolve.js";
import { BLOCKED_KEYS, isPlainObject } from "../protocol/guards.js";

type Row = Readonly<Record<string, unknown>>;

/** As far as describeData walks, and as many objects. */
const MAX_DEPTH = 4;
const MAX_VISITS = 1_000;
const MAX_ROWS = 10_000;
const MAX_COLUMNS = 100;
const MAX_CELLS = 100_000;
/** How many names a value may be below its row. */
const MAX_LEVELS = 4;
const HEADERS = ["columnHeaders", "columns", "headers", "cols"];
/** Where the cells are, beside their headers: "values" from InfluxDB, "data" from pandas. */
const CELLS = ["rows", "values", "data"];
const DATE = /^\d{4}-\d\d(-\d\d)?$/;

/** Where a value was in the original. "key" when it is the name of the property at `path`. */
export interface Source {
  readonly path: string;
  readonly from: "value" | "key";
}
/** Something left as it was, or left out, and why. `path` is in the original, with "*" for every row. */
export interface TidyIssue {
  readonly path: string;
  readonly reason: "collision" | "mixed-shapes" | "too-deep" | "too-large" | "uneven-rows" | "bad-headers" | "a-list" | "no-names";
}
/** Names for the cells of lists that come with none, by pointer: `{ "/prices": ["time", "price"] }`. */
export type ColumnNames = Readonly<Record<string, readonly string[]>>;
export interface Tidied {
  readonly data: unknown;
  readonly sourceOf: (path: string) => Source | undefined;
  readonly issues: readonly TidyIssue[];
}

type Report = (tokens: readonly string[], reason: TidyIssue["reason"]) => void;
/** Where something in one converted list came from, by row number and the pointer below the row. */
type Origin = (row: number, rest: readonly string[]) => Source;

const at = (tokens: readonly string[], from: Source["from"] = "value"): Source => ({ path: formatPointer(tokens), from });
const own = (value: Row, key: string): unknown => (Object.hasOwn(value, key) ? value[key] : undefined);
const isScalar = (v: unknown) => v === null || typeof v === "string" || typeof v === "number" || typeof v === "boolean";
const isDate = (k: string) => DATE.test(k) && !Number.isNaN(Date.parse(k)) && new Date(k).toISOString().startsWith(k);
const tooLarge = (rows: number, columns: number) => rows > MAX_ROWS || columns > MAX_COLUMNS || rows * columns > MAX_CELLS;

/** What is at `path` below a row. Null on the way is null at the end, so that it is not taken for absent. */
function reach(row: unknown, path: readonly string[]): { value: unknown; path: readonly string[] } {
  let value = row;
  for (let i = 0; i < path.length; i++) {
    if (value === null) return { value, path: path.slice(0, i) };
    value = typeof value === "object" ? own(value as Row, path[i]!) : undefined;
  }
  return { value, path };
}

/**
 * Opens fields that hold an object, or a list of one in every row. `null` when the list is too large, nothing
 * when it can stay.
 */
function open(rows: readonly Row[], tokens: readonly string[], report: Report) {
  const columns = new Set<string>();
  for (const row of rows.slice(0, MAX_ROWS)) for (const k of Object.keys(row)) if (!BLOCKED_KEYS.has(k)) columns.add(k);
  const refuse = () => (report(tokens, "too-large"), null);
  if (tooLarge(rows.length, columns.size)) return refuse();

  /** The plain values under one field, as a column's name and the path to it. */
  type Leaf = readonly [name: string, path: readonly string[]];
  const leaves = (values: readonly unknown[], name: string, path: readonly string[], levels: number): Leaf[] => {
    /** What cannot be columns stays whole, in one of its own. */
    const no = (reason: TidyIssue["reason"]): Leaf[] => (report([...tokens, "*", ...path], reason), levels ? [[name, path]] : []);
    const there = values.filter((v) => v != null);
    if (there.every(isScalar)) return [[name, path]];
    if (there.every(Array.isArray)) {
      const full = (there as unknown[][]).filter((v) => v.length);
      if (!full.length) return [];
      const only = full.map((v) => v[0]);
      // Several in one row are records of their own, and none of them speaks for the row.
      if (full.some((v) => v.length > 1) || !(only.every(isPlainObject) || (only.every(isScalar) && rows.length > 1))) return levels || only.some(isPlainObject) ? no("a-list") : [];
      return leaves(only, name, [...path, "0"], levels);
    }
    if (!there.every(isPlainObject)) return no("mixed-shapes");
    if (levels === MAX_LEVELS) return no("too-deep");
    const subs = new Set((there as Row[]).flatMap((v) => Object.keys(v)).filter((k) => !BLOCKED_KEYS.has(k)));
    if (subs.size > MAX_COLUMNS) return no("too-large");
    return [...subs].flatMap((sub) => leaves((there as Row[]).map((v) => own(v, sub)), `${name}.${sub}`, [...path, sub], levels + 1));
  };

  const opened = new Map<string, readonly Leaf[]>();
  const lifted = new Map<string, readonly string[]>();
  for (const k of columns) {
    const values = rows.map((r) => own(r, k));
    if (values.every((v) => v === undefined || isScalar(v))) continue;
    const found = leaves(values, k, [k], 0);
    // Nothing in it can be a column, so it stays whole rather than vanish.
    if (!found.length) continue;
    const names = found.map(([name]) => name);
    if (new Set(names).size < names.length || names.some((name) => (name !== k && columns.has(name)) || lifted.has(name))) {
      report([...tokens, "*", k], "collision");
      continue;
    }
    for (const [name, path] of found) lifted.set(name, path);
    opened.set(k, found);
  }
  if (!opened.size) return undefined;
  if (tooLarge(rows.length, columns.size - opened.size + lifted.size)) return refuse();

  return {
    rows: rows.map((row) => {
      if (!Object.keys(row).some((k) => opened.has(k))) return row;
      return Object.fromEntries(
        Object.entries(row).flatMap(([k, value]): [string, unknown][] => {
          if (BLOCKED_KEYS.has(k)) return [];
          const found = opened.get(k);
          if (!found) return [[k, value]];
          return found.flatMap(([name, path]): [string, unknown][] => {
            const v = reach(row, path).value;
            return v === undefined ? [] : [[name, v]];
          });
        }),
      );
    }),
    /** The pointer below a row, as it was before. */
    before(row: number, rest: readonly string[]): readonly string[] {
      const was = rest.length ? lifted.get(rest[0]!) : undefined;
      return was ? [...reach(rows[row]!, was).path, ...rest.slice(1)] : rest;
    },
  };
}

/** What fits in a heading. */
const MAX_HEADING = 6;
const MAX_WORDS = 60;

/**
 * Rows that each hold a list of rows, such as orders and what is in them, as one row for each of the inner ones.
 * What the outer row says is beside each of its inner rows here, and `describeData` has it said once, over them.
 * Only when each outer row has a name of its own, or two of them would run together.
 */
function innerRows(rows: readonly Row[]): { rows: readonly Row[]; field: string; from: readonly (readonly [number, number])[] } | undefined {
  const names = [...new Set(rows.slice(0, MAX_ROWS).flatMap((r) => Object.keys(r)))].filter((k) => !BLOCKED_KEYS.has(k));
  const holds = names.filter((k) => rows.some((r) => Array.isArray(own(r, k)) && (own(r, k) as unknown[]).some(isPlainObject)));
  const [field] = holds;
  if (holds.length !== 1 || !field) return undefined;
  const inner = rows.map((r) => own(r, field) ?? []);
  if (!inner.every((v): v is Row[] => Array.isArray(v) && v.every(isPlainObject)) || !inner.some((v) => v.length > 1)) return undefined;
  const outer = names.filter((k) => k !== field);
  if (!outer.length || outer.length > MAX_HEADING || !rows.every((r) => outer.every((k) => r[k] === undefined || (isScalar(r[k]) && String(r[k]).length <= MAX_WORDS)))) return undefined;
  const lead = outer.find((k) => rows.every((r) => typeof r[k] === "string" || (typeof r[k] === "number" && isNameField(k))) && new Set(rows.map((r) => r[k])).size === rows.length);
  if (!lead || inner.reduce((n, v) => n + Math.max(1, v.length), 0) > MAX_ROWS) return undefined;
  // A column that both have by the same name is still two columns.
  if (names.some((k) => k.startsWith(`${field}.`))) return undefined;
  const from = inner.flatMap((v, i) => (v.length ? v : [null]).map((_, j): readonly [number, number] => [i, j]));
  const order = [lead, ...outer.filter((k) => k !== lead)];
  return { field, from, rows: from.map(([i, j]) => Object.fromEntries([...order.map((k) => [k, rows[i]![k] ?? null]), [field, inner[i]![j] ?? null]])) };
}

/** An object whose names are all dates, as rows in date order. */
function fromDates(value: Row, tokens: readonly string[], report: Report): { rows: readonly Row[]; origin: Origin } | undefined {
  const keys = Object.keys(value);
  if (keys.length < 2 || !keys.every((k) => k.length === keys[0]!.length && isDate(k))) return undefined;
  const values = Object.values(value);
  const plain = values.every((v) => v !== null && isScalar(v));
  if (!plain && !values.every(isPlainObject)) return undefined;
  if (keys.length > MAX_ROWS) return void report(tokens, "too-large");
  if (!plain && (values as Row[]).some((v) => Object.hasOwn(v, "date"))) return void report(tokens, "collision");

  keys.sort();
  const rows = keys.map((date): Row => (plain ? { date, value: value[date] } : { date, ...Object.fromEntries(Object.entries(value[date] as Row).filter(([k]) => !BLOCKED_KEYS.has(k))) }));
  const flat = open(rows, tokens, report);
  if (flat === null) return undefined;
  return {
    rows: flat?.rows ?? rows,
    origin: (row, rest) => {
      const was = flat ? flat.before(row, rest) : rest;
      const key = [...tokens, keys[row]!];
      return was[0] === "date" ? at(key, "key") : at([...key, ...(plain ? was.slice(1) : was)]);
    },
  };
}

/** The same thing measured in several units is one thing, and not rows to compare. */
const MEASURED_IN = /^((kilo|centi|milli)?met(er|re)s?|km|cm|mm|m|miles?|mi|feet|foot|ft|inch(es)?|yards?|lunar|astronomical|metric|imperial|celsius|fahrenheit|kelvin|(kilo|milli)?grams?|kg|g|lbs?|pounds?|oz|ounces?|lit(er|re)s?|gallons?)([_-]?per[_-]?\w+)?$/i;

/** Records kept under their ids, as rows that start with the id. Only when they say the same things: `{ user: ..., address: ... }` are parts of one record. */
function fromIds(value: Row, tokens: readonly string[], report: Report): { rows: readonly Row[]; origin: Origin } | undefined {
  const keys = Object.keys(value).filter((k) => !BLOCKED_KEYS.has(k));
  const records = keys.map((k) => value[k]);
  if (keys.length < 3 || keys.length < Object.keys(value).length || !records.every(isPlainObject) || keys.every((k) => MEASURED_IN.test(k))) return undefined;
  const counts = new Map<string, number>();
  for (const r of records) for (const k of Object.keys(r)) counts.set(k, (counts.get(k) ?? 0) + 1);
  const shared = [...counts.values()].filter((n) => n === keys.length).length;
  if (!shared || shared * 2 < counts.size) return undefined;
  const id = [keys.some((k) => /\d/.test(k)) ? "id" : "name", "id", "key"].find((k) => !counts.has(k));
  if (!id) return void report(tokens, "collision");
  const rows = keys.map((k): Row => ({ [id]: k, ...Object.fromEntries(Object.entries(value[k] as Row).filter(([f]) => !BLOCKED_KEYS.has(f))) }));
  const flat = open(rows, tokens, report);
  if (flat === null) return undefined;
  return {
    rows: flat?.rows ?? rows,
    origin: (row, rest) => {
      const was = flat ? flat.before(row, rest) : rest;
      return was[0] === id ? at([...tokens, keys[row]!], "key") : at([...tokens, keys[row]!, ...was]);
    },
  };
}

/** A list for each column, as weather services send them. Only times beside numbers: two lists of words may have nothing to do with each other. */
function fromLists(value: Row, tokens: readonly string[], report: Report): { rows: readonly Row[]; origin: Origin } | undefined {
  const lists = Object.entries(value);
  const [, first] = lists[0] ?? [];
  if (lists.length < 2 || !Array.isArray(first) || first.length < 2 || !lists.every(([k, v]) => !BLOCKED_KEYS.has(k) && Array.isArray(v) && v.length === first.length)) return undefined;
  const times = lists.filter(([, v]) => (v as unknown[]).every((x) => typeof x === "string" && isDate(x.slice(0, 10))));
  const figures = lists.filter(([, v]) => (v as unknown[]).every((x) => x === null || typeof x === "number") && (v as unknown[]).some((x) => x !== null));
  if (times.length !== 1 || times.length + figures.length !== lists.length) return undefined;
  if (tooLarge(first.length, lists.length)) return void report(tokens, "too-large");
  return { rows: first.map((_, i) => Object.fromEntries(lists.map(([k, v]) => [k, (v as unknown[])[i]]))), origin: (row, rest) => at(rest.length ? [...tokens, rest[0]!, String(row), ...rest.slice(1)] : tokens) };
}

/** Column names and rows of cells, in one of the two layouts that say which is which, as rows of objects. */
function fromColumns(value: Row, tokens: readonly string[], report: Report): { data: Row; key: string; origin: Origin } | undefined {
  const header = HEADERS.find((k) => Array.isArray(own(value, k)));
  const filled = (k: string) => Array.isArray(own(value, k)) && (own(value, k) as unknown[]).length > 0;
  const key = filled("rows") ? "rows" : header === undefined ? undefined : CELLS.find((k) => filled(k) && (own(value, k) as unknown[]).every(Array.isArray));
  if (key === undefined) return undefined;
  const rows = own(value, key) as unknown[];
  const schema = own(value, "schema");
  const fields = isPlainObject(schema) ? own(schema, "fields") : undefined;
  const only = (v: unknown, key: string): v is Row => isPlainObject(v) && Object.keys(v).join() === key;

  let headers: unknown[];
  let cells: unknown[][];
  let indexed: readonly unknown[] | undefined;
  let below: (column: string) => string[];
  if (header !== undefined && rows.every(Array.isArray)) {
    headers = (value[header] as unknown[]).map((h) => (isPlainObject(h) ? own(h, "name") : h));
    cells = rows as unknown[][];
    below = (column) => [column];
    // What pandas calls the rows by, unless it only counts them.
    const index = own(value, "index");
    if (Array.isArray(index) && index.length === rows.length && index.every(isScalar) && index.some((v, i) => v !== i) && !headers.includes("index")) indexed = index;
  } else if (Array.isArray(fields) && rows.every((r) => only(r, "f") && Array.isArray(r["f"]) && r["f"].every((c) => only(c, "v")))) {
    headers = fields.map((f) => (isPlainObject(f) ? own(f, "name") : undefined));
    cells = (rows as { f: { v: unknown }[] }[]).map((r) => r.f.map((c) => c.v));
    below = (column) => ["f", column, "v"];
  } else return undefined;

  const list = header ?? "schema";
  const headerPath = header === undefined ? [...tokens, "schema", "fields"] : [...tokens, header];
  const names = headers.filter((h): h is string => typeof h === "string" && h !== "" && !BLOCKED_KEYS.has(h));
  if (!names.length || new Set(names).size !== headers.length) return void report(headerPath, "bad-headers");
  if (tooLarge(cells.length, names.length)) return void report([...tokens, key], "too-large");
  if (cells.some((row) => row.length !== names.length)) return void report([...tokens, key], "uneven-rows");

  const named = cells.map((row, r) => Object.fromEntries([...(indexed ? [["index", indexed[r]] as const] : []), ...names.map((name, i) => [name, row[i]] as const)]));
  // A cell may hold an object, as a field of a row may.
  const flat = open(named, [...tokens, key], report);
  const entries = Object.entries(value).flatMap(([k, v]): [string, unknown][] => {
    if (k === key) return [[k, flat ? flat.rows : named]];
    if (indexed && k === "index") return [];
    if (k !== list) return [[k, v]];
    if (header !== undefined) return [];
    const rest = Object.entries(v as Row).filter(([key]) => key !== "fields");
    return rest.length ? [[k, Object.fromEntries(rest)]] : [];
  });
  return {
    data: Object.fromEntries(entries),
    key,
    origin: (row, lifted) => {
      const path = [...tokens, key, String(row)];
      const rest = flat ? flat.before(row, lifted) : lifted;
      if (indexed && rest[0] === "index") return at([...tokens, "index", String(row)]);
      return at(rest.length ? [...path, ...below(String(names.indexOf(rest[0]!))), ...rest.slice(1)] : path);
    },
  };
}

/** Rows of cells that come without names, with the names the app gave for them. */
function fromCells(value: readonly unknown[], tokens: readonly string[], names: readonly string[] | undefined, report: Report): { rows: readonly Row[]; origin: Origin } | undefined {
  if (!value.length || !value.every(Array.isArray)) return undefined;
  if (!names) return void report(tokens, "no-names");
  if (!names.length || new Set(names).size < names.length || names.some((n) => !n || BLOCKED_KEYS.has(n))) return void report(tokens, "bad-headers");
  if (tooLarge(value.length, names.length)) return void report(tokens, "too-large");
  if (value.some((row: unknown[]) => row.length !== names.length)) return void report(tokens, "uneven-rows");
  return {
    rows: value.map((row: unknown[]) => Object.fromEntries(names.map((name, i) => [name, row[i]]))),
    origin: (row, rest) => at([...tokens, String(row), ...(rest.length ? [String(names.indexOf(rest[0]!)), ...rest.slice(1)] : [])]),
  };
}

/**
 * Makes rows of plain values out of a tool result, for both `describeData` and the renderer, which must be
 * given the same `data`. A part that needs no change is the same object, and so is the whole. `sourceOf`
 * takes a pointer into `data` and says where that was in `result`. `columns` names the cells of lists that
 * come without names, since what a second number means can only be known by whoever asked for it.
 */
export function tidy(result: unknown, columns: ColumnNames = {}): Tidied {
  const issues: TidyIssue[] = [];
  const lists = new Map<string, Origin>();
  const report: Report = (tokens, reason) => issues.push({ path: formatPointer(tokens), reason });
  let visits = 0;

  const walk = (value: unknown, tokens: readonly string[]): unknown => {
    if (tokens.length > MAX_DEPTH || ++visits > MAX_VISITS) return value;
    if (Array.isArray(value)) {
      const pointer = formatPointer(tokens);
      const cells = fromCells(value, tokens, Object.hasOwn(columns, pointer) ? columns[pointer] : undefined, report);
      if (cells) return lists.set(pointer, cells.origin), cells.rows;
      const inner = value.length && value.every(isPlainObject) ? innerRows(value) : undefined;
      const spread = inner && open(inner.rows, tokens, report);
      if (inner && spread) {
        lists.set(pointer, (row, rest) => {
          const [i, j] = inner.from[row]!;
          const [first, ...below] = spread.before(row, rest);
          return at([...tokens, String(i), ...(first === undefined ? [] : first === inner.field && below.length ? [first, String(j), ...below] : [first, ...below])]);
        });
        return spread.rows;
      }
      const flat = value.length && value.every(isPlainObject) ? open(value, tokens, report) : undefined;
      if (!flat) return value;
      lists.set(pointer, (row, rest) => at([...tokens, String(row), ...flat.before(row, rest)]));
      return flat.rows;
    }
    if (!isPlainObject(value)) return value;
    const dated = fromDates(value, tokens, report) ?? fromLists(value, tokens, report) ?? (tokens.length ? fromIds(value, tokens, report) : undefined);
    if (dated) {
      lists.set(formatPointer(tokens), dated.origin);
      return dated.rows;
    }
    const before = issues.length;
    // Names the app gave for the cells come before those beside them.
    const given = CELLS.some((k) => Object.hasOwn(columns, formatPointer([...tokens, k])));
    const table = given ? undefined : fromColumns(value, tokens, report);
    // Rows that were refused have had their reason.
    const told = table !== undefined || issues.length > before;
    if (table) lists.set(formatPointer([...tokens, table.key]), table.origin);
    const out = table?.data ?? value;
    const changed = new Map<string, unknown>();
    for (const [k, v] of Object.entries(out)) {
      if (BLOCKED_KEYS.has(k) || (told && k === (table?.key ?? "rows"))) continue;
      const next = walk(v, [...tokens, k]);
      if (next !== v) changed.set(k, next);
    }
    return changed.size ? Object.fromEntries(Object.entries(out).map(([k, v]) => [k, changed.has(k) ? changed.get(k) : v])) : out;
  };

  const data = walk(result, []);
  const sourceOf = (path: string): Source | undefined => {
    const parsed = parsePointer(path);
    const { state } = resolvePointer(data, path);
    if (!parsed.ok || (state !== "present" && state !== "null")) return undefined;
    const { tokens } = parsed;
    for (let n = 0; n < tokens.length; n++) {
      const origin = lists.get(formatPointer(tokens.slice(0, n)));
      if (origin) return origin(Number(tokens[n]), tokens.slice(n + 1));
    }
    return { path, from: "value" };
  };
  return { data, sourceOf, issues };
}
