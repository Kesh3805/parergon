/** Datum identity and which charts may morph (ADR-042). */
import { describe, expect, it } from "vitest";
import { carryRows, morphPlan, normalizeChart, type ChartSpec } from "../src/viz/index.js";

const spec = (mark: ChartSpec["mark"], more: Partial<ChartSpec> = {}): ChartSpec => ({
  id: "c",
  title: "Revenue",
  mark,
  x: { key: "month", label: "Month", semantic: "category" },
  series: [{ id: "rev", key: "rev", label: "Revenue", semantic: "money", unit: "USD" }],
  datum: { key: "id" },
  ...more,
});
const rows = [
  { id: "jan", month: "Jan", rev: 10 },
  { id: "feb", month: "Feb", rev: 12 },
  { id: "mar", month: "Mar", rev: null },
];
const chart = (s: ChartSpec, data: unknown = rows) => {
  const r = normalizeChart(s, data);
  if (!r.ok) throw new Error(r.reason);
  return r.chart;
};

describe("datum ids", () => {
  it("are read from the named field, by row", () => {
    expect(chart(spec("bar")).datums).toEqual(["jan", "feb", "mar"]);
    expect(chart(spec("bar", { datum: undefined } as never)).datums).toBeUndefined();
  });

  it("never refuse the chart: it draws, without ids, and says why", () => {
    const dup = chart(spec("bar"), [rows[0], { ...rows[1], id: "jan" }]);
    expect(dup.datums).toBeUndefined();
    expect(dup.identity).toBe('Datum id "jan" is used by more than one row');
    expect(chart(spec("bar"), [rows[0], { ...rows[1], id: undefined }]).identity).toBe("Row 1 has no plain datum id");
    expect(chart(spec("bar"), [{ ...rows[0], id: 1 }, { ...rows[1], id: "1" }]).identity).toBe("The datum ids mix numbers and text");
  });
});

describe("morphPlan", () => {
  it("pairs each observation of a bar chart with the same one in a line chart", () => {
    const plan = morphPlan(chart(spec("bar")), chart(spec("line"), [...rows.slice(0, 2), { id: "apr", month: "Apr", rev: 9 }]));
    expect(plan).toEqual({
      ok: true,
      keep: [{ series: "rev", datum: "jan", from: 0, to: 0 }, { series: "rev", datum: "feb", from: 1, to: 1 }],
      enter: [{ series: "rev", datum: "apr", to: 2 }],
      leave: [],
    });
  });

  it("crossfades, with a code, whatever would not keep each observation's meaning", () => {
    const code = (a: ReturnType<typeof chart>, b: ReturnType<typeof chart>) => {
      const p = morphPlan(a, b);
      return p.ok ? "ok" : p.code;
    };
    const bar = chart(spec("bar"));
    expect(code(chart(spec("bar", { datum: undefined } as never)), chart(spec("line")))).toBe("missing-datum-identity");
    expect(code(chart(spec("bar"), [rows[0], { ...rows[1], id: "jan" }]), chart(spec("line")))).toBe("duplicate-datum-identity");
    expect(code(bar, chart(spec("area")))).toBe("unsupported-mark-topology");
    const two = { series: [...spec("bar").series, { id: "cost", key: "rev", label: "Cost", semantic: "money" as const, unit: "USD" }] };
    expect(code(chart(spec("bar", two)), chart(spec("line", two)))).toBe("unsupported-mark-topology");
    expect(code(bar, chart(spec("line", { x: { key: "month", label: "Period", semantic: "category" } })))).toBe("incompatible-x-dimension");
    // Same id, another month: the observation now means something else.
    expect(code(bar, chart(spec("line"), [{ ...rows[0], month: "Feb" }, { ...rows[1], month: "Jan" }]))).toBe("incompatible-x-dimension");
    expect(code(bar, chart(spec("line", { series: [{ ...spec("bar").series[0]!, id: "income" }] })))).toBe("incompatible-grouping");
  });
});

describe("carryRows", () => {
  const chart = (ids: string[] | undefined, months = ["Jan", "Feb", "Mar"]) => {
    const r = normalizeChart({ id: "c", title: "C", mark: "bar", x: { key: "m", label: "Month", semantic: "category" }, series: [{ id: "v", key: "v", label: "V", semantic: "count" }], ...(ids ? { datum: { key: "id" } } : {}) }, months.map((m, i) => ({ m, v: i, ...(ids ? { id: ids[i] } : {}) })));
    if (!r.ok) throw new Error(r.reason);
    return r.chart;
  };
  it("follows a row by its id, and gives back nothing for a row that is gone", () => {
    expect(carryRows(chart(["a", "b", "c"]), chart(["b", "c"], ["Feb", "Mar"]), [1, 0])).toEqual([0, undefined]);
  });
  it("without ids keeps rows only while the x values are unchanged", () => {
    expect(carryRows(chart(undefined), chart(undefined), [2])).toEqual([2]);
    expect(carryRows(chart(undefined), chart(undefined, ["Feb", "Mar", "Apr"]), [2])).toEqual([undefined]);
  });
});
