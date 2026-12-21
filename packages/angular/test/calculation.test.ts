/** Linked calculations and a shared selection: figures worked out in the open, and a pick that a table makes and charts follow. */
import { TestBed } from "@angular/core/testing";
import { createEngineStore } from "@parergon/core";
import axe from "axe-core";
import { ParergonMessage, standardRegistry } from "../src/public-api";

type N = { id: string; type: string; props?: object; children?: string[] };
const message = (nodes: N[], data?: unknown) => ({
  id: "m",
  status: "complete",
  parts: [{ type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: nodes[0]!.id, nodes: Object.fromEntries(nodes.map((n) => [n.id, { props: {}, ...n }])) } }],
  ...(data === undefined ? {} : { data }),
});
async function show(nodes: N[], data?: unknown) {
  const f = TestBed.createComponent(ParergonMessage);
  f.componentRef.setInput("message", message(nodes));
  if (data !== undefined) f.componentRef.setInput("data", data);
  await f.whenStable();
  return f;
}
const read = (el: Element | null) => el?.textContent?.replace(/\s+/g, " ").trim();
const trip = (how = "multiply", second: object = { path: "/rate" }): N => ({
  id: "total",
  type: "Calculation",
  props: { label: "Trip total", stateKey: "total", how, unit: "JPY", note: "Before flights", terms: [{ label: "Days", value: { path: "/days" } }, { label: "Daily budget", value: second, unit: "JPY" }] },
});

