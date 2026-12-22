import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { askAbout, cellText, columnize, filterIndex, sortIndex, summarize, type FieldSpec } from "../src/grid/index.js";

const fields: FieldSpec[] = [
  { key: "region", label: "Region", semantic: "category" },
  { key: "revenue", label: "Revenue", semantic: "money", unit: "USD" },
  { key: "orders", label: "Orders", semantic: "count" },
];
const rows = [
  { region: "North", revenue: 412000, orders: 120 },
  { region: "South", revenue: null, orders: 80 },
  { region: "East", revenue: "398000.50", orders: 95 },
  { region: "West", revenue: 455000, orders: null },
];
const table = () => {
  const r = columnize("regions", fields, rows);
  if (!r.ok) throw new Error(r.reason);
  return r.table;
};

describe("columnar tables", () => {
  it("reads each column by what it declares, into typed arrays", () => {
    const t = table();
    const revenue = t.columns[1]!;
    expect(revenue.kind).toBe("measure");
    expect(revenue.kind === "measure" && Array.from(revenue.missing)).toEqual([0, 1, 0, 0]);
    expect(cellText(revenue, 2)).toBe("$398,000.50");
    expect(cellText(revenue, 1)).toBe("");
    // A figure that is not a number refuses the table rather than showing as zero.
    expect(columnize("t", fields, [{ region: "N", revenue: "12,000", orders: 1 }])).toEqual({ ok: false, reason: "Row 0 has a Revenue that is not a number" });
    expect(columnize("t", [...fields, fields[0]!], rows).ok).toBe(false);
  });

  it("sorts by index, keeps ties in place and puts empty cells last both ways", () => {
    const t = table();
    expect(Array.from(sortIndex(t, [{ key: "revenue", direction: "descending" }]))).toEqual([3, 0, 2, 1]);
    expect(Array.from(sortIndex(t, [{ key: "revenue", direction: "ascending" }]))).toEqual([2, 0, 3, 1]);
    expect(Array.from(sortIndex(t, [{ key: "region", direction: "ascending" }]))).toEqual([2, 0, 1, 3]);
  });

  it("sorts stably for any data", () => {
    fc.assert(
      fc.property(fc.array(fc.record({ g: fc.constantFrom("a", "b", "c"), v: fc.option(fc.integer({ min: -50, max: 50 }), { nil: null }) }), { maxLength: 200 }), (data) => {
        const r = columnize("p", [{ key: "g", label: "G", semantic: "category" }, { key: "v", label: "V", semantic: "count" }], data);
        if (!r.ok) throw new Error(r.reason);
        const order = Array.from(sortIndex(r.table, [{ key: "g", direction: "ascending" }]));
        expect([...order].sort((a, b) => a - b)).toEqual(data.map((_, i) => i));
        for (let k = 1; k < order.length; k++) {
          const a = data[order[k - 1]!]!;
          const b = data[order[k]!]!;
          expect(a.g <= b.g).toBe(true);
          if (a.g === b.g) expect(order[k - 1]!).toBeLessThan(order[k]!);
        }
      }),
    );
  });

  it("sorts by several keys: each within the ones before it, empty cells last in every key, ties in place", () => {
    const cell = fc.option(fc.integer({ min: 0, max: 3 }), { nil: null });
    const way = fc.constantFrom("ascending" as const, "descending" as const);
    fc.assert(
      fc.property(fc.array(fc.record({ a: cell, b: cell, g: fc.option(fc.constantFrom("x", "y"), { nil: null }) }), { maxLength: 60 }), way, way, way, (data, wa, wb, wg) => {
        const r = columnize("p", [{ key: "a", label: "A", semantic: "count" }, { key: "b", label: "B", semantic: "count" }, { key: "g", label: "G", semantic: "category" }], data);
        if (!r.ok) throw new Error(r.reason);
        const keys = [{ key: "g", direction: wg }, { key: "a", direction: wa }, { key: "b", direction: wb }] as const;
        // Sorting by the last key first, one stable sort at a time, gives the same order.
        const one = [...keys].reverse().reduce((index, k) => sortIndex(r.table, [k], index), sortIndex(r.table, []));
        expect(Array.from(sortIndex(r.table, keys))).toEqual(Array.from(one));
      }),
    );
  });

  it("filters without copying rows, and a missing column passes nothing", () => {
    const t = table();
    expect(Array.from(filterIndex(t, [{ key: "revenue", op: "range", min: 400000 }]))).toEqual([0, 3]);
    expect(Array.from(filterIndex(t, [{ key: "region", op: "contains", text: "th" }]))).toEqual([0, 1]);
    expect(Array.from(filterIndex(t, [{ key: "orders", op: "present" }, { key: "region", op: "in", values: ["West", "North"] }]))).toEqual([0]);
    expect(Array.from(filterIndex(t, [{ key: "nope", op: "present" }]))).toEqual([]);
  });

  it("totals what can be added and never sums a percentage", () => {
    const t = table();
    expect(summarize(t, "revenue", [0, 1, 2, 3])).toEqual({ rows: 4, empty: 1, sum: 1265000.5, min: 398000.5, max: 455000, mean: 1265000.5 / 3 });
    const pct = columnize("p", [{ key: "x", label: "Margin", semantic: "percent" }], [{ x: 10 }, { x: 20 }]);
    expect(pct.ok && summarize(pct.table, "x", [0, 1])).toEqual({ rows: 2, empty: 0, min: 10, max: 20, mean: 15 });
  });
});

describe("Brush-to-Ask", () => {
  const selection = { sourceId: "rev", title: "Revenue against plan", span: "Mar 2026 to May 2026", rows: 3, fields: [{ id: "actual", label: "Revenue" }, { id: "plan", label: "Plan" }], figures: [{ label: "Revenue, total", text: "$1,415,000" }] };

  it("sends the shape of a selection and no figures unless the host says so", () => {
    const ask = askAbout(selection);
    expect(ask.draft).toBe("What explains Revenue and Plan over Mar 2026 to May 2026?");
    expect(ask.context).not.toContain("1,415,000");
    expect(ask.includesFigures).toBe(false);
    const withFigures = askAbout(selection, { includeFigures: true, question: "Why did May beat plan?" });
    expect(withFigures.context).toContain("Revenue, total: $1,415,000");
    expect(withFigures.draft).toBe("Why did May beat plan?");
  });
});
