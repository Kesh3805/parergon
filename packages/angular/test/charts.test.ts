/** Angular's charts draw the core geometry: the same paths, bars and words React draws. */
import { TestBed } from "@angular/core/testing";
import { barChart, donutChart, lineChart, sparkline, type ChartShape } from "@parergon/core/catalog";
import axe from "axe-core";
import { ParergonMessage } from "../src/public-api";

const months = ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06"];
const cases: [string, string, object, unknown[]][] = [
  ["line, two series and a gap", "LineChart", { title: "Revenue", x: "m", y: ["a", "b"], labels: ["North", "South"], unit: "USD" }, months.map((m, i) => ({ m, a: 1200 + i * 90, b: i === 2 ? null : 800 - i * 40 }))],
  ["line, counted years", "LineChart", { title: "Balance", x: "year", y: ["v"], xLabel: "Year" }, Array.from({ length: 30 }, (_, i) => ({ year: i + 1, v: 1000 * 1.05 ** i }))],
  ["bar, labelled", "BarChart", { title: "Stores", x: "s", y: ["v"], unit: "USD" }, [{ s: "North", v: 1920 }, { s: "South", v: -140 }, { s: "East", v: null }, { s: "West", v: 580 }]],
  ["bar, two series", "BarChart", { title: "Plan", x: "m", y: ["p", "a"], labels: ["Plan", "Actual"] }, months.map((m, i) => ({ m, p: 100 + i * 10, a: 95 + i * 12 }))],
  ["donut", "DonutChart", { title: "Mix", label: "k", value: "v", unit: "USD" }, [{ k: "Cards", v: 620 }, { k: "Cash", v: 210 }, { k: "Online", v: 170 }]],
  ["donut that is not a whole", "DonutChart", { title: "Mix", label: "k", value: "v" }, [{ k: "A", v: -1 }, { k: "B", v: 2 }]],
];

async function draw(type: string, props: object, rows: unknown) {
  const f = TestBed.createComponent(ParergonMessage);
  f.componentRef.setInput("message", { id: "m", status: "complete", parts: [{ type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: "c", nodes: { c: { id: "c", type, props: { ...props, data: { path: "/rows" } } } } } }] });
  f.componentRef.setInput("data", { rows });
  await f.whenStable();
  return f;
}
const geometry = (type: string, p: object): ChartShape => (type === "LineChart" ? lineChart(p as never) : type === "BarChart" ? barChart(p as never) : donutChart(p as never));

it.each(cases)("%s: draws what core describes", async (_, type, props, rows) => {
  const f = await draw(type, props, rows);
  const c: HTMLElement = f.nativeElement;
  const shape = geometry(type, { ...props, data: rows });
  expect([...c.querySelectorAll(".prg-table tbody tr")].map((r) => [...r.children].map((x) => x.textContent))).toEqual(shape.table.rows);
  if (shape.kind === "table") {
    expect(c.querySelector("svg[role=img]")).toBeNull();
    expect(c.querySelector(".prg-table-why")!.textContent).toBe(`A table, because ${shape.table.why}.`);
    return;
  }
  const svg = c.querySelector(".prg-plot svg")!;
  expect(svg.getAttribute("aria-label")).toBe(shape.summary);
  expect([...svg.querySelectorAll(".prg-axes > text")].map((t) => t.textContent)).toEqual(shape.axis?.labels.map((l) => l.text) ?? []);
  expect([...svg.querySelectorAll(".prg-line path")].map((p) => p.getAttribute("d"))).toEqual(shape.lines?.map((l) => l.d) ?? []);
  expect([...svg.querySelectorAll("rect.prg-bar")].map((r) => ["x", "y", "width", "height"].map((a) => Number(r.getAttribute(a))))).toEqual(shape.bars?.map((b) => [b.x, b.y, b.width, b.height]) ?? []);
  expect([...svg.querySelectorAll(".prg-bar-label")].map((t) => t.textContent)).toEqual(shape.barLabels?.map((l) => l.text) ?? []);
  expect([...svg.querySelectorAll(".prg-slice")].map((p) => p.getAttribute("d"))).toEqual(shape.slices?.map((s) => s.d) ?? []);
  const result = await axe.run(c, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
  expect(result.violations).toEqual([]);
});

it("reads out the values where the pointer is, and the latest at rest", async () => {
  const [, type, props, rows] = cases[0]!;
  const f = await draw(type, props, rows);
  const c: HTMLElement = f.nativeElement;
  const values = () => [...c.querySelectorAll(".prg-read .prg-legend-value")].map((v) => v.textContent);
  expect(c.querySelector(".prg-read-at")!.textContent).toBe("Jun 2026");
  expect(values()).toEqual(["$1,650", "$600"]);
  const svg = c.querySelector(".prg-plot svg") as SVGSVGElement;
  svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 640, height: 260, right: 640, bottom: 260, x: 0, y: 0, toJSON: () => ({}) });
  svg.dispatchEvent(new MouseEvent("pointermove", { clientX: 280 }));
  await f.whenStable();
  expect(c.querySelector(".prg-read-at")!.textContent).toBe("Mar 2026");
  expect(values()).toEqual(["$1,380", "No value"]);
  expect(svg.hasAttribute("data-pointed")).toBe(true);
  expect(c.querySelectorAll("svg > .prg-dot")).toHaveLength(1);
  svg.dispatchEvent(new MouseEvent("mouseleave"));
  await f.whenStable();
  expect(c.querySelector(".prg-read-at")!.textContent).toBe("Jun 2026");
});

it("a sparkline is the same path, and one value is said in words", async () => {
  const props = { label: "Trend", y: "v", unit: "%" };
  const rows = [3, 5, 4, 8].map((v) => ({ v }));
  let f = await draw("Sparkline", props, rows);
  expect(f.nativeElement.querySelector(".prg-sparkline path").getAttribute("d")).toBe(sparkline({ ...props, data: rows }).d);
  f = await draw("Sparkline", props, [{ v: 3 }]);
  expect(f.nativeElement.querySelector(".prg-sparkline").textContent.trim()).toBe("Trend: 3%");
});

it("is a block, so the stylesheet's container queries answer", async () => {
  const f = await draw("Sparkline", { label: "Trend", y: "v" }, [{ v: 1 }, { v: 2 }]);
  expect((f.nativeElement as HTMLElement).style.display).toBe("block");
});
