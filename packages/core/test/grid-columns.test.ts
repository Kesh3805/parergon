/** Column tables in, filters in words, and filters carried with a question. */
import { describe, expect, it } from "vitest";
import { askAbout, columnize, filterIndex, filterText, type FieldSpec } from "../src/grid/index.js";

const fields: FieldSpec[] = [
  { key: "store", label: "Store", semantic: "category" },
  { key: "revenue", label: "Revenue", semantic: "money", unit: "USD" },
  { key: "day", label: "Day", semantic: "time" },
];
/** Shaped like an Apache Arrow table, built here without Arrow. */
const arrowLike = (cols: Record<string, unknown[]>) => ({
  numRows: Object.values(cols)[0]!.length,
  getChild: (name: string) => (cols[name] ? { get: (i: number) => cols[name]![i] } : null),
});

describe("column tables", () => {
  it("read the same as rows", () => {
    const rows = [{ store: "A", revenue: 10, day: "2026-01-02" }, { store: "B", revenue: null, day: "2026-01-03" }];
    const a = columnize("t", fields, rows);
    const b = columnize("t", fields, arrowLike({ store: ["A", "B"], revenue: [10, null], day: [new Date("2026-01-02T00:00:00Z"), new Date("2026-01-03T00:00:00Z")] }));
    expect(b).toEqual(a);
  });
  it("take 64-bit integers only while exact, and refuse a missing column or a date where a number belongs", () => {
    const ok = columnize("t", fields.slice(0, 2), arrowLike({ store: ["A"], revenue: [12n] }));
    expect(ok.ok && ok.table.columns[1]!.kind === "measure" && ok.table.columns[1]!.values[0]).toBe(12);
    expect(columnize("t", fields.slice(0, 2), arrowLike({ store: ["A"], revenue: [2n ** 60n] }))).toEqual({ ok: false, reason: "Row 0 has a Revenue too large to hold exactly" });
    expect(columnize("t", fields.slice(0, 2), arrowLike({ store: ["A"] })).ok).toBe(false);
    expect(columnize("t", fields.slice(0, 2), arrowLike({ store: ["A"], revenue: [new Date()] })).ok).toBe(false);
  });
});

describe("filters", () => {
  const r = columnize("t", fields.slice(0, 2), [{ store: "North 1", revenue: 120 }, { store: "South 2", revenue: 80 }, { store: "North 3", revenue: 60 }]);
  if (!r.ok) throw new Error(r.reason);
  it("say what they keep in words", () => {
    expect(filterText(r.table, { key: "store", op: "contains", text: "North" })).toBe('Store contains "North"');
    expect(filterText(r.table, { key: "revenue", op: "range", min: 70 })).toBe("Revenue is at least $70");
    expect(Array.from(filterIndex(r.table, [{ key: "store", op: "contains", text: "north" }, { key: "revenue", op: "range", min: 70 }]))).toEqual([0]);
  });
  it("travel with a question, so the model knows the reader saw only part of the table", () => {
    const ask = askAbout({ sourceId: "t", title: "Stores", span: "1 row", rows: 1, fields: [{ id: "revenue", label: "Revenue" }], filters: ['Store contains "North"'] });
    expect(ask.context).toContain('Only rows where Store contains "North" were shown');
  });
});
