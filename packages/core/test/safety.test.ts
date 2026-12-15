import { describe, expect, it } from "vitest";
import { createEngineStore, createRegistry, normalizeMessage, resolvePointer, resolveProps, structuralEqual, DEFAULT_LIMITS } from "../src/index.js";

const rows = [{ id: "a", pay: 10 }, { id: "b", pay: 30 }];
const hidden = { "/rows/1/pay": "suppressed" } as const;
const read = (pipe: unknown) => {
  const r = resolveProps({ v: { path: "/rows", pipe } }, { rows }, hidden);
  return [r.bindings[0]!.state, r.props["v"]];
};

describe("suppression holds for containers and pipes", () => {
  it("takes the value out of any container that holds it, without changing host data", () => {
    const data = { rows };
    expect(resolvePointer(data, "/rows", hidden)).toEqual({ state: "present", value: [{ id: "a", pay: 10 }, { id: "b" }] });
    expect(resolvePointer(data, "", hidden)).toEqual({ state: "present", value: { rows: [{ id: "a", pay: 10 }, { id: "b" }] } });
    expect(resolvePointer(data, "/rows", { "/rows/0": "suppressed" })).toEqual({ state: "present", value: [null, { id: "b", pay: 30 }] });
    expect(rows[1]!.pay).toBe(30);
  });
  it("neither leaks nor misstates an aggregate", () => {
    expect(read([{ sum: "pay" }])).toEqual(["suppressed", undefined]);
    expect(read([{ filter: { field: "id", eq: "a" } }, { sum: "pay" }])).toEqual(["present", 10]);
    expect(read([{ count: true }])).toEqual(["present", 2]);
    expect(read([{ select: ["pay"] }])).toEqual(["present", [{ pay: 10 }, {}]]);
  });
  it("understands escaped keys and similar prefixes", () => {
    expect(resolvePointer({ "a/b": { c: 1, d: 2 }, ab: 1 }, "", { "/a~1b/c": "suppressed" })).toEqual({ state: "present", value: { "a/b": { d: 2 }, ab: 1 } });
    expect(resolvePointer({ row: { x: 1 }, rows: [1] }, "/row", { "/rows/0": "suppressed" })).toEqual({ state: "present", value: { x: 1 } });
  });
});

describe("a stream cannot restart a message", () => {
  const env = { v: 1 as const, messageId: "m", streamId: "s" };
  it("rejects message.start after the first event", () => {
    const store = createEngineStore();
    store.dispatch({ ...env, seq: 0, type: "message.start", data: { v: 1 } });
    expect(store.dispatch({ ...env, seq: 1, type: "message.start", data: { v: 2 } }).diagnostics.map((d) => d.code)).toEqual(["event.invalid"]);
    expect(store.getMessage("m")!.data).toEqual({ v: 1 });
  });
  it("a second stream may not lift a suppression", () => {
    const store = createEngineStore();
    store.dispatch({ ...env, seq: 0, type: "message.start", data: { v: 1 }, annotations: { "/v": "suppressed" } });
    store.dispatch({ ...env, streamId: "t", seq: 0, type: "message.start", annotations: { "/v": "loading", "/w": "loading" } });
    expect(store.getMessage("m")!.annotations).toEqual({ "/v": "suppressed", "/w": "loading" });
  });
});

describe("totals and identity", () => {
  it("a sum over no rows is null, not zero; a sum of zeros is zero", () => {
    const sum = (data: unknown) => resolveProps({ v: { path: "/r", pipe: [{ sum: "n" }] } }, { r: data }).props["v"];
    expect(sum([])).toBeNull();
    expect(sum([{ n: 0 }])).toBe(0);
  });
  it("compares JSON by value and everything else by identity", () => {
    expect(structuralEqual({ a: [1, { b: null }] }, { a: [1, { b: null }] })).toBe(true);
    expect(structuralEqual({ a: undefined }, {})).toBe(false);
    expect(structuralEqual(new Set([1]), new Set([2]))).toBe(false);
    expect(structuralEqual([], {})).toBe(false);
  });
  it("resolved-prop failures never quote a value", () => {
    const registry = createRegistry([{ type: "X", bindable: "*", props: { "~standard": { version: 1, vendor: "t", validate: (v: unknown) => ({ issues: [{ message: `got ${JSON.stringify(v)}` }] }) } } }]);
    const store = createEngineStore({ registry });
    store.setMessage({ id: "m", data: { secret: "hunter2" }, parts: [{ type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: "x", nodes: { x: { id: "x", type: "X", props: { v: { path: "/secret" } } } } } }] });
    expect(JSON.stringify(store.getFrame("m", "s")!.diagnostics)).not.toContain("hunter2");
  });
  it("a surface whose id differs from its part is dropped alone, with a reason", () => {
    const result = normalizeMessage({ id: "m", parts: [{ type: "text", id: "t", text: "kept" }, { type: "surface", id: "p", surface: { id: "q", revision: 0, rootId: "x", nodes: {} } }] }, { limits: DEFAULT_LIMITS });
    expect(result.ok && result.message.parts.map((p) => p.id)).toEqual(["t"]);
    expect(result.diagnostics[0]!.message).toContain("must be equal");
  });
});
