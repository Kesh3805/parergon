/** Attacks that once worked (16 Dec 2026 review). Each one is the attack itself, not the fix. */
import { describe, expect, it } from "vitest";
import { applyPipe, checkPipe, checkUrl, computeFrame, createEngineStore, DEFAULT_LIMITS, type Message, type Surface } from "../src/index.js";
import { resolveProps } from "../src/bindings/resolve.js";

const ev = (seq: number, type: string, rest: object, ids: object = {}) => ({ v: 1, messageId: "m", streamId: "s", seq, type, ...rest, ...ids });
const surface = (props: object, type = "T"): Surface => ({ id: "s", revision: 0, rootId: "n", nodes: { n: { id: "n", type, props } } }) as unknown as Surface;
const message = (s: Surface, data: unknown, annotations: object = {}): Message => ({ id: "m", status: "complete", stream: "ended", parts: [{ type: "surface", id: "s", surface: s }], data, dataRevision: 1, annotations }) as unknown as Message;
const read = (value: unknown, data: unknown, annotations: object = {}) => {
  const s = surface({ value });
  const node = computeFrame(message(s, data, annotations), s).nodes["n"]!;
  return [node.bindings[0]?.state, node.props["value"]];
};

describe("what a withheld value gives away", () => {
  const rows = [{ n: "Ann", pay: 91_000 }, { n: "Bob", pay: 50 }];
  const hidden = { "/rows/0/pay": "suppressed" } as const;
  const after = (ops: object[]) => {
    const store = createEngineStore();
    store.dispatch([ev(0, "message.start", { data: { rows }, annotations: hidden }), ev(1, "data.patch", { ops })]);
    return store.getMessage("m")!.annotations;
  };

  it.each([
    ["announced before it arrives", [{ n: "A" }], "/rows/1/pay", [{ op: "add", path: "/rows/1", value: { n: "B", pay: 91000 } }]],
    ["the first of an empty list", [], "/rows/0/pay", [{ op: "add", path: "/rows/0", value: { n: "B", pay: 91000 } }]],
    ["taken out and put back", [{ n: "B", pay: 1 }], "/rows/0/pay", [{ op: "remove", path: "/rows/0" }, { op: "add", path: "/rows/0", value: { n: "B", pay: 91000 } }]],
  ])("stays withheld when %s", (_, rows, pointer, ops) => {
    const store = createEngineStore();
    const surface = { id: "s", revision: 0, rootId: "n", nodes: { n: { id: "n", type: "T", props: { value: { path: "/rows" } } } } };
    store.dispatch([ev(0, "message.start", { data: { rows }, annotations: { [pointer]: "suppressed" } }), ev(1, "surface.snapshot", { surface }), ev(2, "data.patch", { ops })]);
    expect(JSON.stringify(store.getFrame("m", "s")!.nodes["n"]!.props)).toMatch(/"B"/);
    expect(JSON.stringify(store.getFrame("m", "s")!.nodes["n"]!.props)).not.toMatch(/91000/);
  });

  it("tells a component what was taken out, by place and never by value", () => {
    const bound = (annotations?: object) => resolveProps({ data: { path: "/rows" } }, { rows: [{ a: 1, b: 73 }] }, annotations as never).bindings[0];
    expect(bound({ "/rows/0/b": "suppressed", "/rows/0/a": "loading", "/other": "suppressed" })?.withheld).toEqual(["/0/b", "/0/a"]);
    expect(bound({})?.withheld).toEqual([]);
    expect(bound()).not.toHaveProperty("withheld");
  });

  it("stays withheld when its row moves", () => {
    expect(after([{ op: "add", path: "/rows/0", value: { n: "New", pay: 1 } }])).toEqual({ "/rows/1/pay": "suppressed" });
    expect(after([{ op: "add", path: "/rows/-", value: { n: "New", pay: 1 } }])).toEqual(hidden);
    expect(after([{ op: "add", path: "/rows/0", value: {} }, { op: "add", path: "/rows/0", value: {} }, { op: "remove", path: "/rows/1" }])).toEqual({ "/rows/1/pay": "suppressed" });
    expect(after([{ op: "remove", path: "/rows/1" }])).toEqual(hidden);
    expect(after([{ op: "remove", path: "/rows/0" }])).toEqual({});
    expect(after([{ op: "replace", path: "/rows/0", value: { n: "Ann", pay: 2 } }])).toEqual(hidden);
  });

  it("does not answer questions about the value", () => {
    const ask = (gte: number, pay: number) => read({ path: "/rows", pipe: [{ filter: { field: "pay", gte } }, { count: true }] }, { rows: [{ n: "Ann", pay }, { n: "Bob", pay: 50 }] }, hidden);
    for (const gte of [1, 90_000, 92_000]) expect(ask(gte, 91_000)).toEqual(["suppressed", undefined]);
    // Whether a total is shown must not depend on the value either.
    const max = (pay: number) => read({ path: "/rows", pipe: [{ max: "pay" }] }, { rows: [{ n: "Ann", pay }, { n: "Bob", pay: 50 }] }, hidden);
    expect(max(1)).toEqual(max(91_000));
    expect(max(1)).toEqual(["suppressed", undefined]);
  });

  it("still shows a total the value has no part in", () => {
    expect(read({ path: "/rows", pipe: [{ count: true }] }, { rows }, hidden)).toEqual(["present", 2]);
    expect(read({ path: "/rows", pipe: [{ filter: { field: "n", eq: "Bob" } }, { sum: "pay" }] }, { rows }, hidden)).toEqual(["present", 50]);
    expect(read({ path: "/rows", pipe: [{ count: true }] }, { rows }, { "/rows/0": "suppressed" })).toEqual(["suppressed", undefined]);
  });
});

