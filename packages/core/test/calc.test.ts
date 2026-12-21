import { describe, expect, it } from "vitest";
import { calculate, computeFrame, createRegistry, DEFAULT_LIMITS, validateSurface, type Message, type Surface } from "../src/index.js";
import { standardDefinitions } from "../src/catalog/index.js";

type N = { readonly type: string; readonly props: object };
const surface = (nodes: Record<string, N>): Surface =>
  ({ id: "s", revision: 0, rootId: "root", nodes: { root: { id: "root", type: "Stack", props: {}, children: Object.keys(nodes) }, ...Object.fromEntries(Object.entries(nodes).map(([id, n]) => [id, { id, ...n }])) } }) as unknown as Surface;
const message = (s: Surface, data: unknown = {}): Message => ({ id: "m", status: "complete", stream: "ended", parts: [{ type: "surface", id: "s", surface: s }], data, dataRevision: 1, annotations: {} }) as unknown as Message;
const calc = (stateKey: string, how: string, ...values: object[]): N => ({ type: "Calculation", props: { label: stateKey, stateKey, how, terms: values.map((value, i) => ({ label: `t${i}`, value })) } });
const slider = (stateKey: string, defaultValue: number): N => ({ type: "Slider", props: { label: stateKey, min: 0, max: 100, stateKey, defaultValue } });
const frame = (nodes: Record<string, N>, state?: object, data?: unknown) => {
  const s = surface(nodes);
  return computeFrame(message(s, data), s, { state: state as never });
};

describe("calculate", () => {
  it.each([
    ["add", [1, 2, 3], 6],
    ["subtract", [10, 4, 1], 5],
    ["multiply", [9, 15000], 135000],
    ["divide", [135000, 9], 15000],
    ["min", [3, -1, 2], -1],
    ["max", [3, -1, 2], 3],
    ["add", [0.1, 0.2], 0.3],
    ["multiply", [true, 40], 40],
    ["multiply", [false, 40], 0],
  ] as const)("%s %j is %s", (how, values, value) => expect(calculate(how, values)).toEqual({ ok: true, value }));

  it("says which term stopped it and why, and never divides by zero", () => {
    expect(calculate("divide", [1, 0])).toEqual({ ok: false, term: 1, reason: "zero" });
    expect(calculate("divide", [0, 2])).toEqual({ ok: true, value: 0 });
    expect(calculate("add", [1, undefined])).toEqual({ ok: false, term: 1, reason: "missing" });
    expect(calculate("add", [1, null])).toEqual({ ok: false, term: 1, reason: "missing" });
    expect(calculate("add", ["4", 1])).toEqual({ ok: false, term: 0, reason: "not-a-number" });
    expect(calculate("multiply", [1e300, 1e300])).toEqual({ ok: false, term: 1, reason: "too-large" });
  });
});

