/** Charts choose in a shared selection: by pointer, touch and keyboard, as a table's rows do. */
import axe from "axe-core";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ParergonMessage, ParergonProvider } from "../src/index.js";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

type Nodes = Record<string, { type: string; props: object }>;
/** Drawn, with the part that loads on demand already there. */
async function show(nodes: Nodes, data: object) {
  const all = { root: { type: "Stack", props: {}, children: Object.keys(nodes) }, ...nodes };
  const message = { id: "m", status: "complete", parts: [{ type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: "root", nodes: Object.fromEntries(Object.entries(all).map(([id, n]) => [id, { id, ...n }])) } }] };
  // jsdom has no layout: every box is as large as the chart is drawn, so page and chart coordinates agree.
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, width: 640, height: 260 } as DOMRect);
  const { container } = render(
    <ParergonProvider motion="none">
      <ParergonMessage message={message as never} data={data as never} mode="planned" />
    </ParergonProvider>,
  );
  await act(async () => void (await import("../src/charts/picks.js")));
  return container;
}
const clean = async () => expect((await axe.run(document.body, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } })).violations).toEqual([]);

const rows = [
  { id: "north", v: 120, w: 20 },
  { id: "south", v: 80, w: 30 },
  { id: "east", v: 40, w: 10 },
];
const months = [{ m: "2026-01", north: 10, south: 0 }, { m: "2026-02", north: 10, south: 5 }, { m: "2026-03", north: 10, south: 0 }];
const table = { type: "Table", props: { caption: "Stores", rows: { path: "/rows" }, rowKey: "id", selectKey: "store", columns: [{ key: "id", label: "Store" }, { key: "v", label: "Sales" }] } };
const bars = (extra: object = {}) => ({ type: "BarChart", props: { title: "Sales", data: { path: "/rows" }, x: "id", y: ["v"], selectKey: "store", ...extra } });
const line = (extra: object = {}) => ({ type: "LineChart", props: { title: "Trend", data: { path: "/months" }, x: "m", y: ["north", "south"], labels: ["North shop", "South shop"], selectKey: "store", ...extra } });
const donut = (extra: object = {}) => ({ type: "DonutChart", props: { title: "Mix", data: { path: "/rows" }, label: "id", value: "v", selectKey: "store", ...extra } });

const picked = (c: Element) => [...c.querySelectorAll("tr[data-picked] th")].map((th) => th.textContent);
const plot = (c: Element) => c.querySelector<SVGSVGElement>(".prg-plot svg")!;
/** A press the way a browser sends one: down, then a click where it was let go. */
function press(el: Element, x: number, y: number, { to = x, pointerType = "mouse" } = {}) {
  fireEvent(el, Object.assign(new MouseEvent("pointerdown", { bubbles: true, clientX: x, clientY: y }), { pointerType }));
  fireEvent.click(el, { clientX: to, clientY: y });
}

describe("bars", () => {
  it("a press anywhere over a bar chooses its row, and again lets it go", async () => {
    const c = await show({ table, bars: bars() }, { rows });
    press(plot(c), 320, 20); // Above the short middle bar.
    expect(picked(c)).toEqual(["south"]);
    expect([...c.querySelectorAll(".prg-bar")].map((b) => b.hasAttribute("data-picked"))).toEqual([false, true, false]);
    press(plot(c), 320, 200);
    expect(picked(c)).toEqual([]);
  });

  it("reading along the chart with the button down chooses nothing", async () => {
    const c = await show({ table, bars: bars() }, { rows });
    press(plot(c), 100, 100, { to: 320 });
    expect(picked(c)).toEqual([]);
  });

  it("has a named toggle for each bar, one Tab stop, and arrow keys between them", async () => {
    const c = await show({ table, bars: bars() }, { rows });
    const bar = screen.getByRole("toolbar", { name: "Choose in Sales" });
    const buttons = within(bar).getAllByRole("button");
    expect(buttons.map((b) => b.getAttribute("aria-label"))).toEqual(["north: 120", "south: 80", "east: 40"]);
    expect(buttons.map((b) => b.tabIndex)).toEqual([0, -1, -1]);
    act(() => buttons[0]!.focus());
    // What has focus is read out as what is pointed at is.
    expect(c.querySelector(".prg-bar[data-on]")).toBe(c.querySelectorAll(".prg-bar")[0]);
    fireEvent.keyDown(buttons[0]!, { key: "ArrowRight" });
    expect(document.activeElement).toBe(buttons[1]);
    expect(buttons.map((b) => b.tabIndex)).toEqual([-1, 0, -1]);
    fireEvent.click(buttons[1]!);
    expect(buttons[1]!.getAttribute("aria-pressed")).toBe("true");
    expect(picked(c)).toEqual(["south"]);
    fireEvent.keyDown(buttons[1]!, { key: "End" });
    expect(document.activeElement).toBe(buttons[2]);
    fireEvent.keyDown(buttons[2]!, { key: "ArrowRight" });
    expect(document.activeElement).toBe(buttons[2]);
    act(() => buttons[2]!.blur());
    expect(c.querySelector(".prg-bar[data-on]")).toBeNull();
    await clean();
  });

  it("with several series, a bar still chooses its row, and the legend stays words", async () => {
    const c = await show({ table, bars: bars({ y: ["v", "w"], labels: ["Sales", "Costs"] }) }, { rows });
    expect(screen.getByRole("button", { name: "south: Sales 80, Costs 30" })).toBeTruthy();
    expect(c.querySelector(".prg-legend button")).toBeNull();
    press(plot(c), 600, 100);
    expect(picked(c)).toEqual(["east"]);
    expect(c.querySelectorAll(".prg-bar[data-picked]")).toHaveLength(2);
  });

  it("a finger that lets a bar go takes its reading with it", async () => {
    const c = await show({ table, bars: bars() }, { rows });
    press(plot(c), 320, 100, { pointerType: "touch" });
    expect(picked(c)).toEqual(["south"]);
    expect(plot(c).hasAttribute("data-pointed")).toBe(true);
    press(plot(c), 320, 100, { pointerType: "touch" });
    expect(picked(c)).toEqual([]);
    expect(plot(c).hasAttribute("data-pointed")).toBe(false);
  });

  it("bars that share a name, or have none, only follow", async () => {
    const twins = [{ id: "north", v: 1 }, { id: "north", v: 2 }, { id: null, v: 3 }, { id: "south", v: 4 }];
    const c = await show({ table, bars: bars() }, { rows: twins });
    const chart = c.querySelector(".prg-chart")!;
    expect(within(chart as HTMLElement).getAllByRole("button", { pressed: false }).map((b) => b.getAttribute("aria-label"))).toEqual(["south: 4"]);
    press(plot(c), 80, 100);
    press(plot(c), 400, 100);
    expect(chart.hasAttribute("data-picking")).toBe(false);
    fireEvent.click(within(screen.getByRole("table", { name: "Stores" })).getAllByRole("button", { name: "north" })[0]!);
    expect(chart.querySelectorAll(".prg-bar[data-picked]")).toHaveLength(2);
  });
});

