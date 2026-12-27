/**
 * React draws its charts itself; other renderers draw the geometry in `@parergon/core/catalog`.
 * The two must agree: same summary, ticks, labels, paths and bars, so a chart reads the same
 * everywhere. React measures 640 wide in jsdom, the width the core functions default to.
 */
import { barChart, donutChart, lineChart, sparkline, type ChartShape } from "@parergon/core/catalog";
import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { ParergonMessage, ParergonProvider } from "../src/index.js";

afterEach(cleanup);

const months = ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06"];
const cases: [string, string, object, object][] = [
  ["line, two series and a gap", "LineChart", { title: "Revenue", x: "m", y: ["a", "b"], labels: ["North", "South"], unit: "USD" }, { rows: months.map((m, i) => ({ m, a: 1200 + i * 90, b: i === 2 ? null : 800 - i * 40 })) }],
  ["line, high values", "LineChart", { title: "Users", x: "m", y: ["u"] }, { rows: months.map((m, i) => ({ m, u: 9800 + i * 37 })) }],
  ["line, counted years", "LineChart", { title: "Balance", x: "year", y: ["v"], xLabel: "Year" }, { rows: Array.from({ length: 30 }, (_, i) => ({ year: i + 1, v: 1000 * 1.05 ** i })) }],
  ["bar, labelled", "BarChart", { title: "Stores", x: "s", y: ["v"], unit: "USD" }, { rows: [{ s: "North", v: 1920 }, { s: "South", v: -140 }, { s: "East", v: null }, { s: "West", v: 580 }] }],
  ["bar, two series", "BarChart", { title: "Plan", x: "m", y: ["p", "a"], labels: ["Plan", "Actual"] }, { rows: months.map((m, i) => ({ m, p: 100 + i * 10, a: 95 + i * 12 })) }],
  ["bar, long names", "BarChart", { title: "Products", x: "n", y: ["v"] }, { rows: Array.from({ length: 12 }, (_, i) => ({ n: `A rather long product name ${i}`, v: i * 3 + 1 })) }],
  ["donut", "DonutChart", { title: "Mix", label: "k", value: "v", unit: "USD" }, { rows: [{ k: "Cards", v: 620 }, { k: "Cash", v: 210 }, { k: "Other", v: 0 }, { k: "Online", v: 170 }] }],
  ["donut that is not a whole", "DonutChart", { title: "Mix", label: "k", value: "v" }, { rows: [{ k: "A", v: -1 }, { k: "B", v: 2 }] }],
  ["line with one point", "LineChart", { title: "One", x: "m", y: ["v"] }, { rows: [{ m: "2026-01", v: 1 }] }],
];

function draw(type: string, props: object, data: object) {
  const message = { id: "m", status: "complete", parts: [{ type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: "c", nodes: { c: { id: "c", type, props: { ...props, data: { path: "/rows" } } } } } }] };
  const { container } = render(
    <ParergonProvider motion="none">
      <ParergonMessage message={message as never} data={data as never} />
    </ParergonProvider>,
  );
  return container;
}

const attrs = (el: Element | null, ...names: string[]) => names.map((n) => el?.getAttribute(n));
const tableOf = (c: Element) => [...c.querySelectorAll(".prg-table tbody tr")].map((r) => [...r.children].map((x) => x.textContent));

it.each(cases)("%s: React draws what core describes", (_, type, props, data) => {
  const c = draw(type, props, data);
  const full = { ...props, data: (data as { rows: unknown }).rows };
  const shape: ChartShape = type === "LineChart" ? lineChart(full as never) : type === "BarChart" ? barChart(full as never) : donutChart(full as never);
  const table = shape.table;
  expect(tableOf(c)).toEqual(table.rows);
  expect(c.querySelector(".prg-table-why")?.textContent).toBe(table.why ? `A table, because ${table.why}.` : undefined);
  if (shape.kind === "table") {
    expect(c.querySelector("svg[role=img]")).toBeNull();
    return;
  }
  const svg = c.querySelector(".prg-plot svg")!;
  expect(svg.getAttribute("aria-label")).toBe(shape.summary);
  expect(svg.getAttribute("viewBox")).toBe(`0 0 640 ${shape.height}`);
  expect([...svg.querySelectorAll(".prg-axes .prg-tick text")].map((t) => t.textContent)).toEqual(shape.axis ? shape.axis.ticks.filter((t) => t.text).map((t) => t.text) : []);
  expect([...svg.querySelectorAll(".prg-axes > text")].map((t) => [t.textContent, t.getAttribute("text-anchor")])).toEqual(shape.axis ? shape.axis.labels.map((l) => [l.text, l.anchor]) : []);
  expect([...svg.querySelectorAll(".prg-line path")].map((p) => p.getAttribute("d"))).toEqual(shape.lines?.map((l) => l.d) ?? []);
  expect([...svg.querySelectorAll(".prg-line circle")].map((d) => attrs(d, "cx", "cy").map(Number))).toEqual(shape.lines?.flatMap((l) => l.dots.map((d) => [d.x, d.y])) ?? []);
  expect([...svg.querySelectorAll("rect.prg-bar")].map((r) => attrs(r, "x", "y", "width", "height", "data-series").join())).toEqual(shape.bars?.map((b) => [b.x, b.y, b.width, b.height, b.series].join()) ?? []);
  expect([...svg.querySelectorAll(".prg-bar-label")].map((t) => t.textContent)).toEqual(shape.barLabels?.map((l) => l.text) ?? []);
  expect([...svg.querySelectorAll(".prg-slice")].map((p) => p.getAttribute("d"))).toEqual(shape.slices?.map((s) => s.d) ?? []);
  expect([...c.querySelectorAll(".prg-parts li")].map((li) => li.textContent)).toEqual(shape.parts?.map((p) => `${p.name}${p.value}${p.share}`) ?? []);
  const read = c.querySelector(".prg-read");
  if (shape.readout && !shape.readout.labelled) {
    const last = shape.readout.at.length - 1;
    expect(read?.querySelector(".prg-read-at")?.textContent).toBe(shape.readout.at[last]);
    expect(read?.querySelector(".prg-read-far")?.textContent).toBe(shape.readout.far);
    expect([...read!.querySelectorAll(".prg-legend-value")].map((v) => v.textContent)).toEqual(shape.readout.items[last]!.map((i) => i.text));
  } else expect(read).toBeNull();
});

it("a sparkline is the same path", () => {
  const props = { label: "Trend", y: "v", unit: "%" };
  const rows = [3, 5, 4, 8].map((v) => ({ v }));
  const c = draw("Sparkline", props, { rows });
  const shape = sparkline({ ...props, data: rows });
  expect(c.querySelector(".prg-sparkline path")!.getAttribute("d")).toBe(shape.d);
  expect(c.querySelector(".prg-sparkline svg")!.getAttribute("aria-label")).toBe(shape.said);
  expect(c.querySelector(".prg-sparkline-value")!.textContent).toBe(shape.value);
});
