/**
 * The analytical workspace, in data (ADR-041): tables held as columns, sorted and filtered by row
 * index without copying rows, and a selection turned into a question a model can be asked.
 *
 * Columns are read by what they declare, as charts are (core/viz): a measure is a Float64Array with a
 * null mask, anything else a list of strings. A sort or a filter returns indices into the table and
 * never touches the values, so a million-row table is sorted once and shown a window at a time.
 *
 * Brush-to-Ask: a selection becomes `AskContext`. What it carries is the host's choice. By default
 * only the shape of the selection (labels, counts, series names) goes to the model; figures go only
 * with `includeFigures`, and then they are figures the host computed, never ones the model made.
 *
 * Pure and framework-free. No DOM, no clocks.
 */
import { formatValue, measure, MEASURES, type FieldSpec } from "../viz/index.js";

export * from "./header.js";
export * from "./rows.js";
export type { FieldSpec, Semantic } from "../viz/index.js";

export type Column =
  | { readonly key: string; readonly label: string; readonly semantic: FieldSpec["semantic"]; readonly unit?: string; readonly first?: SortKey["direction"]; readonly kind: "measure"; readonly values: Float64Array; readonly missing: Uint8Array; /** What stands where there is no figure, by row, when the host has words for it. */ readonly said?: readonly (string | undefined)[] }
  | { readonly key: string; readonly label: string; readonly semantic: FieldSpec["semantic"]; readonly unit?: string; readonly first?: SortKey["direction"]; readonly kind: "text"; readonly values: readonly (string | null)[] };

export interface ColumnTable {
  readonly id: string;
  readonly rowCount: number;
  readonly columns: readonly Column[];
}

/** A column of a grid. `first` is the way it sorts at the first press: figures go from the largest and words from A without it. */
export interface GridField extends FieldSpec {
  readonly first?: SortKey["direction"];
}

/**
 * Words for a cell with no figure in it, by what the data holds there: `{ null: "Not reported", withheld: "Withheld" }`.
 * A string listed here is not a figure and not a fault: it is left out of every total, sorted last, and shown in these words.
 */
export type MissingWords = Readonly<Record<string, string>>;

export type TableResult = { readonly ok: true; readonly table: ColumnTable } | { readonly ok: false; readonly reason: string };

const ID = /^[A-Za-z0-9_.:-]{1,64}$/;
const MAX_ROWS = 1_000_000;
const MAX_COLUMNS = 64;

/**
 * Data already held as columns: anything shaped like an Apache Arrow table (`numRows`, and
 * `getChild(name)` giving a vector with `get(i)`). Read by its shape, so Parergon has no Arrow
 * dependency; a host that has an Arrow table passes it as it is.
 */
export interface ColumnSource {
  readonly numRows: number;
  getChild(name: string): { get(index: number): unknown } | null | undefined;
}

export const isColumnSource = (data: unknown): data is ColumnSource =>
  typeof data === "object" && data !== null && !Array.isArray(data) && typeof (data as ColumnSource).numRows === "number" && typeof (data as ColumnSource).getChild === "function";

/** A whole number from a 64-bit column, only while it is exact; past 2^53 it would silently change. */
function fromBigInt(v: bigint): number | undefined {
  return v <= BigInt(Number.MAX_SAFE_INTEGER) && v >= BigInt(Number.MIN_SAFE_INTEGER) ? Number(v) : undefined;
}

/**
 * Reads rows, or columns (`ColumnSource`), into columns, each by its declared type. A value of the
 * wrong kind refuses the table; so does a 64-bit integer too large to hold exactly.
 */
