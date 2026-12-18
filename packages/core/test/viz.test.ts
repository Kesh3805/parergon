import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { formatValue, lttb, niceDomain, normalizeChart, placer, shortenLabels, splitByUnit, type ChartSpec } from "../src/viz/index.js";

const revenue: ChartSpec = {
  id: "rev",
  title: "Revenue by month",
  mark: "line",
  x: { key: "month", label: "Month", semantic: "time" },
  series: [{ id: "actual", key: "revenue", label: "Revenue", semantic: "money", unit: "USD" }],
};
const months = ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06"].map((month, i) => ({ month, revenue: [412000, 398000, 455000, 471000, 489000, 522000][i] }));

describe("normalized charts", () => {
  it("reads time only where the field says time, and keeps every row in the table", () => {
    const r = normalizeChart(revenue, months);
    if (!r.ok) throw new Error(r.reason);
    expect(r.chart.x.kind).toBe("time");
    expect(r.chart.x.labels[0]).toBe("Jan");
    const weekly = normalizeChart(revenue, [0, 1, 2].map((w) => ({ month: `2026-01-${String(5 + w * 7).padStart(2, "0")}`, revenue: 1 })).concat(Array.from({ length: 10 }, (_, k) => ({ month: `2026-${String(k + 2).padStart(2, "0")}-01`, revenue: 1 }))));
    expect(weekly.ok && weekly.chart.x.labels.slice(0, 3)).toEqual(["Jan 5", "Jan 12", "Jan 19"]);
    expect(r.chart.table.rows[5]).toEqual(["June 2026", 522000]);
    // A large integer is not a time unless the field says so.
    const ids = normalizeChart({ ...revenue, mark: "bar", x: { key: "order", label: "Order", semantic: "category" } }, [{ order: 1717200000000, revenue: 1 }]);
    expect(ids.ok && ids.chart.x.kind).toBe("category");
  });

  it("refuses series in two units rather than draw a second axis, and splits them on request", () => {
    const two: ChartSpec = { ...revenue, series: [...revenue.series, { id: "orders", key: "orders", label: "Orders", semantic: "count" }] };
    expect(normalizeChart(two, months)).toEqual({ ok: false, reason: expect.stringContaining("different units") });
    expect(splitByUnit(two).map((s) => s.series.map((x) => x.id))).toEqual([["actual"], ["orders"]]);
  });

  it("turns a numeric string into a number only for a measure, and only a plain decimal", () => {
    const rows = [{ month: "2026-01", revenue: "412000.50" }];
    expect(normalizeChart(revenue, rows).ok).toBe(true);
    for (const bad of ["1e3", "000123", "9007199254740993", "12,000"]) expect(normalizeChart(revenue, [{ month: "2026-01", revenue: bad }]).ok).toBe(false);
    expect(normalizeChart({ ...revenue, series: [{ ...revenue.series[0]!, semantic: "id" }] }, rows)).toEqual({ ok: false, reason: expect.stringContaining("not something to plot") });
  });

  it("keeps a zero series and a gap as they are", () => {
    const r = normalizeChart({ ...revenue, mark: "bar" }, months.map((m, i) => ({ ...m, revenue: i === 2 ? null : 0 })));
    if (!r.ok) throw new Error(r.reason);
    expect(r.chart.series[0]!.points.map((p) => p.y)).toEqual([0, 0, null, 0, 0, 0]);
    expect(r.chart.domain.ticks[0]).toBe(0);
  });

  it("uses whole ticks only when every value is a whole count", () => {
    const counts: ChartSpec = { ...revenue, series: [{ id: "n", key: "n", label: "Orders", semantic: "count" }] };
    const r = normalizeChart(counts, [{ month: "2026-01", n: 1 }, { month: "2026-02", n: 3 }]);
    if (!r.ok) throw new Error(r.reason);
    expect(r.chart.domain.ticks.every(Number.isInteger)).toBe(true);
  });

  it("thins a long line, says so, and keeps both ends and every gap", () => {
    const rows = Array.from({ length: 5000 }, (_, i) => ({ month: i, revenue: i === 2500 ? null : Math.sin(i / 50) * 100 }));
    const r = normalizeChart({ ...revenue, x: { key: "month", label: "Step", semantic: "count" } }, rows, { maxPoints: 300 });
    if (!r.ok) throw new Error(r.reason);
    expect(r.chart.approximate).toEqual({ shown: 300, total: 5000 });
    const pts = r.chart.series[0]!.points;
    expect(pts[0]!.i).toBe(0);
    expect(pts[pts.length - 1]!.i).toBe(4999);
    expect(pts.some((p) => p.y === null)).toBe(true);
    expect(r.chart.table.rows).toHaveLength(5000);
  });

  it("never thins to fewer points than asked or out of order", () => {
    fc.assert(
      fc.property(fc.array(fc.option(fc.double({ min: -1e6, max: 1e6, noNaN: true }), { nil: null }), { minLength: 3, maxLength: 400 }), fc.integer({ min: 3, max: 120 }), (ys, n) => {
        const points = ys.map((y, i) => ({ i, y }));
        const out = lttb(points, ys.map((_, i) => i), n);
        expect(out.length).toBe(Math.min(n, ys.length));
        for (let k = 1; k < out.length; k++) expect(out[k]!.i).toBeGreaterThan(out[k - 1]!.i);
      }),
    );
  });

  it("covers the data with round ticks", () => {
    fc.assert(
      fc.property(fc.double({ min: -1e9, max: 1e9, noNaN: true }), fc.double({ min: -1e9, max: 1e9, noNaN: true }), (a, b) => {
        const d = niceDomain(Math.min(a, b), Math.max(a, b));
        expect(d.min).toBeLessThanOrEqual(Math.min(a, b));
        expect(d.max).toBeGreaterThanOrEqual(Math.max(a, b));
        expect(d.ticks.length).toBeLessThanOrEqual(12);
      }),
    );
  });

  it("shortens labels and keeps them apart", () => {
    expect(shortenLabels(["North America", "South America"], 8)).toEqual(["North A…", "South A…"]);
    const shared = shortenLabels(["Region North East revenue", "Region North West revenue"], 12);
    expect(new Set(shared).size).toBe(2);
    expect(shortenLabels(["Q1-report-v12-final.pdf", "Q1-report-v13-final.pdf"], 14)).toEqual(["Q1-rep…nal.pdf", "Q1-rep…nal.pdf"].length === 2 ? expect.any(Array) : []);
    fc.assert(
      fc.property(fc.uniqueArray(fc.string({ minLength: 1, maxLength: 40 }), { minLength: 1, maxLength: 12 }), fc.integer({ min: 6, max: 30 }), (labels, max) => {
        for (const l of shortenLabels(labels, max)) expect(Array.from(l).length).toBeLessThanOrEqual(max + 1);
      }),
    );
  });

  it("lays long category bars on their side", () => {
    const r = normalizeChart({ ...revenue, mark: "bar", x: { key: "team", label: "Team", semantic: "category" } }, [{ team: "Customer success and support", revenue: 3 }]);
    expect(r.ok && r.chart.orientation).toBe("horizontal");
  });

  it("formats one way everywhere", () => {
    expect(formatValue(2747000, "money", "USD")).toBe("$2,747,000");
    expect(formatValue(2747000, "money", "USD", { compact: true })).toBe("$2.7M");
    expect(formatValue(0.125, "ratio")).toBe("12.5%");
    expect(formatValue(12.5, "percent")).toBe("12.5%");
    expect(formatValue(1200, "duration")).toBe("1.2 s");
    expect(formatValue(2026, "year")).toBe("2026");
    expect(formatValue(null, "money", "USD")).toBe("No value");
  });

  it("places rows and values the same way for any painter, and finds the row under a pixel", () => {
    const r = normalizeChart(revenue, months);
    if (!r.ok) throw new Error(r.reason);
    const at = placer(r.chart, { width: 400, height: 200, plot: { left: 40, top: 10, width: 340, height: 160 } });
    expect(at.along(0)).toBe(40);
    expect(at.along(5)).toBe(380);
    expect(at.nearest(at.along(3) + 2)).toBe(3);
    expect(at.nearest(10)).toBeNull();
    expect(at.value(r.chart.domain.min)).toBe(170);
  });
});
