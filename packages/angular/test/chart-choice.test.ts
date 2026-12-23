/** Charts choose in a shared selection: by pointer, touch and keyboard, by React's rules (its chart-choice tests). */
import { button, enter, labelled, message, read, reads, show as draw, violations, type N } from "./helpers";

beforeEach(() => {
  // jsdom has no layout: every box is as large as the chart is drawn, so page and chart coordinates agree.
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({ left: 0, top: 0, width: 640, height: 260 } as DOMRect);
});
afterEach(() => {
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

const show = (nodes: Record<string, N>, data: object) => draw({ message: message({ root: { type: "Stack", children: Object.keys(nodes) }, ...nodes }), data, motion: "none" });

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

const picked = (c: Element) => reads(c, "tr[data-picked] th");
const plot = (c: Element) => c.querySelector<SVGSVGElement>(".prg-plot svg")!;
const has = (c: Element, sel: string, attr: string) => [...c.querySelectorAll(sel)].map((b) => b.hasAttribute(attr));
/** A press the way a browser sends one: down, then a click where it was let go. */
async function press(d: { settle: () => Promise<unknown> }, el: Element, x: number, y: number, { to = x, pointerType = "mouse" } = {}) {
  el.dispatchEvent(Object.assign(new MouseEvent("pointerdown", { bubbles: true, clientX: x, clientY: y }), { pointerType }));
  el.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: to, clientY: y }));
  await d.settle();
}
const key = async (d: { settle: () => Promise<unknown> }, el: Element, name: string) => {
  el.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, cancelable: true }));
  await d.settle();
};

describe("bars", () => {
  it("a press anywhere over a bar chooses its row, and again lets it go", async () => {
    const d = await show({ table, bars: bars() }, { rows });
    await press(d, plot(d.el), 320, 20); // Above the short middle bar.
    expect(picked(d.el)).toEqual(["south"]);
    expect(has(d.el, ".prg-bar", "data-picked")).toEqual([false, true, false]);
    await press(d, plot(d.el), 320, 200);
    expect(picked(d.el)).toEqual([]);
  });

  it("reading along the chart with the button down chooses nothing", async () => {
    const d = await show({ table, bars: bars() }, { rows });
    await press(d, plot(d.el), 100, 100, { to: 320 });
    expect(picked(d.el)).toEqual([]);
  });

  it("has a named toggle for each bar, one Tab stop, and arrow keys between them", async () => {
    const d = await show({ table, bars: bars() }, { rows });
    const c = d.el;
    const bar = c.querySelector("[role=toolbar]")!;
    expect(bar.getAttribute("aria-label")).toBe("Choose in Sales");
    const buttons = [...bar.querySelectorAll("button")];
    const tabs = () => buttons.map((b) => b.tabIndex);
    expect(buttons.map((b) => b.getAttribute("aria-label"))).toEqual(["north: 120", "south: 80", "east: 40"]);
    expect(tabs()).toEqual([0, -1, -1]);
    buttons[0]!.focus();
    await d.settle();
    // What has focus is read out as what is pointed at is.
    expect(has(c, ".prg-bar", "data-on")).toEqual([true, false, false]);
    await key(d, buttons[0]!, "ArrowRight");
    expect(document.activeElement).toBe(buttons[1]);
    expect(tabs()).toEqual([-1, 0, -1]);
    buttons[1]!.click();
    await d.settle();
    expect(buttons[1]!.getAttribute("aria-pressed")).toBe("true");
    expect(picked(c)).toEqual(["south"]);
    await key(d, buttons[1]!, "End");
    expect(document.activeElement).toBe(buttons[2]);
    await key(d, buttons[2]!, "ArrowRight");
    expect(document.activeElement).toBe(buttons[2]);
    await key(d, buttons[2]!, "Home");
    expect(document.activeElement).toBe(buttons[0]);
    buttons[0]!.blur();
    await d.settle();
    expect(c.querySelector(".prg-bar[data-on]")).toBeNull();
    expect(await violations(c)).toEqual([]);
  });

  it("with several series, a bar still chooses its row, and the legend stays words", async () => {
    const d = await show({ table, bars: bars({ y: ["v", "w"], labels: ["Sales", "Costs"] }) }, { rows });
    expect(button(d.el, "south: Sales 80, Costs 30")).toBeTruthy();
    expect(d.el.querySelector(".prg-legend button")).toBeNull();
    await press(d, plot(d.el), 600, 100);
    expect(picked(d.el)).toEqual(["east"]);
    expect(d.el.querySelectorAll(".prg-bar[data-picked]")).toHaveLength(2);
  });

  it("a finger that lets a bar go takes its reading with it", async () => {
    const d = await show({ table, bars: bars() }, { rows });
    await press(d, plot(d.el), 320, 100, { pointerType: "touch" });
    expect(picked(d.el)).toEqual(["south"]);
    expect(plot(d.el).hasAttribute("data-pointed")).toBe(true);
    await press(d, plot(d.el), 320, 100, { pointerType: "touch" });
    expect(picked(d.el)).toEqual([]);
    expect(plot(d.el).hasAttribute("data-pointed")).toBe(false);
  });

  it("bars that share a name, or have none, only follow", async () => {
    const twins = [{ id: "north", v: 1 }, { id: "north", v: 2 }, { id: null, v: 3 }, { id: "south", v: 4 }];
    const d = await show({ table, bars: bars() }, { rows: twins });
    const chart = d.el.querySelector(".prg-chart")!;
    expect([...chart.querySelectorAll("button")].map((b) => b.getAttribute("aria-label"))).toEqual(["south: 4"]);
    await press(d, plot(d.el), 80, 100);
    await press(d, plot(d.el), 400, 100);
    expect(chart.hasAttribute("data-picking")).toBe(false);
    [...d.el.querySelectorAll<HTMLButtonElement>(".prg-table button")].find((b) => read(b) === "north")!.click();
    await d.settle();
    expect(chart.querySelectorAll(".prg-bar[data-picked]")).toHaveLength(2);
  });
});

