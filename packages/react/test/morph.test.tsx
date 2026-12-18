/** Bar to line and back: what the SVG painter draws while it moves, and that it ends on the real chart. */
import { normalizeChart, type ChartSpec } from "@parergon/core/viz";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { easingOf, svgPainter, type ChartTransition, type VizTheme } from "../src/viz/index.js";

const theme: VizTheme = { series: ["#2a6fdb"], text: "#111", muted: "#666", grid: "#ddd", surface: "#fff", font: "sans-serif" };
const spec = (mark: ChartSpec["mark"], datum = true): ChartSpec => ({
  id: "c",
  title: "Revenue",
  mark,
  x: { key: "m", label: "Month", semantic: "category" },
  series: [{ id: "rev", key: "v", label: "Revenue", semantic: "money", unit: "USD" }],
  ...(datum ? { datum: { key: "id" } } : {}),
});
const rows = [
  { id: "a", m: "Jan", v: 10 },
  { id: "b", m: "Feb", v: 14 },
  { id: "c", m: "Mar", v: null },
  { id: "d", m: "Apr", v: 12 },
];
const chart = (s: ChartSpec) => {
  const r = normalizeChart(s, rows);
  if (!r.ok) throw new Error(r.reason);
  return r.chart;
};
const morph: ChartTransition = { kind: "morph", durationMs: 400, easing: "linear" };

let host: HTMLElement;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
  host = document.body.appendChild(document.createElement("div"));
});
afterEach(() => {
  vi.useRealTimers();
  host.remove();
});
const svg = () => host.querySelector("svg")!;
const paint = () => {
  const p = svgPainter();
  p.mount(host, chart(spec("bar")), theme);
  p.resize(480, 260);
  return p;
};

it("contracts each bar to its point on the line, then draws the line it became", () => {
  const p = paint();
  const before = [...svg().querySelectorAll("rect")].map((r) => Number(r.getAttribute("height")));
  expect(before).toHaveLength(3);
  p.update(chart(spec("line")), theme, morph);
  expect(svg().getAttribute("data-transition")).toBe("morph");
  vi.advanceTimersByTime(16);
  vi.advanceTimersByTime(200);
  const middle = [...svg().querySelectorAll("rect")].map((r) => Number(r.getAttribute("height")));
  // Halfway, each bar is shorter but still there: nothing pops.
  middle.forEach((h, i) => expect(h).toBeLessThan(before[i]!));
  middle.forEach((h) => expect(h).toBeGreaterThan(0));
  vi.advanceTimersByTime(400);
  expect(svg().hasAttribute("data-transition")).toBe(false);
  expect(svg().querySelectorAll("rect")).toHaveLength(0);
  // The line keeps its own gap at March.
  expect(svg().querySelector("path")!.getAttribute("d")!.match(/M/g)).toHaveLength(2);
});

it("crossfades, saying why, when the charts do not name their observations", () => {
  const p = svgPainter();
  p.mount(host, chart(spec("bar", false)), theme);
  p.resize(480, 260);
  p.update(chart(spec("line", false)), theme, morph);
  expect(svg().getAttribute("data-transition")).toBe("crossfade:missing-datum-identity");
});

it("jumps to the committed chart when something new arrives mid-motion, then moves from there", () => {
  const p = paint();
  p.update(chart(spec("line")), theme, morph);
  vi.advanceTimersByTime(100);
  p.update(chart(spec("bar")), theme, morph);
  expect(svg().getAttribute("data-transition")).toBe("morph");
  // Many changes in a row end on the last one, drawn whole.
  for (let i = 0; i < 12; i++) p.update(chart(spec(i % 2 ? "bar" : "line")), theme, morph);
  vi.advanceTimersByTime(1000);
  expect(svg().hasAttribute("data-transition")).toBe(false);
  expect(svg().querySelectorAll("rect")).toHaveLength(3);
});

it("draws at once without a transition", () => {
  const p = paint();
  p.update(chart(spec("line")), theme);
  expect(svg().hasAttribute("data-transition")).toBe(false);
  expect(svg().querySelectorAll("rect")).toHaveLength(0);
});

it("reads a CSS easing", () => {
  const ease = easingOf("cubic-bezier(0.16, 1, 0.3, 1)");
  expect(ease(0)).toBeCloseTo(0, 2);
  expect(ease(1)).toBeCloseTo(1, 2);
  expect(ease(0.5)).toBeGreaterThan(0.8);
  expect(easingOf("linear")(0.3)).toBe(0.3);
});