export function columnize(id: string, fields: readonly GridField[], data: unknown, words: MissingWords = {}): TableResult {
  const no = (reason: string): TableResult => ({ ok: false, reason });
  if (!ID.test(id)) return no("The table id is not a plain id");
  const source = isColumnSource(data) ? data : undefined;
  if (!source && !Array.isArray(data)) return no("The data is not a list of rows or a column table");
  const n = source ? source.numRows : (data as unknown[]).length;
  if (!Number.isSafeInteger(n) || n < 0) return no("The column table has no row count");
  if (n > MAX_ROWS) return no(`More than ${MAX_ROWS.toLocaleString("en-US")} rows`);
  if (fields.length === 0 || fields.length > MAX_COLUMNS) return no(`A table needs 1 to ${MAX_COLUMNS} columns`);
  const keys = new Set<string>();
  for (const f of fields) {
    if (keys.has(f.key)) return no(`Column "${f.key}" appears twice`);
    keys.add(f.key);
  }
  if (!source) {
    for (let i = 0; i < n; i++) {
      const row = (data as unknown[])[i];
      if (typeof row !== "object" || row === null || Array.isArray(row)) return no(`Row ${i} is not a record`);
    }
  }
  const reader = (key: string): ((i: number) => unknown) | undefined => {
    if (!source) return (i) => ((data as unknown[])[i] as Record<string, unknown>)[key];
    const vector = source.getChild(key);
    return vector && typeof vector.get === "function" ? (i) => vector.get(i) : undefined;
  };
  const columns: Column[] = [];
  for (const f of fields) {
    const read = reader(f.key);
    if (!read) return no(`The column table has no column "${f.key}"`);
    const base = { key: f.key, label: f.label, semantic: f.semantic, ...(f.unit ? { unit: f.unit } : {}), ...(f.first ? { first: f.first } : {}) };
    const wordFor = (raw: unknown): string | undefined => {
      const name = raw === null || raw === undefined ? "null" : typeof raw === "string" ? raw : undefined;
      return name !== undefined && Object.hasOwn(words, name) ? words[name] : undefined;
    };
    if (MEASURES.has(f.semantic) || f.semantic === "year" || f.semantic === "time") {
      const values = new Float64Array(n);
      const missing = new Uint8Array(n);
      const said: (string | undefined)[] = [];
      for (let i = 0; i < n; i++) {
        let raw = read(i);
        const word = wordFor(raw);
        if (word !== undefined) {
          missing[i] = 1;
          said[i] = word;
          continue;
        }
        if (typeof raw === "bigint") {
          const exact = fromBigInt(raw);
          if (exact === undefined) return no(`Row ${i} has a ${f.label} too large to hold exactly`);
          raw = exact;
        }
        if (raw instanceof Date) {
          if (f.semantic !== "time") return no(`Row ${i} has a ${f.label} that is a date, not a number`);
          raw = raw.getTime();
        }
        let v: number | null | undefined;
        if (f.semantic === "time" && typeof raw === "string") {
          const t = /^\d{4}-\d{2}(-\d{2})?/.test(raw) ? Date.parse(raw.length === 7 ? `${raw}-01T00:00:00Z` : raw.length === 10 ? `${raw}T00:00:00Z` : raw) : NaN;
          v = Number.isFinite(t) ? t : undefined;
        } else v = measure(raw, MEASURES.has(f.semantic) ? f.semantic : "count");
        if (v === undefined) return no(`Row ${i} has a ${f.label} that is not a ${f.semantic === "time" ? "time" : "number"}`);
        if (v === null) missing[i] = 1;
        else values[i] = v;
      }
      columns.push({ ...base, kind: "measure", values, missing, ...(said.length ? { said } : {}) });
    } else {
      const values: (string | null)[] = new Array(n);
      for (let i = 0; i < n; i++) {
        const raw = read(i);
        if (raw === null || raw === undefined) values[i] = wordFor(raw) ?? null;
        else if (typeof raw === "string" || typeof raw === "number" || typeof raw === "boolean" || typeof raw === "bigint") values[i] = String(raw);
        else return no(`Row ${i} has a ${f.label} that is not text`);
      }
      columns.push({ ...base, kind: "text", values });
    }
  }
  return { ok: true, table: { id, rowCount: n, columns } };
}

export function column(table: ColumnTable, key: string): Column | undefined {
  return table.columns.find((c) => c.key === key);
}

/** The words for one cell, formatted the way charts format it. */
export function cellText(c: Column, row: number, locale = "en-US"): string {
  if (c.kind === "text") return c.values[row] ?? "";
  if (c.missing[row]) return c.said?.[row] ?? "";
  const v = c.values[row]!;
  if (c.semantic === "time") return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(v);
  return formatValue(v, c.semantic, c.unit, { locale });
}

/* Order and filter ---------------------------------------------------------------------------- */

export interface SortKey {
  readonly key: string;
  readonly direction: "ascending" | "descending";
}

const collator = new Intl.Collator("en", { numeric: true, sensitivity: "base" });

/** Row indices in order. Stable; empty cells go last whichever way it runs. */
export function sortIndex(table: ColumnTable, keys: readonly SortKey[], index?: Uint32Array): Uint32Array {
  const out = index ? Uint32Array.from(index) : Uint32Array.from({ length: table.rowCount }, (_, i) => i);
  const order = keys.map((k) => ({ c: column(table, k.key), sign: k.direction === "ascending" ? 1 : -1 })).filter((k): k is { c: Column; sign: 1 | -1 } => k.c !== undefined);
  if (order.length === 0) return out;
  const position = new Uint32Array(table.rowCount);
  out.forEach((row, i) => (position[row] = i));
  const sorted = Array.from(out).sort((a, b) => {
    for (const { c, sign } of order) {
      if (c.kind === "measure") {
        const ma = c.missing[a]!;
        const mb = c.missing[b]!;
        if (ma || mb) {
          if (ma && mb) continue;
          return ma ? 1 : -1;
        }
        const d = c.values[a]! - c.values[b]!;
        if (d !== 0) return d * sign;
      } else {
        const va = c.values[a] ?? null;
        const vb = c.values[b] ?? null;
        if (va === null || vb === null || va === "" || vb === "") {
          const ea = va === null || va === "";
          const eb = vb === null || vb === "";
          if (ea && eb) continue;
          return ea ? 1 : -1;
        }
        const d = collator.compare(va, vb);
        if (d !== 0) return d * sign;
      }
    }
    return position[a]! - position[b]!;
  });
  return Uint32Array.from(sorted);
}

