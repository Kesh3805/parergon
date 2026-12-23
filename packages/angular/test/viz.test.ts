/** The larger charts, held to React's step by step: the shell, the painters' picture, the table and the span. */
import { Component, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { ParergonChart, PrgVizGroup, PrgVizHighlight, type AskContext, type ChartSpec } from "@parergon/angular/viz";
import { provideParergon } from "../src/public-api";
import { inStep, read, violations, type Step } from "./helpers";
import { partByReact, sourceOf } from "./react.mjs";

beforeEach(() => {
  // jsdom has no canvas to draw on, and knows no pointer that a drag could be captured with.
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  vi.spyOn(Element.prototype, "setPointerCapture").mockImplementation(() => {});
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, width: 560, height: 260 } as DOMRect);
});
afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

const spec: ChartSpec = {
  id: "rev",
  title: "Revenue and plan",
  mark: "line",
  x: { key: "month", label: "Month", semantic: "time" },
  series: [
    { id: "actual", key: "revenue", label: "Revenue", semantic: "money", unit: "USD" },
    { id: "plan", key: "plan", label: "Plan", semantic: "money", unit: "USD" },
  ],
};
const rows = ["2026-01", "2026-02", "2026-03", "2026-04"].map((month, i) => ({ month, revenue: [412000, 398000, null, 455000][i], plan: 400000 }));
const orders: ChartSpec = { id: "orders", title: "Orders by month", mark: "bar", x: { key: "month", label: "Month", semantic: "category" }, series: [{ id: "orders", key: "orders", label: "Orders", semantic: "count" }], datum: { key: "id" } };
const months = ["Jan", "Feb", "Mar", "Apr"].map((month, i) => ({ id: month.toLowerCase(), month, orders: [120, 140, 95, 160][i] }));

async function chart(inputs: object) {
  const f = TestBed.createComponent(ParergonChart);
  document.body.append(f.nativeElement);
  const set = async (more: object) => {
    for (const [k, v] of Object.entries(more)) f.componentRef.setInput(k, v);
    await f.whenStable();
  };
  await set({ spec, data: rows, ...inputs });
  return { el: f.nativeElement as HTMLElement, set, settle: () => f.whenStable() };
}
async function both(inputs: object, steps: readonly Step[]) {
  const want = await partByReact("viz/index.js", "ParergonChart", { spec, data: rows, ...inputs });
  TestBed.resetTestingModule().configureTestingModule({ providers: [provideParergon({ motion: "none" })] });
  const { el, settle } = await chart(inputs);
  await inStep(want.host.firstElementChild!, el, settle, steps);
  want.unmount();
  want.host.remove();
  expect(await violations(el)).toEqual([]);
}
const plot = ".prg-viz-plot";
const key = (key: string, on = plot, init: object = {}): Step => ["keydown", on, { key, ...init }];
const view = (nth: number): Step => ["click", ".prg-viz-views button", { nth }];

it("draws, and reads row by row, as React's does", () => both({}, [key("ArrowRight"), key("ArrowRight"), key("End"), key("Home"), key("ArrowLeft"), key("Escape"), key("ArrowLeft"), ["pointermove", plot, { clientX: 300, clientY: 80 }], ["focus", ".prg-viz-legend button", { nth: 1 }], ["blur", ".prg-viz-legend button", { nth: 1 }]]));

it("draws bars, one series and several, and lies on its side, as React's does", async () => {
  await both({ spec: orders, data: months }, [key("End")]);
  await both({ spec: { ...spec, mark: "bar" } }, [key("Home")]);
  await both({ spec: { ...orders, orientation: "horizontal" }, data: months }, []);
});

it("the row and the span go between the chart and the table as React's do", () => {
  const row = (nth: number, init: object = {}): Step => ["click", "tbody tr", { nth, ...init }];
  const table = ".prg-viz-table";
  return both({ spec: orders, data: months, onAsk: () => {} }, [key("ArrowRight"), key("ArrowRight", plot, { shiftKey: true }), key("ArrowRight", plot, { shiftKey: true }), view(1), key("ArrowDown", table), row(0), row(2, { shiftKey: true }), view(0), ["click", ".prg-viz-clear"], ["pointerdown", plot, { button: 0, clientX: 100, clientY: 80 }], ["pointermove", plot, { clientX: 400, clientY: 80 }], ["pointerup", plot]]);
});

it("says why it cannot be drawn, and that a long line was thinned, as React's does", async () => {
  await both({ spec: { ...spec, series: [spec.series[0]!, { id: "n", key: "n", label: "Orders", semantic: "count" }] } }, []);
  const long = Array.from({ length: 3000 }, (_, i) => ({ month: i, revenue: i, plan: i }));
  await both({ spec: { ...spec, x: { key: "month", label: "Step", semantic: "count" } }, data: long, options: { maxPoints: 1000 } }, []);
});