describe("lines", () => {
  it("a press near a line chooses it, by where it runs between its points", async () => {
    const c = await show({ line: line() }, { months });
    const on = () => [...c.querySelectorAll(".prg-line")].map((g) => g.hasAttribute("data-picked"));
    const [a, b] = [...c.querySelectorAll(".prg-line path")].map((p) => p.getAttribute("d")!.slice(1).split("L").map((q) => q.split(",").map(Number)));
    const x = (a![0]![0]! + a![1]![0]!) / 2;
    const y = (b![0]![1]! + b![1]![1]!) / 2;
    press(plot(c), x, y);
    expect(on()).toEqual([false, true]);
    press(plot(c), x, a![0]![1]! + 10);
    expect(on()).toEqual([true, false]);
    // Empty plot is not a line.
    press(plot(c), b![2]![0]! - 4, (a![0]![1]! + b![0]![1]!) / 2);
    expect(on()).toEqual([true, false]);
  });

  it("where two lines run together a press chooses neither, and the legend still does", async () => {
    const same = months.map((r) => ({ ...r, south: r.north }));
    const c = await show({ line: line() }, { months: same });
    const [, y] = c.querySelector(".prg-line path")!.getAttribute("d")!.slice(1).split("L")[0]!.split(",").map(Number);
    press(plot(c), 300, y!);
    expect(c.querySelector("[data-picking]")).toBeNull();
    const name = screen.getByRole("button", { name: "South shop" });
    expect(name.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(name);
    expect(name.getAttribute("aria-pressed")).toBe("true");
    expect([...c.querySelectorAll(".prg-legend li")].map((li) => li.hasAttribute("data-picked"))).toEqual([false, true]);
    fireEvent.click(name);
    expect(c.querySelector("[data-picking]")).toBeNull();
    await clean();
  });

  it("a line on its own has no legend, so its button lies over the plot", async () => {
    const c = await show({ line: line({ y: ["north"], labels: ["North shop"] }) }, { months });
    const button = within(screen.getByRole("group", { name: "Choose in Trend" })).getByRole("button", { name: "North shop" });
    fireEvent.click(button);
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(c.querySelector(".prg-line[data-picked]")).not.toBeNull();
    await clean();
  });
});

describe("slices", () => {
  it("a slice and its legend entry choose the same row", async () => {
    const c = await show({ table, donut: donut() }, { rows });
    press(c.querySelectorAll(".prg-slice")[1]!, 0, 0);
    expect(picked(c)).toEqual(["south"]);
    const name = within(c.querySelector<HTMLElement>(".prg-parts")!).getByRole("button", { name: "south" });
    expect(name.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(name);
    expect(picked(c)).toEqual([]);
    press(c.querySelector(".prg-donut-total")!, 0, 0);
    expect(picked(c)).toEqual([]);
    await clean();
  });
});

it("without a selectKey a chart has nothing to press", async () => {
  const plain = ({ type, props }: Nodes[string]) => ({ type, props: Object.fromEntries(Object.entries(props).filter(([k]) => k !== "selectKey")) });
  const c = await show({ a: plain(bars()), b: plain(line()), d: plain(donut()) }, { rows, months });
  expect(c.querySelectorAll(".prg-chart svg")).toHaveLength(3 + c.querySelectorAll(".prg-chart .prg-icon").length);
  expect(c.querySelector(".prg-chart button")).toBeNull();
  press(plot(c), 320, 100);
  expect(c.querySelector("[data-picking]")).toBeNull();
});