export type Filter =
  | { readonly key: string; readonly op: "range"; readonly min?: number; readonly max?: number }
  | { readonly key: string; readonly op: "in"; readonly values: readonly string[] }
  | { readonly key: string; readonly op: "contains"; readonly text: string }
  | { readonly key: string; readonly op: "present" };

/** A filter in words, as a reader would say it, with figures formatted as the column shows them. */
export function filterText(table: ColumnTable, f: Filter): string {
  const c = column(table, f.key);
  const name = c?.label ?? f.key;
  const fmt = (v: number) => (c && c.kind === "measure" ? formatValue(v, c.semantic, c.unit) : String(v));
  switch (f.op) {
    case "range":
      return f.min !== undefined && f.max !== undefined ? `${name} is from ${fmt(f.min)} to ${fmt(f.max)}` : f.min !== undefined ? `${name} is at least ${fmt(f.min)}` : f.max !== undefined ? `${name} is at most ${fmt(f.max)}` : `${name} is any value`;
    case "in":
      return `${name} is ${f.values.join(" or ")}`;
    case "contains":
      return `${name} contains "${f.text}"`;
    case "present":
      return `${name} has a value`;
  }
}

/** Rows that pass every filter, in table order. A filter on a column that is not there passes nothing. */
export function filterIndex(table: ColumnTable, filters: readonly Filter[]): Uint32Array {
  const tests = filters.map((f) => {
    const c = column(table, f.key);
    if (!c) return () => false;
    switch (f.op) {
      case "range":
        return c.kind === "measure" ? (i: number) => !c.missing[i] && (f.min === undefined || c.values[i]! >= f.min) && (f.max === undefined || c.values[i]! <= f.max) : () => false;
      case "in": {
        const set = new Set(f.values);
        return (i: number) => set.has(cellText(c, i));
      }
      case "contains": {
        const needle = f.text.toLocaleLowerCase("en");
        return (i: number) => cellText(c, i).toLocaleLowerCase("en").includes(needle);
      }
      case "present":
        return c.kind === "measure" ? (i: number) => !c.missing[i] : (i: number) => c.values[i] !== null && c.values[i] !== "";
    }
  });
  const out: number[] = [];
  for (let i = 0; i < table.rowCount; i++) if (tests.every((t) => t(i))) out.push(i);
  return Uint32Array.from(out);
}

/** Rows where any column says the text, as the reader sees it. Every row when there is no text. */
export function searchIndex(table: ColumnTable, text: string, index?: Uint32Array): Uint32Array {
  const needle = text.trim().toLocaleLowerCase("en");
  const all = index ?? Uint32Array.from({ length: table.rowCount }, (_, i) => i);
  return needle ? all.filter((i) => table.columns.some((c) => cellText(c, i).toLocaleLowerCase("en").includes(needle))) : all;
}

export interface Summary {
  readonly rows: number;
  readonly empty: number;
  readonly sum?: number;
  readonly min?: number;
  readonly max?: number;
  readonly mean?: number;
}