describe("linked calculations", () => {
  it("works a result out from controls and puts it in state", () => {
    const f = frame({ days: slider("days", 5), daily: slider("daily", 15000), total: calc("total", "multiply", { state: "days" }, { state: "daily" }) });
    expect(f.state["total"]).toBe(75000);
  });

  it("moves with the reader's change, and so does every calculation that reads it", () => {
    const nodes = {
      // Declared before what it reads: the order of nodes does not matter, only what reads what.
      withHotel: calc("withHotel", "add", { state: "total" }, { state: "hotel" }),
      hotel: calc("hotel", "multiply", { state: "stay" }, { path: "/hotel/rate" }),
      total: calc("total", "multiply", { state: "days" }, { state: "daily" }),
      days: slider("days", 5),
      daily: slider("daily", 15000),
      stay: { type: "Switch", props: { label: "Hotel", stateKey: "stay", defaultValue: false } },
    };
    const data = { hotel: { rate: 60000 } };
    expect(frame(nodes, {}, data).state).toMatchObject({ total: 75000, hotel: 0, withHotel: 75000 });
    expect(frame(nodes, { days: 9, stay: true }, data).state).toMatchObject({ total: 135000, hotel: 60000, withHotel: 195000 });
  });

  it("reads host data through a pipe", () => {
    const f = frame({ sum: calc("sum", "divide", { path: "/rows", pipe: [{ sum: "v" }] }, { path: "/rows", pipe: [{ count: true }] }) }, {}, { rows: [{ v: 2 }, { v: 4 }] });
    expect(f.state["sum"]).toBe(3);
  });

  it("leaves a result out when a term is missing, rather than counting it as nothing", () => {
    const f = frame({ total: calc("total", "add", { state: "days" }, { path: "/nope" }) }, { days: 3 });
    expect(f.state["total"]).toBeUndefined();
    expect(f.nodes["total"]!.status).toBe("ok");
  });

  it("blanks a loop, and only the loop", () => {
    const f = frame({ a: calc("a", "add", { state: "b" }, { state: "x" }), b: calc("b", "add", { state: "a" }, { state: "x" }), c: calc("c", "add", { state: "x" }, { state: "x" }) }, { x: 2 });
    expect(f.nodes["a"]!.status).toBe("degraded");
    expect(f.nodes["b"]!.status).toBe("degraded");
    expect(f.diagnostics.filter((d) => d.code === "calc.cycle").map((d) => d.nodeId)).toEqual(["a", "b"]);
    expect(f.state).toMatchObject({ c: 4, a: undefined, b: undefined });
  });

  it("lets one calculation own a key", () => {
    const f = frame({ a: calc("k", "add", { state: "x" }, { state: "x" }), b: calc("k", "multiply", { state: "x" }, { state: "x" }) }, { x: 3 });
    expect(f.state["k"]).toBe(6);
    expect(f.nodes["b"]!.status).toBe("degraded");
    expect(f.diagnostics.map((d) => d.code)).toContain("calc.duplicate-key");
  });

  it("starts a shared selection from defaultSelected, and lets a filter follow it", () => {
    const data = { stocks: [{ t: "NVDA", r: -18.6 }, { t: "AMD", r: 155.1 }] };
    const nodes = {
      table: { type: "Table", props: { caption: "Stocks", rows: { path: "/stocks" }, columns: [{ key: "t", label: "Ticker" }], rowKey: "t", selectKey: "pick", defaultSelected: "AMD" } },
      one: { type: "Kpi", props: { label: "1Y", value: { path: "/stocks", pipe: [{ filter: { field: "t", eq: { state: "pick" } } }, { sum: "r" }] } } },
    };
    expect(frame(nodes, {}, data).nodes["one"]!.props["value"]).toBe(155.1);
    expect(frame(nodes, { pick: "NVDA" }, data).nodes["one"]!.props["value"]).toBe(-18.6);
  });
});

it("starts a selection from whichever component gives the first value, wherever it sits", () => {
  const nodes = {
    a: { type: "BarChart", props: { title: "R", data: { path: "/r" }, x: "t", y: ["v"], selectKey: "pick" } },
    b: { type: "Table", props: { caption: "T", rows: { path: "/r" }, columns: [], rowKey: "t", selectKey: "pick", defaultSelected: "AMD" } },
  };
  expect(frame(nodes, {}, { r: [] }).state["pick"]).toBe("AMD");
});

describe("what a calculation may hold", () => {
  const registry = createRegistry(Object.values(standardDefinitions));
  const check = (n: N) => validateSurface(surface({ c: n }), { limits: DEFAULT_LIMITS, registry, allowStaged: false });

  it("takes data and state", () => expect(check(calc("k", "multiply", { state: "a" }, { path: "/b" })).ok).toBe(true));

  it("refuses a number the model typed: every figure in it comes from data or from the reader", () => {
    const result = check({ type: "Calculation", props: { label: "k", stateKey: "k", how: "multiply", terms: [{ label: "a", value: { state: "a" } }, { label: "fudge", value: 1.2 }] } });
    expect(result.diagnostics.map((d) => d.code)).toEqual(["binding.required"]);
  });

  it("refuses one term, nine terms, and a sum of different units", () => {
    expect(check(calc("k", "add", { state: "a" })).ok).toBe(false);
    expect(check(calc("k", "add", ...Array.from({ length: 9 }, () => ({ state: "a" })))).ok).toBe(false);
    const mixed = check({ type: "Calculation", props: { label: "k", stateKey: "k", how: "add", terms: [{ label: "a", value: { state: "a" }, unit: "JPY" }, { label: "b", value: { state: "b" }, unit: "USD" }] } });
    expect(mixed.diagnostics[0]!.message).toMatch(/share a unit/);
    const product = check({ type: "Calculation", props: { label: "k", stateKey: "k", how: "multiply", terms: [{ label: "a", value: { state: "a" }, unit: "days" }, { label: "b", value: { state: "b" }, unit: "JPY" }] } });
    expect(product.ok).toBe(true);
  });

  it("refuses an operation that is not on the list", () => expect(check(calc("k", "pow", { state: "a" }, { state: "b" })).ok).toBe(false));
});