it("shows the result large, the working beneath it, and says it politely", async () => {
  const f = await show([trip()], { days: 9, rate: 15000 });
  const c: HTMLElement = f.nativeElement;
  expect(read(c.querySelector(".prg-calculation .prg-section-title"))).toBe("Trip total");
  expect(read(c.querySelector(".prg-calculation-said"))).toBe("¥135,000");
  expect(read(c.querySelector(".prg-calculation-from"))).toBe("Days 9× times Daily budget ¥15,000= equals ¥135,000");
  expect(read(c.querySelector(".prg-calculation .prg-x-note"))).toBe("Before flights");
  expect(read(c.querySelector(".prg-calculation [role=status]"))).toBe("Trip total: ¥135,000");
  const result = await axe.run(c, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
  expect(result.violations).toEqual([]);
});

it("says which term stopped it and why", async () => {
  let f = await show([trip("divide")], { days: 9, rate: 0 });
  expect(read(f.nativeElement.querySelector(".prg-calculation .prg-value-state"))).toBe("Daily budget is zero, so this cannot be divided");
  expect(f.nativeElement.querySelector(".prg-calculation-said")).toBeNull();
  f = await show([trip()], { days: 9 });
  expect(read(f.nativeElement.querySelector(".prg-calculation .prg-value-state"))).toBe("Daily budget: not available");
  expect(read(f.nativeElement.querySelector(".prg-calculation-from"))).toBe("Days 9× times Daily budget —");
});

it("works out a chain, and the least of its terms", async () => {
  const f = await show(
    [
      { id: "root", type: "Stack", children: ["total", "each", "cap"] },
      trip(),
      { id: "each", type: "Calculation", props: { label: "Each", stateKey: "each", how: "divide", unit: "JPY", terms: [{ label: "Trip total", value: { state: "total" } }, { label: "People", value: { path: "/people" } }] } },
      { id: "cap", type: "Calculation", props: { label: "Spend", stateKey: "cap", how: "min", unit: "JPY", terms: [{ label: "Each", value: { state: "each" } }, { label: "Allowance", value: { path: "/allowance" } }] } },
    ],
    { days: 9, rate: 15000, people: 3, allowance: 40000 },
  );
  expect([...f.nativeElement.querySelectorAll(".prg-calculation-said")].map(read)).toEqual(["¥135,000", "¥45,000", "¥40,000"]);
  expect(read(f.nativeElement.querySelectorAll(".prg-calculation-from")[2])).toBe("The least of Each ¥45,000, and Allowance ¥40,000= equals ¥40,000");
});

it("works out again when the state it reads changes", async () => {
  const store = createEngineStore({ registry: standardRegistry });
  const nodes = [{ id: "total", type: "Calculation", props: { label: "Trip total", stateKey: "total", how: "multiply", unit: "JPY", terms: [{ label: "Days", value: { state: "days" } }, { label: "Daily budget", value: { path: "/rate" } }] } }];
  const r = store.resync(message(nodes, { rate: 15000 }), {});
  expect(r.diagnostics).toEqual([]);
  const f = TestBed.createComponent(ParergonMessage);
  f.componentRef.setInput("store", store);
  f.componentRef.setInput("messageId", "m");
  await f.whenStable();
  const c: HTMLElement = f.nativeElement;
  expect(read(c.querySelector(".prg-value-state"))).toBe("Days: not available");
  store.setLocalState("m", "s", "days", 4);
  await f.whenStable();
  expect(read(c.querySelector(".prg-calculation-said"))).toBe("¥60,000");
  expect(read(c.querySelector("[role=status]"))).toBe("Trip total: ¥60,000");
});

const stores = [
  { store: "North", revenue: 1920 },
  { store: "South", revenue: 640 },
];
const picking = (defaultSelected?: string): N[] => [
  { id: "root", type: "Stack", children: ["a", "b", "line", "donut"] },
  { id: "a", type: "Table", props: { caption: "Stores", rows: { path: "/rows" }, rowKey: "store", selectKey: "store", ...(defaultSelected ? { defaultSelected } : {}), columns: [{ key: "store", label: "Store" }, { key: "revenue", label: "Revenue", unit: "USD" }] } },
  { id: "b", type: "BarChart", props: { title: "Revenue", data: { path: "/rows" }, x: "store", y: ["revenue"], unit: "USD", selectKey: "store" } },
  { id: "line", type: "LineChart", props: { title: "Lines", data: { path: "/months" }, x: "m", y: ["North", "South"], selectKey: "store" } },
  { id: "donut", type: "DonutChart", props: { title: "Mix", data: { path: "/rows" }, label: "store", value: "revenue", selectKey: "store" } },
];
const data = { rows: stores, months: [{ m: "2026-01", North: 1, South: 2 }, { m: "2026-02", North: 3, South: 1 }] };

it("a table picks a row and the charts with the same key mark it; a second click lets go", async () => {
  const f = await show(picking(), data);
  const c: HTMLElement = f.nativeElement;
  const buttons = [...c.querySelectorAll<HTMLButtonElement>("th[scope=row] > button.prg-pick")];
  expect(buttons.map(read)).toEqual(["North", "South"]);
  expect(buttons.map((b) => b.getAttribute("aria-pressed"))).toEqual(["false", "false"]);
  expect(c.querySelector("[data-picking], [data-picked]")).toBeNull();

  buttons[1]!.click();
  await f.whenStable();
  expect(buttons[1]!.getAttribute("aria-pressed")).toBe("true");
  expect(read(c.querySelector("tr[data-picked] th"))).toBe("South");
  expect(c.querySelectorAll(".prg-chart[data-picking]")).toHaveLength(3);
  expect([...c.querySelectorAll("rect.prg-bar")].map((r) => r.hasAttribute("data-picked"))).toEqual([false, true]);
  expect([...c.querySelectorAll(".prg-line")].map((g) => g.hasAttribute("data-picked"))).toEqual([false, true]);
  expect([...c.querySelectorAll(".prg-slice")].map((s) => s.hasAttribute("data-picked"))).toEqual([false, true]);
  expect([...c.querySelectorAll(".prg-parts li")].map((s) => s.hasAttribute("data-picked"))).toEqual([false, true]);

  buttons[1]!.click();
  await f.whenStable();
  expect(buttons[1]!.getAttribute("aria-pressed")).toBe("false");
  expect(c.querySelector("[data-picking], [data-picked]")).toBeNull();
});

it("two tables with one key share the pick, and defaultSelected starts it", async () => {
  const nodes = picking("North");
  nodes[0]!.children = ["a", "a2", "b"];
  nodes.push({ id: "a2", type: "Table", props: { ...(nodes[1]!.props as object), caption: "Again" } });
  const f = await show(nodes, data);
  const c: HTMLElement = f.nativeElement;
  expect([...c.querySelectorAll("tr[data-picked] th")].map(read)).toEqual(["North", "North"]);
  expect([...c.querySelectorAll("rect.prg-bar")].map((r) => r.hasAttribute("data-picked"))).toEqual([true, false]);
  (c.querySelectorAll<HTMLButtonElement>("button.prg-pick")[3]!).click();
  await f.whenStable();
  expect([...c.querySelectorAll("tr[data-picked] th")].map(read)).toEqual(["South", "South"]);
});

it("a table without a selectKey keeps plain row headers", async () => {
  const nodes = picking();
  nodes[0]!.children = ["a"];
  delete (nodes[1]!.props as Record<string, unknown>)["selectKey"];
  const f = await show(nodes, data);
  expect(f.nativeElement.querySelector("button.prg-pick")).toBeNull();
  expect(read(f.nativeElement.querySelector("tbody th"))).toBe("North");
});