/** Totals over some rows of one column. A text column gets counts only. */
export function summarize(table: ColumnTable, key: string, rows: ArrayLike<number>): Summary {
  const c = column(table, key);
  if (!c) return { rows: 0, empty: 0 };
  let empty = 0;
  if (c.kind === "text") {
    for (let k = 0; k < rows.length; k++) if (!c.values[rows[k]!]) empty++;
    return { rows: rows.length, empty };
  }
  let sum = 0;
  let min = Infinity;
  let max = -Infinity;
  for (let k = 0; k < rows.length; k++) {
    const i = rows[k]!;
    if (c.missing[i]) {
      empty++;
      continue;
    }
    const v = c.values[i]!;
    sum += v;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const n = rows.length - empty;
  // A sum of times or ranks means nothing.
  const additive = c.semantic !== "time" && c.semantic !== "year" && c.semantic !== "rank" && c.semantic !== "percent" && c.semantic !== "ratio" && c.semantic !== "temperature";
  return n === 0 ? { rows: rows.length, empty } : { rows: rows.length, empty, ...(additive ? { sum } : {}), min, max, mean: sum / n };
}

/** Rows by what one column says, in the order each is first met: `groupRows(table, "carrier", rows)`, then `workOut` for each. */
export function groupRows(table: ColumnTable, key: string, rows: ArrayLike<number>): ReadonlyMap<string, readonly number[]> {
  const c = column(table, key);
  const groups = new Map<string, number[]>();
  for (let k = 0; c && k < rows.length; k++) {
    const name = cellText(c, rows[k]!);
    const group = groups.get(name);
    if (group) group.push(rows[k]!);
    else groups.set(name, [rows[k]!]);
  }
  return groups;
}

/** A total with how it was worked out: what was counted, out of how many, and what was left out and why. */
export interface Worked {
  /** Not there when no row has a figure, which is not the same as zero. */
  readonly value?: number;
  /** The value as the column writes it, or a dash. */
  readonly text: string;
  readonly used: number;
  readonly of: number;
  readonly left: readonly { readonly words: string; readonly rows: number }[];
  /** "Sum of 4 of 6 rows, 1 not reported, 1 withheld". */
  readonly how: string;
}

/** The sum or the average of a column over some rows. A sum of what does not add up, such as rates, has no value. */
export function workOut(table: ColumnTable, key: string, rows: ArrayLike<number>, op: "sum" | "average"): Worked {
  const c = column(table, key);
  const s = summarize(table, key, rows);
  const value = c?.kind === "measure" ? (op === "sum" ? s.sum : s.mean) : undefined;
  const counts = new Map<string, number>();
  if (c)
    for (let k = 0; k < rows.length; k++) {
      const i = rows[k]!;
      if (c.kind === "measure" ? !c.missing[i] : c.values[i]) continue;
      const words = cellText(c, i) || "no value";
      counts.set(words, (counts.get(words) ?? 0) + 1);
    }
  const left = [...counts].map(([words, n]) => ({ words, rows: n }));
  const used = s.rows - s.empty;
  const quiet = (w: string) => (/^\p{Lu}\p{Ll}/u.test(w) ? w[0]!.toLocaleLowerCase("en") + w.slice(1) : w).replace(/(\u2026|\.\.\.)$/, "");
  const how = [`${op === "sum" ? "Sum" : "Average"} of ${used.toLocaleString("en-US")} of ${rows.length.toLocaleString("en-US")} ${rows.length === 1 ? "row" : "rows"}`, ...left.map((l) => `${l.rows.toLocaleString("en-US")} ${quiet(l.words)}`)].join(", ");
  return { ...(value === undefined ? {} : { value }), text: value === undefined || !c ? "\u2014" : formatValue(value, c.semantic, c.unit), used, of: rows.length, left, how };
}

/* Brush-to-Ask --------------------------------------------------------------------------------- */

export interface AskSelection {
  /** The chart or table the reader selected in. */
  readonly sourceId: string;
  readonly title: string;
  /** How the selection reads: "Mar 2026 to May 2026", or "3 rows". */
  readonly span: string;
  readonly rows: number;
  /** Series or columns the selection is about. */
  readonly fields: readonly { readonly id: string; readonly label: string }[];
  /** Host-computed figures, used only with `includeFigures`. */
  readonly figures?: readonly { readonly label: string; readonly text: string }[];
  /** The filters the reader's view had, in words ("Region contains North"): rows outside them were not seen. */
  readonly filters?: readonly string[];
}

export interface AskContext {
  readonly sourceId: string;
  /** A question the reader can edit before it is sent. */
  readonly draft: string;
  /** What the model is told about the selection. */
  readonly context: string;
  readonly includesFigures: boolean;
}

/** Turns a selection into a question. Figures leave only when the host says so. */
export function askAbout(selection: AskSelection, options: { readonly includeFigures?: boolean; readonly question?: string } = {}): AskContext {
  const names = selection.fields.map((f) => f.label);
  const list = names.length <= 1 ? (names[0] ?? "the data") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  const draft = options.question ?? `What explains ${list} over ${selection.span}?`;
  const lines = [`The reader selected ${selection.span} in "${selection.title}" (${selection.rows.toLocaleString("en-US")} ${selection.rows === 1 ? "row" : "rows"}), about ${list}.`];
  if (selection.filters?.length) lines.push(`Only rows where ${selection.filters.join(" and ")} were shown; the selection is within those.`);
  const withFigures = options.includeFigures === true && (selection.figures?.length ?? 0) > 0;
  if (withFigures) lines.push(...selection.figures!.map((f) => `${f.label}: ${f.text}`));
  else lines.push("No figures are included; read them from the data you were given.");
  return { sourceId: selection.sourceId, draft, context: lines.join("\n"), includesFigures: withFigures };
}