it("a table of many rows shows the first five hundred, and says so, as React's does", () => both({ spec: orders, data: Array.from({ length: 600 }, (_, i) => ({ id: i, month: `M${i}`, orders: i })) }, [view(1), key("End", ".prg-viz-table")]));

it("new data keeps picked rows by their ids, and lets go of rows that are gone", async () => {
  const { el, set, settle } = await chart({ spec: orders, data: months, onAsk: () => {} });
  const current = () => el.querySelector('tr[aria-current="true"]')?.getAttribute("data-datum");
  el.querySelectorAll<HTMLElement>(".prg-viz-views button")[1]!.click();
  await settle();
  el.querySelectorAll<HTMLElement>("tbody tr")[2]!.click();
  await settle();
  await set({ data: months.slice(1) });
  expect(current()).toBe("mar");
  await set({ data: months.filter((r) => r.id !== "mar") });
  expect(current()).toBeUndefined();
  const { datum: _, ...plain } = orders;
  await set({ spec: plain, data: months });
  el.querySelectorAll<HTMLElement>("tbody tr")[1]!.click();
  await settle();
  await set({ data: months.map((r) => ({ ...r, orders: r.orders! + 1 })) });
  expect(el.querySelector('tr[aria-current="true"] th')?.textContent).toBe("Feb");
  await set({ data: months.slice(1) });
  expect(el.querySelector('tr[aria-current="true"]')).toBeNull();
});

it("asks about a span, with figures only when told to", async () => {
  const onAsk = vi.fn<(a: AskContext) => void>();
  const { el, set, settle } = await chart({ onAsk });
  for (const init of [{ key: "ArrowRight" }, { key: "ArrowRight", shiftKey: true }]) {
    el.querySelector(plot)!.dispatchEvent(new KeyboardEvent("keydown", init));
    await settle();
  }
  const ask = () => el.querySelector<HTMLElement>(".prg-viz-ask")!.click();
  ask();
  await set({ includeFigures: true });
  ask();
  expect(onAsk.mock.calls[0]![0].context).not.toContain("$412,000");
  expect(onAsk.mock.calls[1]![0].context).toContain("Revenue: $412,000 to $398,000");
});

it("a painter of the app's own is fed, updated and let go", async () => {
  const calls: string[] = [];
  const note = (name: string) => () => void calls.push(name);
  const own = () => ({ mount: note("mount"), update: note("update"), resize: note("resize"), setHighlight: note("highlight"), setFocus: note("focus"), getCapabilities: () => ({ name: "own", maxPoints: 1 }), getPlotBounds: () => ({ left: 0, top: 0, width: 1, height: 1 }), pixelToIndex: () => 0, export: async () => null, destroy: note("destroy") });
  const { el, set, settle } = await chart({ painter: own });
  expect(calls[0]).toBe("mount");
  calls.length = 0;
  await set({ data: rows.slice(1) });
  expect(calls).toContain("update");
  expect(calls).not.toContain("mount");
  el.querySelectorAll<HTMLElement>(".prg-viz-views button")[1]!.click();
  await settle();
  expect(calls).toContain("destroy");
});

@Component({
  selector: "app-page",
  imports: [ParergonChart, PrgVizGroup, PrgVizHighlight],
  template: `<div prgVizGroup><span tabindex="0" [prgVizHighlight]="['plan']">the plan</span><parergon-chart [spec]="spec" [data]="rows()" /></div>`,
})
class Page {
  readonly spec = spec;
  readonly rows = signal(rows);
}

it("highlights a series by id across a group, from a phrase as well as the legend", async () => {
  const f = TestBed.createComponent(Page);
  document.body.append(f.nativeElement);
  await f.whenStable();
  const el: HTMLElement = f.nativeElement;
  const phrase = el.querySelector("span")!;
  phrase.focus();
  await f.whenStable();
  expect(["actual", "plan"].map((id) => el.querySelector(`g[data-series="${id}"]`)!.getAttribute("opacity"))).toEqual(["0.25", "1"]);
  expect(phrase.getAttribute("data-highlighted")).toBe("true");
  expect([...el.querySelectorAll('.prg-viz-legend [aria-pressed="true"]')].map(read)).toEqual(["Plan"]);
  phrase.blur();
  await f.whenStable();
  expect(phrase.hasAttribute("data-highlighted")).toBe(false);
});

it("paints with the very painters React has", async () => {
  expect(await sourceOf("angular/viz/painters.ts")).toBe(await sourceOf("react/src/viz/painters.ts"));
});