describe("figures a plan could write or get wrong", () => {
  it("may not count to a number of its choosing", () => {
    expect(checkPipe([{ limit: 37 }, { count: true }])).toMatch(/count may not follow limit/);
    expect(checkPipe([{ sort: { field: "a" } }, { limit: 3 }, { sum: "a" }])).toBeUndefined();
  });

  it("does not treat a missing value as a large one", () => {
    const rows = [{ v: 150 }, { v: null }, {}, { v: 5 }];
    expect(applyPipe(rows, [{ filter: { field: "v", gte: 100 } }, { count: true }])).toEqual({ ok: true, value: 1 });
    expect(applyPipe(rows, [{ sort: { field: "v", dir: "desc" } }, { limit: 2 }])).toEqual({ ok: true, value: [{ v: 150 }, { v: 5 }] });
    expect(applyPipe(rows, [{ sort: { field: "v" } }, { limit: 2 }])).toEqual({ ok: true, value: [{ v: 5 }, { v: 150 }] });
  });

  it("finds the largest of many rows", () => {
    expect(applyPipe(Array.from({ length: 200_000 }, (_, v) => ({ v })), [{ max: "v" }])).toEqual({ ok: true, value: 199_999 });
  });
});

describe("input that should be refused, not thrown", () => {
  it("accepts ids that are also names on Object.prototype", () => {
    const store = createEngineStore();
    store.dispatch([ev(0, "text.delta", { partId: "p", delta: "a" }, { messageId: "toString" }), ev(0, "text.delta", { partId: "p", delta: "b" }, { streamId: "valueOf" })]);
    expect(store.getMessage("toString")!.parts).toHaveLength(1);
    expect(store.getMessage("m")!.parts).toHaveLength(1);
  });

  it("survives a repeated event nested too deeply to compare", () => {
    let deep: unknown = 1;
    for (let i = 0; i < 20_000; i++) deep = [deep];
    const store = createEngineStore();
    const event = () => ev(0, "text.delta", { partId: "p", delta: "a", extra: deep });
    store.dispatch(event());
    expect(() => store.dispatch({ ...event(), extra: [deep] })).not.toThrow();
  });

  it("does not read a node's props as one binding", () => {
    const s = surface({ path: "/secret" });
    const node = computeFrame(message(s, { secret: { href: "javascript:alert(1)" } }), s).nodes["n"]!;
    expect(node.props).toEqual({ path: "/secret" });
  });

  it("refuses an address that only looks absolute", () => {
    for (const url of ["https:logout", "https:/logout", "http:x"]) expect(checkUrl(url, undefined, DEFAULT_LIMITS).ok).toBe(false);
    expect(checkUrl("https://example.com/x", undefined, DEFAULT_LIMITS).ok).toBe(true);
  });
});

describe("what a host can get wrong", () => {
  const message = (more: object = {}) => ({ id: "m", parts: [{ type: "text", id: "t", text: "Hi" }], ...more });

  it("keeps what was typed when a new message is refused", () => {
    const store = createEngineStore();
    store.setMessage(message());
    store.setLocalState("m", "s", "x", 1);
    store.setMessage({ id: "m", parts: "nonsense" });
    expect(store.getLocalState("m", "s")).toEqual({ x: 1 });
    store.setMessage(message());
    expect(store.getLocalState("m", "s")).toEqual({});
  });

  it("passes over a key with no value, and says what else is wrong with the data", () => {
    const store = createEngineStore();
    expect(store.setMessage(message({ data: { n: 1, none: undefined } })).diagnostics).toEqual([]);
    expect(store.setMessage(message({ data: { at: new Date(0) } })).diagnostics[0]!.message).toMatch(/unsupported value: Date/);
  });

  it("remembers what was refused, per message, until the message goes", () => {
    const store = createEngineStore();
    store.dispatch([ev(0, "text.delta", { partId: "p", delta: "a" }), ev(1, "surface.snapshot", { surface: { id: "s", revision: 0, rootId: "gone", nodes: {} } })]);
    expect(store.getDiagnostics("m").length).toBeGreaterThan(0);
    expect(store.getDiagnostics("other")).toEqual([]);
    store.remove("m");
    expect(store.getDiagnostics("m")).toEqual([]);
  });
});
