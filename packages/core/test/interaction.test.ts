import { describe, expect, it } from "vitest";
import { applyPipe, checkPipe, createEngineStore, createRegistry, type PipeOp } from "../src/index.js";

const sales = [
  { period: "Q1", region: "N", revenue: 10 },
  { period: "Q1", region: "S", revenue: 0 },
  { period: "Q2", region: "N", revenue: 30 },
  { period: "Q2", region: "S", revenue: 5 },
];

describe("operator pipeline (G9)", () => {
  it("filters, sorts, limits, selects and aggregates deterministically", () => {
    const pipe: PipeOp[] = [{ filter: { field: "period", eq: "Q2" } }, { sort: { field: "revenue", dir: "desc" } }, { limit: 1 }, { select: ["region"] }];
    expect(applyPipe(sales, pipe)).toEqual({ ok: true, value: [{ region: "N" }] });
    expect(applyPipe(sales, [{ sum: "revenue" }])).toEqual({ ok: true, value: 45 });
    expect(applyPipe(sales, [{ filter: { field: "period", eq: "Q1" } }, { avg: "revenue" }])).toEqual({ ok: true, value: 5 });
    expect(applyPipe(sales, [{ min: "revenue" }])).toEqual({ ok: true, value: 0 });
    expect(applyPipe([], [{ max: "revenue" }])).toEqual({ ok: true, value: null });
    expect(applyPipe(sales, [{ count: true }])).toEqual({ ok: true, value: 4 });
    expect(applyPipe(sales, [{ filter: { field: "revenue", gte: 5, lte: 10 } }, { count: true }])).toEqual({ ok: true, value: 2 });
    expect(applyPipe(sales, [{ filter: { field: "region", in: ["S"] } }, { sum: "revenue" }])).toEqual({ ok: true, value: 5 });
  });

  it("uses state operands and treats an unset state as no filter", () => {
    const pipe: PipeOp[] = [{ filter: { field: "period", eq: { state: "period" } } }, { sum: "revenue" }];
    expect(applyPipe(sales, pipe, { period: "Q1" })).toEqual({ ok: true, value: 10 });
    expect(applyPipe(sales, pipe, {})).toEqual({ ok: true, value: 45 });
  });

  it("rejects unknown operators, bad fields and oversized pipes", () => {
    expect(checkPipe([{ eval: "x" }])).toMatch(/unknown operator/);
    expect(checkPipe([{ sum: "__proto__" }])).toMatch(/valid field/);
    for (const field of ["", "a\nb", "a\u0000", "a\u202eb", "x".repeat(65)]) expect(checkPipe([{ sum: field }])).toMatch(/valid field/);
    for (const field of ["Fuel cost", "Umsätze", "売上", "a/b", "on-time %", "می\u200cخواهم"]) expect(applyPipe([{ [field]: 2 }, { [field]: 5 }], [{ sort: { field, dir: "desc" } }, { sum: field }])).toMatchObject({ ok: true, value: 7 });
    expect(checkPipe([{ filter: { field: "a", regex: ".*" } }])).toMatch(/unknown filter/);
    expect(checkPipe(Array.from({ length: 9 }, () => ({ limit: 1 })))).toMatch(/more than/);
    expect(applyPipe({ not: "array" }, [{ count: true }]).ok).toBe(false);
  });
});

describe("local interaction state (P07)", () => {
  const registry = createRegistry([
    { type: "Stack", children: "any" },
    { type: "Select", bindable: ["options", "defaultValue"] },
    { type: "Kpi", bindable: ["value"], requiresBinding: ["value"] },
  ]);
  const surface = {
    id: "dash",
    revision: 0,
    rootId: "root",
    nodes: {
      root: { id: "root", type: "Stack", props: {}, children: ["period", "total", "static"] },
      period: { id: "period", type: "Select", props: { label: "Period", stateKey: "period", defaultValue: "Q2", options: ["Q1", "Q2"] } },
      total: { id: "total", type: "Kpi", props: { label: "Revenue", value: { path: "/sales", pipe: [{ filter: { field: "period", eq: { state: "period" } } }, { sum: "revenue" }] } } },
      static: { id: "static", type: "Kpi", props: { label: "All time", value: { path: "/sales", pipe: [{ sum: "revenue" }] } } },
    },
  };

  it("drives every related visual from one filter and survives appends", () => {
    const store = createEngineStore({ registry });
    store.dispatch([
      { v: 1, type: "message.start", messageId: "m", streamId: "s", seq: 0, data: { sales } },
      { v: 1, type: "surface.snapshot", messageId: "m", streamId: "s", seq: 1, surface },
    ]);
    expect(store.getFrame("m", "dash")!.nodes["total"]!.props["value"]).toBe(35);
    store.setLocalState("m", "dash", "period", "Q1");
    const filtered = store.getFrame("m", "dash")!;
    expect(filtered.nodes["total"]!.props["value"]).toBe(10);
    expect(filtered.state).toEqual({ period: "Q1" });

    // Append: more text arrives; local state is preserved.
    store.dispatch({ v: 1, type: "text.delta", messageId: "m", streamId: "s", seq: 2, partId: "t", delta: "More analysis…" });
    expect(store.getFrame("m", "dash")!.nodes["total"]!.props["value"]).toBe(10);
    expect(store.getLocalState("m", "dash")).toEqual({ period: "Q1" });

    // Message identity change resets state.
    store.setMessage({ id: "m", status: "complete", parts: [{ type: "surface", id: "dash", surface }], data: { sales } });
    expect(store.getLocalState("m", "dash")).toEqual({});
    expect(store.getFrame("m", "dash")!.nodes["total"]!.props["value"]).toBe(35);
  });

  it("rejects invalid state keys and values", () => {
    const store = createEngineStore({ registry });
    expect(store.setLocalState("m", "dash", "__proto__", 1).diagnostics[0]?.code).toBe("host.invalid");
    expect(store.setLocalState("m", "dash", "ok", Number.NaN as never).diagnostics[0]?.code).toBe("host.invalid");
  });

  it("rejects invalid pipes at commit", () => {
    const store = createEngineStore({ registry });
    const bad = { ...surface, nodes: { ...surface.nodes, total: { id: "total", type: "Kpi", props: { value: { path: "/sales", pipe: [{ eval: "1" }] } } } } };
    const r = store.dispatch({ v: 1, type: "surface.snapshot", messageId: "m", streamId: "s", seq: 0, surface: bad });
    expect(r.diagnostics.map((d) => d.code)).toContain("binding.invalid-pointer");
  });
});
