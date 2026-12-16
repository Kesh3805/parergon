import { describe, expect, it } from "vitest";
import { computeFrame, createRegistry, type Message, type Surface } from "../src/index.js";

const registry = createRegistry([{ type: "Kpi", role: "data", bindable: ["value", "note"], requiresBinding: ["value"] }, { type: "Box", role: "layout", children: "any" }] as never);
const context = { registry };
const surface = (nodes: Record<string, unknown>): Surface => ({ id: "s", revision: 0, rootId: "root", nodes: { root: { id: "root", type: "Box", props: {}, children: Object.keys(nodes) }, ...nodes } }) as never;
const message = (s: Surface, data: unknown, annotations?: object): Message => ({ id: "m", parts: [{ type: "surface", id: "s", surface: s }], data, dataRevision: 0, annotations, status: "streaming" }) as never;
const kpi = (id: string, value: unknown) => ({ [id]: { id, type: "Kpi", props: { value } } });

describe("a frame computed from the one before equals one computed from nothing", () => {
  const s = surface({ ...kpi("a", { path: "/k/0" }), ...kpi("b", { path: "/k/1" }), ...kpi("sum", { path: "/rows", pipe: [{ sum: "n" }] }), ...kpi("gone", { path: "/later" }) });
  const before = { k: [1, 2], rows: [{ n: 1 }, { n: 2 }] };

  it.each([
    ["one figure", { ...before, k: [9, 2] }, ["a"]],
    ["a row under a total", { ...before, rows: [{ n: 1 }, { n: 5 }] }, ["sum"]],
    ["equal data in new objects", structuredClone(before), []],
    ["a value that arrives", { ...before, later: 3 }, ["gone"]],
    ["a value that leaves", { rows: before.rows, k: [1] }, ["b"]],
    ["a value that becomes null", { ...before, k: [null, 2] }, ["a"]],
  ])("%s changes only what reads it", (_, data, changed) => {
    const first = computeFrame(message(s, before), s, context);
    const next = computeFrame(message(s, data), s, context, first);
    expect(next.nodes).toEqual(computeFrame(message(s, data), s, context).nodes);
    expect(Object.keys(next.nodes).filter((id) => next.nodes[id] !== first.nodes[id])).toEqual(changed);
  });

  it("withholds a total that rests on a withheld value, before and after that value changes", () => {
    const only = surface(kpi("max", { path: "/rows", pipe: [{ max: "n" }] }));
    const annotations = { "/rows/0/n": "suppressed" };
    const first = computeFrame(message(only, { rows: [{ n: 1 }, { n: 5 }] }, annotations), only, context);
    const next = computeFrame(message(only, { rows: [{ n: 9 }, { n: 5 }] }, annotations), only, context, first);
    for (const frame of [first, next]) expect(frame.nodes["max"]!.bindings[0]!.state).toBe("suppressed");
  });
});
