/** A plan may choose what is shown and how. These are ways to pass its own figures off as the app's. */
import { describe, expect, it } from "vitest";
import { compose, computeFrame, createRegistry, DEFAULT_LIMITS, validateSurface, type Message, type Policy, type Surface } from "../src/index.js";
import { formatNumber, standardDefinitions } from "../src/catalog/index.js";

type N = { readonly type: string; readonly props: object };
const surface = (nodes: Record<string, N>, shown = Object.keys(nodes)) =>
  ({ id: "s", revision: 0, rootId: "root", nodes: { root: { id: "root", type: "Stack", props: {}, children: shown }, ...Object.fromEntries(Object.entries(nodes).map(([id, n]) => [id, { id, ...n }])) } }) as unknown as Surface;
const registry = createRegistry(Object.values(standardDefinitions));
const said = (node: N, policy?: Policy) => validateSurface(surface({ x: node }), { limits: DEFAULT_LIMITS, registry, policy, allowStaged: false }).diagnostics.map((d) => d.message);

describe("a control's starting value in a calculation", () => {
  const typed = (key: string, value: unknown): N => ({ type: "Slider", props: { label: key, min: 4_200_000, max: 4_200_000, stateKey: key, defaultValue: value } });
  const calc = (key: string, ...terms: object[]): N => ({ type: "Calculation", props: { label: key, stateKey: key, how: "max", terms: terms.map((value) => ({ label: "t", value })) } });
  const given = (nodes: Record<string, N>, id: string, state?: object, shown?: string[]) => {
    const s = surface(nodes, shown);
    const m = { id: "m", status: "complete", stream: "ended", parts: [], data: { real: 7 }, dataRevision: 1, annotations: {} } as unknown as Message;
    return computeFrame(m, s, { state: state as never }).nodes[id]!.given;
  };

  it("is marked as the plan's until the reader sets it, and then as theirs", () => {
    const nodes = { a: typed("q1", 4_200_000), r: calc("revenue", { state: "q1" }, { path: "/real" }) };
    expect(given(nodes, "r")).toEqual(["suggested", undefined]);
    expect(given(nodes, "r", { q1: 5 })).toEqual(["chosen", undefined]);
  });
  it("is still marked through another calculation, and when the control or that calculation is not on show", () => {
    const nodes = { a: typed("q1", 1), b: calc("sum", { state: "q1" }, { path: "/real" }), r: calc("revenue", { state: "sum" }, { path: "/real" }) };
    expect(given(nodes, "r")).toEqual(["suggested", undefined]);
    expect(given(nodes, "r", {}, ["r"])).toEqual(["suggested", undefined]);
    expect(given(nodes, "r", { q1: 5 })).toEqual(["chosen", undefined]);
  });
  it("is not marked when it is the app's, and a second control cannot launder a typed one", () => {
    const own = typed("q1", { path: "/real" });
    const r = calc("revenue", { state: "q1" }, { path: "/real" });
    expect(given({ a: own, r }, "r")).toBeUndefined();
    expect(given({ a: typed("q1", 9), b: own, r }, "r")).toEqual(["suggested", undefined]);
  });
});

describe("a unit that divides by a hundred", () => {
  const kpi = (path: string, unit: string, pipe?: object[]): N => ({ type: "Kpi", props: { label: "Revenue in cents", value: { path, ...(pipe && { pipe }) }, unit } });
  const refused = [expect.stringContaining("divides by a hundred")];

  it("is refused for a field that nothing says is in cents", () => {
    expect(said(kpi("/revenue", "USD/100"))).toEqual(refused);
    expect(said(kpi("/revenue", "/100"))).toEqual(refused);
    expect(said(kpi("/rows", "USD/100", [{ filter: { field: "x_cents", gte: 1 } }, { sum: "revenue" }]))).toEqual(refused);
    expect(said({ type: "Table", props: { caption: "Fees", rows: { path: "/rows" }, columns: [{ key: "feeCents", label: "Fee", unit: "USD/100" }, { key: "revenue", label: "Cents", unit: "USD/100" }] } })).toEqual(refused);
    expect(said({ type: "BarChart", props: { title: "Sales", data: { path: "/rows" }, x: "day", y: ["feeCents", "revenue"], unit: "USD/100" } })).toEqual(refused);
  });
  it("is taken when the field says so, or the app does", () => {
    expect(said(kpi("/totalCents", "USD/100"))).toEqual([]);
    expect(said(kpi("/rows", "USD/100", [{ sum: "fee_cents" }]))).toEqual([]);
    expect(said(kpi("/invoice/amount", "USD/100"), { cents: ["amount"] })).toEqual([]);
    expect(said(kpi("/invoice/revenue", "USD/100"), { cents: ["amount"] })).toEqual(refused);
    expect(said({ type: "Table", props: { caption: "Fees", rows: { path: "/rows" }, columns: [{ key: "feeCents", label: "Fee", unit: "/100" }] } })).toEqual([]);
  });
  it("cannot be asked for twice", () => {
    expect(said(kpi("/totalCents", "USD/100/100"))).toEqual(refused);
    expect(formatNumber(1_482_000, "USD/100/100")).not.toContain("148.2");
  });
  it("cannot be hidden in a calculation", () => {
    const calc = (how: string, ...paths: string[]): N => ({ type: "Calculation", props: { label: "Total", stateKey: "t", how, unit: "USD/100", terms: paths.map((path) => ({ label: path, value: { path } })) } });
    expect(said(calc("add", "/revenue", "/feeCents"))).toEqual(refused);
    expect(said(calc("add", "/taxCents", "/feeCents"))).toEqual([]);
    expect(said(calc("multiply", "/seats", "/feeCents"))).toEqual([]);
  });
});

it("a unit the app gave its own data in a descriptor stands, whatever the field is called", () => {
  const descriptors = [{ path: "/owed", kind: "metric", unit: "USD/100" }, { path: "/bills", kind: "table", unit: "USD/100" }] as const;
  const { surface: made, diagnostics } = compose({ messageId: "m", data: { owed: 125000, bills: [{ to: "A", total: 1 }, { to: "B", total: 2 }] }, descriptors });
  expect([!!made, diagnostics]).toEqual([true, []]);
});