describe("lines", () => {
  it("a press near a line chooses it, by where it runs between its points", async () => {
    const d = await show({ line: line() }, { months });
    const on = () => has(d.el, ".prg-line", "data-picked");
    const [a, b] = [...d.el.querySelectorAll(".prg-line path")].map((p) => p.getAttribute("d")!.slice(1).split("L").map((q) => q.split(",").map(Number)));
    const x = (a![0]![0]! + a![1]![0]!) / 2;
    await press(d, plot(d.el), x, (b![0]![1]! + b![1]![1]!) / 2);
    expect(on()).toEqual([false, true]);
    await press(d, plot(d.el), x, a![0]![1]! + 10);
    expect(on()).toEqual([true, false]);
    // Empty plot is not a line.
    await press(d, plot(d.el), b![2]![0]! - 4, (a![0]![1]! + b![0]![1]!) / 2);
    expect(on()).toEqual([true, false]);
  });

  it("where two lines run together a press chooses neither, and the legend still does", async () => {
    const d = await show({ line: line() }, { months: months.map((r) => ({ ...r, south: r.north })) });
    const [, y] = d.el.querySelector(".prg-line path")!.getAttribute("d")!.slice(1).split("L")[0]!.split(",").map(Number);
    await press(d, plot(d.el), 300, y!);
    expect(d.el.querySelector("[data-picking]")).toBeNull();
    const name = button(d.el, "South shop");
    expect(name.getAttribute("aria-pressed")).toBe("false");
    name.click();
    await d.settle();
    expect(name.getAttribute("aria-pressed")).toBe("true");
    expect(has(d.el, ".prg-legend li", "data-picked")).toEqual([false, true]);
    name.click();
    await d.settle();
    expect(d.el.querySelector("[data-picking]")).toBeNull();
    expect(await violations(d.el)).toEqual([]);
  });

  it("a line on its own has no legend, so its button lies over the plot", async () => {
    const d = await show({ line: line({ y: ["north"], labels: ["North shop"] }) }, { months });
    expect(d.el.querySelector(".prg-picks")!.getAttribute("role")).toBe("group");
    button(d.el, "North shop").click();
    await d.settle();
    expect(button(d.el, "North shop").getAttribute("aria-pressed")).toBe("true");
    expect(d.el.querySelector(".prg-line[data-picked]")).not.toBeNull();
    expect(await violations(d.el)).toEqual([]);
  });
});

it("a slice and its legend entry choose the same row", async () => {
  const d = await show({ table, donut: donut() }, { rows });
  await press(d, d.el.querySelectorAll(".prg-slice")[1]!, 0, 0);
  expect(picked(d.el)).toEqual(["south"]);
  const name = [...d.el.querySelectorAll<HTMLButtonElement>(".prg-parts button")].find((b) => read(b) === "south")!;
  expect(name.getAttribute("aria-pressed")).toBe("true");
  name.click();
  await d.settle();
  expect(picked(d.el)).toEqual([]);
  await press(d, d.el.querySelector(".prg-donut-total")!, 0, 0);
  expect(picked(d.el)).toEqual([]);
  expect(await violations(d.el)).toEqual([]);
});

it("without a selectKey a chart has nothing to press", async () => {
  const plain = ({ type, props }: { type: string; props: object }) => ({ type, props: Object.fromEntries(Object.entries(props).filter(([k]) => k !== "selectKey")) });
  const d = await show({ a: plain(bars()), b: plain(line()), d: plain(donut()) }, { rows, months });
  expect(d.el.querySelectorAll(".prg-chart")).toHaveLength(3);
  expect(d.el.querySelector(".prg-chart button, .prg-picks")).toBeNull();
  await press(d, plot(d.el), 320, 100);
  expect(d.el.querySelector("[data-picking]")).toBeNull();
});

it("the scale holds still while a slider is held, and settles when it is let go", async () => {
  const slider = { type: "Slider", props: { label: "Seats", stateKey: "seats", min: 0, max: 100, defaultValue: 100 } };
  const chart = { type: "LineChart", props: { title: "Cost", data: { path: "/plans", pipe: [{ filter: { field: "seats", lte: { state: "seats" } } }] }, x: "seats", y: ["cost"] } };
  const d = await show({ slider, chart }, { plans: Array.from({ length: 11 }, (_, i) => ({ seats: i * 10, cost: i * 10 })) });
  const scale = () => reads(d.el, ".prg-axes g.prg-tick > text").join(" ");
  const full = scale();
  expect(full).not.toBe("");
  const input = labelled(d.el, "Seats");
  const pointer = (type: string, on: EventTarget) => on.dispatchEvent(Object.assign(new MouseEvent(type, { bubbles: true, button: 0 }), { pointerId: 1, pointerType: "mouse" }));
  pointer("pointerdown", input);
  enter(input, "70");
  await d.settle();
  expect(scale()).toBe(full);
  pointer("pointerup", window);
  await d.settle();
  expect(scale()).not.toBe(full);
});
