/** Which record a row is, where it stands and how wide its columns are, whichever renderer draws it. */
import { cellText, isColumnSource, type ColumnTable } from "./index.js";

/** A record's id as text, or a row's place in the data when it has none of its own. */
export type RowKey = string | number;

export interface RowIds {
  readonly ids: readonly RowKey[];
  readonly at: ReadonlyMap<RowKey, number>;
}

/** Each row's id, and where each is. A row that repeats an id, or has none, is told by its place. */
export function identify(data: unknown, rowId: string, count: number): RowIds {
  const source = isColumnSource(data) ? data.getChild(rowId) : undefined;
  const at = new Map<RowKey, number>();
  const ids = Array.from({ length: count }, (_, i): RowKey => {
    const raw = isColumnSource(data) ? source?.get(i) : (data as readonly Record<string, unknown>[])[i]![rowId];
    const id = raw === null || raw === undefined || at.has(String(raw)) ? i : String(raw);
    at.set(id, i);
    return id;
  });
  return { ids, at };
}

export interface OpenRow {
  readonly id: RowKey;
  /** Its place in the order shown. */
  readonly at: number;
  /** The height of what it opened to show. */
  readonly h: number;
}

/** Where rows of one height stand, when some have more under them. `open` is in the order shown. */
export function rowPlaces(open: readonly OpenRow[], rowHeight: number): { readonly yOf: (row: number) => number; readonly rowAt: (y: number) => number } {
  return {
    yOf: (row) => open.reduce((y, o) => (o.at < row ? y + o.h : y), row * rowHeight),
    rowAt: (y) => {
      let extra = 0;
      for (const o of open) {
        const end = (o.at + 1) * rowHeight + extra;
        if (y < end) break;
        if (y < end + o.h) return o.at;
        extra += o.h;
      }
      return Math.floor((y - extra) / rowHeight);
    },
  };
}

const NARROWEST = 72;
const WIDEST = 220;
/** Rows read to see how much room a column needs. */
const SAMPLE = 200;

/** The room each column asks for, in pixels, by what it says. It never asks for less than it did, so new data does not push columns about. */
export function columnRoom(table: ColumnTable, was: ReadonlyMap<string, number> = new Map()): ReadonlyMap<string, number> {
  return new Map(
    table.columns.map((c) => {
      let long = 0;
      for (let i = 0; i < Math.min(SAMPLE, table.rowCount); i++) long = Math.max(long, cellText(c, i).length);
      // Words in a cell, and a heavier header with its mark for the sort.
      const room = Math.min(WIDEST, Math.round(Math.max(NARROWEST, long * 7 + 26, c.label.length * 7.4 + 38)));
      return [c.key, Math.max(was.get(c.key) ?? 0, room)];
    }),
  );
}

/** What was selected, as a question says it: a run of rows by its ends, others by name. */
export function spanText(table: ColumnTable, order: Uint32Array, picked: Uint32Array): string {
  const head = table.columns[0]!;
  const name = (i: number) => cellText(head, i);
  if (picked.length === 1) return name(picked[0]!);
  const count = `${picked.length.toLocaleString("en-US")} rows`;
  const from = order.indexOf(picked[0]!);
  const run = from >= 0 && picked.every((row, i) => order[from + i] === row);
  return run ? `${count}, from ${name(picked[0]!)} to ${name(picked[picked.length - 1]!)}` : `${count}, ${Array.from(picked.subarray(0, 3), name).join(", ")}${picked.length > 3 ? " and others" : ""}`;
}
