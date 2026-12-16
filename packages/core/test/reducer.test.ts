import { beforeEach, describe, expect, it } from "vitest";
import { createEngineStore, initialEngineState, reduce, replay, resolveLimits, type EngineConfig } from "../src/index.js";
import { ev, kpiSurface, policy, registry, resetSeq } from "./helpers.js";

const config: EngineConfig = { limits: resolveLimits(), registry, policy };
const store = () => createEngineStore({ registry, policy, record: true });
const errors = (r: { diagnostics: readonly { severity: string; code: string }[] }) => r.diagnostics.filter((d) => d.severity === "error").map((d) => d.code);

beforeEach(resetSeq);

describe("event intake", () => {
  it("rejects malformed events without changing state", () => {
    for (const bad of [null, {}, { v: 2 }, { v: 1, type: "text.delta", messageId: "m", streamId: "s", seq: -1 }, { v: 1, type: "nope", messageId: "m", streamId: "s", seq: 0 }]) {
      const r = reduce(initialEngineState, bad, config);
      expect(r.state).toBe(initialEngineState);
      expect(errors(r)).toEqual(["event.invalid"]);
    }
  });
});

describe("text streaming", () => {
  it("appends deltas in order and creates parts", () => {
    const s = store();
    s.dispatch([ev("message.start"), ev("text.delta", { partId: "t", delta: "Hel" }), ev("text.delta", { partId: "t", delta: "lo" })]);
    expect(s.getMessage("m1")?.parts).toEqual([{ type: "text", id: "t", text: "Hello" }]);
    expect(s.getMessage("m1")?.status).toBe("streaming");
  });

  it("enforces maxTextLength", () => {
    const s = createEngineStore({ limits: { maxTextLength: 4 } });
    const r = s.dispatch([ev("text.delta", { partId: "t", delta: "abc" }), ev("text.delta", { partId: "t", delta: "de" })]);
    expect(errors(r)).toEqual(["text.too-long"]);
    expect(s.getMessage("m1")?.parts[0]).toMatchObject({ text: "abc" });
  });
});

describe("sequencing (S1–S4)", () => {
  it("buffers out-of-order events and drains when the gap closes", () => {
    const s = store();
    const [a, b, c] = [ev("text.delta", { partId: "t", delta: "a" }), ev("text.delta", { partId: "t", delta: "b" }), ev("text.delta", { partId: "t", delta: "c" })];
    s.dispatch(c);
    expect(s.getMessage("m1")?.stream).toBe("buffering");
    s.dispatch(b);
    s.dispatch(a);
    expect(s.getMessage("m1")?.parts[0]).toMatchObject({ text: "abc" });
    expect(s.getMessage("m1")?.stream).toBe("live");
  });

  it("ignores identical duplicates with the same state reference", () => {
    const s = store();
    const e = ev("text.delta", { partId: "t", delta: "x" });
    s.dispatch(e);
    const before = s.getSnapshot();
    const r = s.dispatch({ ...e });
    expect(s.getSnapshot()).toBe(before);
    expect(r.diagnostics.map((d) => d.code)).toEqual(["stream.duplicate"]);
  });

  it("flags conflicting duplicates (applied and buffered)", () => {
    const s = store();
    const e0 = ev("text.delta", { partId: "t", delta: "x" });
    s.dispatch(e0);
    expect(errors(s.dispatch({ ...e0, delta: "y" }))).toEqual(["stream.duplicate-conflict"]);
    const e2 = { ...ev("text.delta", { partId: "t", delta: "skip" }), seq: 5 };
    s.dispatch(e2);
    expect(errors(s.dispatch({ ...e2, delta: "other" }))).toEqual(["stream.duplicate-conflict"]);
  });

  it("requires resync on buffer overflow and recovers via resync()", () => {
    const s = createEngineStore({ limits: { maxBufferedEvents: 2 } });
    s.dispatch({ v: 1, type: "text.delta", messageId: "m1", streamId: "s1", seq: 0, partId: "t", delta: "a" });
    for (const seq of [2, 3]) s.dispatch({ v: 1, type: "text.delta", messageId: "m1", streamId: "s1", seq, partId: "t", delta: "z" });
    const r = s.dispatch({ v: 1, type: "text.delta", messageId: "m1", streamId: "s1", seq: 4, partId: "t", delta: "z" });
    expect(errors(r)).toEqual(["stream.buffer-overflow"]);
    expect(s.getMessage("m1")?.stream).toBe("resync-required");
    // Nothing past the gap is applied, even the missing event.
    s.dispatch({ v: 1, type: "text.delta", messageId: "m1", streamId: "s1", seq: 1, partId: "t", delta: "b" });
    expect(s.getMessage("m1")?.parts[0]).toMatchObject({ text: "a" });

    s.resync({ id: "m1", status: "streaming", parts: [{ type: "text", id: "t", text: "abcd" }] }, { s1: 5 });
    s.dispatch({ v: 1, type: "text.delta", messageId: "m1", streamId: "s1", seq: 5, partId: "t", delta: "e" });
    expect(s.getMessage("m1")?.parts[0]).toMatchObject({ text: "abcde" });
    expect(s.getMessage("m1")?.stream).toBe("live");
  });

  it("isolates messages and streams (S12)", () => {
    const s = store();
    s.dispatch([ev("text.delta", { partId: "t", delta: "A" }, "m1"), ev("text.delta", { partId: "t", delta: "B" }, "m2"), ev("text.delta", { partId: "u", delta: "C" }, "m1", "s2")]);
    expect(s.getMessage("m1")?.parts.map((p) => p.type === "text" && p.text)).toEqual(["A", "C"]);
    expect(s.getMessage("m2")?.parts).toEqual([{ type: "text", id: "t", text: "B" }]);
    expect(s.getSnapshot().order).toEqual(["m1", "m2"]);
  });
});

describe("surfaces (S5–S7, S11, S13)", () => {
  it("commits a snapshot and resolves a frame from host data, preserving 0", () => {
    const s = store();
    s.dispatch([ev("message.start", { data: { metrics: { revenue: 0 } } }), ev("surface.snapshot", { surface: kpiSurface() })]);
    const frame = s.getFrame("m1", "dash")!;
    expect(frame.nodes["rev"]).toMatchObject({ status: "ok", props: { label: "Monthly revenue", value: 0, unit: "USD" } });
    expect(frame.dataRevision).toBe(1);
  });

  it("marks loading values pending and missing values degraded", () => {
    const s = store();
    s.dispatch([ev("message.start", { data: {}, annotations: { "/metrics": "loading" } }), ev("surface.snapshot", { surface: kpiSurface() })]);
    expect(s.getFrame("m1", "dash")!.nodes["rev"]!.status).toBe("pending");
    s.setData("m1", { metrics: {} }, {});
    expect(s.getFrame("m1", "dash")!.nodes["rev"]!.status).toBe("degraded");
    s.setData("m1", { metrics: { revenue: 12 } });
    expect(s.getFrame("m1", "dash")!.nodes["rev"]).toMatchObject({ status: "ok", props: { value: 12 } });
  });

  it("rejects stale revisions (CAS) and invalid batches atomically", () => {
    const s = store();
    s.dispatch(ev("surface.snapshot", { surface: kpiSurface() }));
    const before = s.getSnapshot();
    const stale = s.dispatch(ev("surface.patch", { surfaceId: "dash", baseRevision: 7, ops: [] }));
    expect(errors(stale)).toEqual(["surface.stale-revision"]);
    const invalid = s.dispatch(
      ev("surface.patch", {
        surfaceId: "dash",
        baseRevision: 0,
        ops: [{ op: "upsert", node: { id: "t2", type: "Text", props: { text: "ok" } } }, { op: "upsert", node: { id: "root", type: "Grid", props: {}, children: ["rev", "t2", "ghost"] } }],
        dataOps: [{ op: "add", path: "", value: { x: 1 } }],
      }),
    );
    expect(errors(invalid)).toContain("surface.dangling-child");
    const message = s.getMessage("m1")!;
    expect(message.parts).toBe(before.messages["m1"]!.message.parts);
    expect(message.data).toBeUndefined();
  });

  it("applies patch + dataOps atomically and bumps both revisions", () => {
    const s = store();
    s.dispatch([ev("message.start", { data: { metrics: { revenue: 1 } } }), ev("surface.snapshot", { surface: kpiSurface() })]);
    s.dispatch(
      ev("surface.patch", {
        surfaceId: "dash",
        baseRevision: 0,
        ops: [
          { op: "upsert", node: { id: "users", type: "Kpi", props: { label: "Users", value: { path: "/metrics/users" } } } },
          { op: "upsert", node: { id: "root", type: "Grid", props: {}, children: ["rev", "users"] } },
        ],
        dataOps: [{ op: "add", path: "/metrics/users", value: 42 }],
      }),
    );
    const frame = s.getFrame("m1", "dash")!;
    expect(frame.revision).toBe(1);
    expect(frame.dataRevision).toBe(2);
    expect(frame.nodes["users"]).toMatchObject({ status: "ok", props: { value: 42 } });
  });

  it("stages children sent before their parent, then attaches them", () => {
    const s = store();
    s.dispatch(ev("surface.snapshot", { surface: { id: "x", revision: 0, rootId: "root", nodes: { root: { id: "root", type: "Stack", props: {} } } } }));
    s.dispatch(ev("surface.patch", { surfaceId: "x", baseRevision: 0, ops: [{ op: "upsert", node: { id: "leaf", type: "Text", props: { text: "early" } } }] }));
    expect(s.getFrame("m1", "x")!.nodes["leaf"]).toBeUndefined();
    s.dispatch(ev("surface.patch", { surfaceId: "x", baseRevision: 1, ops: [{ op: "upsert", node: { id: "root", type: "Stack", props: {}, children: ["leaf"] } }] }));
    expect(s.getFrame("m1", "x")!.nodes["leaf"]).toMatchObject({ props: { text: "early" } });
  });

  it("reports removed nodes and GCs staged orphans at message end (S11)", () => {
    const s = store();
    s.dispatch(
      ev("surface.snapshot", {
        surface: {
          id: "x",
          revision: 0,
          rootId: "root",
          nodes: { root: { id: "root", type: "Stack", props: {}, children: ["a"] }, a: { id: "a", type: "Text", props: { text: "a" } }, loose: { id: "loose", type: "Text", props: { text: "l" } } },
        },
      }),
    );
    const patch = s.dispatch(
      ev("surface.patch", { surfaceId: "x", baseRevision: 0, ops: [{ op: "upsert", node: { id: "root", type: "Stack", props: {} } }, { op: "remove", id: "a" }] }),
    );
    expect(patch.removed).toEqual([{ messageId: "m1", surfaceId: "x", nodeIds: ["a"] }]);
    const end = s.dispatch(ev("message.end"));
    expect(end.removed).toEqual([{ messageId: "m1", surfaceId: "x", nodeIds: ["loose"] }]);
    expect(end.diagnostics.map((d) => d.code)).toContain("surface.orphan-removed");
  });

  it("keeps frame nodes by reference when unaffected (dirty-node reuse)", () => {
    const s = store();
    s.dispatch([
      ev("message.start", { data: { metrics: { revenue: 1 } } }),
      ev("surface.snapshot", {
        surface: {
          id: "x",
          revision: 0,
          rootId: "root",
          nodes: {
            root: { id: "root", type: "Stack", props: {}, children: ["k", "t"] },
            k: { id: "k", type: "Kpi", props: { label: "R", value: { path: "/metrics/revenue" } } },
            t: { id: "t", type: "Text", props: { text: "static" } },
          },
        },
      }),
    ]);
    const first = s.getFrame("m1", "x")!;
    s.setData("m1", { metrics: { revenue: 2 } });
    const second = s.getFrame("m1", "x")!;
    expect(second.nodes["t"]).toBe(first.nodes["t"]);
    expect(second.nodes["k"]).not.toBe(first.nodes["k"]);
    expect(s.getFrame("m1", "x")).toBe(second);
  });
});

describe("finality (S8) and host revision", () => {
  it("rejects stream events after end but allows host revise()", () => {
    const s = store();
    s.dispatch([ev("message.start", { data: { metrics: { revenue: 1 } } }), ev("surface.snapshot", { surface: kpiSurface() }), ev("message.end")]);
    expect(s.getMessage("m1")).toMatchObject({ status: "complete", stream: "ended" });
    expect(errors(s.dispatch(ev("text.delta", { partId: "t", delta: "late" })))).toEqual(["stream.after-end"]);
    const r = s.revise("m1", { surfaceId: "dash", baseRevision: 0, ops: [{ op: "upsert", node: { id: "rev", type: "Kpi", props: { label: "Revenue (revised)", value: { path: "/metrics/revenue" } } } }] });
    expect(errors(r)).toEqual([]);
    expect(s.getFrame("m1", "dash")!.nodes["rev"]!.props["label"]).toBe("Revenue (revised)");
  });

  it("records error status", () => {
    const s = store();
    s.dispatch(ev("message.end", { status: "error", error: "upstream failed" }));
    expect(s.getMessage("m1")).toMatchObject({ status: "error", error: "upstream failed" });
  });
});

describe("replay (S10, R9)", () => {
  it("reconstructs identical state, including host operations", () => {
    const s = store();
    s.dispatch([ev("message.start", { data: { metrics: { revenue: 3 } } }), ev("surface.snapshot", { surface: kpiSurface() })]);
    s.setData("m1", { metrics: { revenue: 4 } });
    s.dispatch(ev("message.end"));
    s.revise("m1", { surfaceId: "dash", baseRevision: 0, ops: [] });
    const replayed = replay(s.getLog(), { registry, policy });
    expect(replayed.getSnapshot()).toEqual(s.getSnapshot());
    expect(replayed.getFrame("m1", "dash")?.nodes).toEqual(s.getFrame("m1", "dash")?.nodes);
  });
});

describe("non-streaming input", () => {
  it("accepts a NormalizedMessage and removes orphans for complete messages", () => {
    const s = store();
    const r = s.setMessage({
      id: "m9",
      parts: [
        { type: "text", id: "intro", text: "Here are the numbers." },
        { type: "surface", id: "dash", surface: { ...kpiSurface(), nodes: { ...(kpiSurface().nodes as object), stray: { id: "stray", type: "Text", props: { text: "x" } } } } },
        { type: "tool", id: "call1", toolName: "getRevenue", state: "complete", dataPath: "/metrics" },
      ],
      data: { metrics: { revenue: 5 } },
    });
    expect(errors(r)).toEqual([]);
    expect(r.diagnostics.map((d) => d.code)).toContain("surface.orphan-removed");
    expect(s.getMessage("m9")?.stream).toBe("ended");
    expect(s.getFrame("m9", "dash")?.nodes["rev"]?.props["value"]).toBe(5);
  });

  it("rejects invalid snapshots", () => {
    const s = store();
    expect(errors(s.setMessage({ id: "bad id", parts: [] }))).toEqual(["host.invalid"]);
    expect(errors(s.setMessage({ id: "m", parts: [{ type: "text", id: "a", text: "x" }, { type: "text", id: "a", text: "y" }] }))).toEqual(["host.invalid"]);
  });

  it("notifies subscribers once per dispatch and not on no-ops", () => {
    const s = store();
    let calls = 0;
    const unsubscribe = s.subscribe(() => calls++);
    s.dispatch([ev("text.delta", { partId: "t", delta: "a" }), ev("text.delta", { partId: "t", delta: "b" })]);
    expect(calls).toBe(1);
    s.dispatch({ v: 1, type: "text.delta", messageId: "m1", streamId: "s1", seq: 0, partId: "t", delta: "a" });
    expect(calls).toBe(1);
    unsubscribe();
    s.dispatch(ev("text.delta", { partId: "t", delta: "c" }));
    expect(calls).toBe(1);
  });
});

describe("value-state annotations over a stream (ADR-009)", () => {
  beforeEach(() => resetSeq());
  const start = (annotations: Record<string, string>) => ev("message.start", { data: { a: null, b: { c: null }, s: 1 }, annotations });

  it("a data.patch that writes an annotated value clears its loading annotation", () => {
    const store = createEngineStore({ registry, policy });
    store.dispatch([start({ "/a": "loading", "/b": "loading" }), ev("data.patch", { ops: [{ op: "replace", path: "/a", value: 5 }] })]);
    expect(store.getMessage("m1")!.annotations).toEqual({ "/b": "loading" });
  });

  it("writes above or below an annotated pointer also clear it; unrelated writes do not", () => {
    const store = createEngineStore({ registry, policy });
    store.dispatch([start({ "/b": "loading", "/a": "loading" }), ev("data.patch", { ops: [{ op: "replace", path: "/b/c", value: 1 }] })]);
    expect(store.getMessage("m1")!.annotations).toEqual({ "/a": "loading" });
    store.dispatch([ev("data.patch", { ops: [{ op: "replace", path: "/s", value: 2 }] })]);
    expect(store.getMessage("m1")!.annotations).toEqual({ "/a": "loading" });
  });

  it("never clears suppressed, and test ops write nothing", () => {
    const store = createEngineStore({ registry, policy });
    store.dispatch([start({ "/a": "suppressed", "/s": "loading" }), ev("data.patch", { ops: [{ op: "test", path: "/s", value: 1 }, { op: "replace", path: "/a", value: 1 }] })]);
    expect(store.getMessage("m1")!.annotations).toEqual({ "/a": "suppressed", "/s": "loading" });
  });

  it("message.end clears remaining loading annotations but keeps suppressed", () => {
    const store = createEngineStore({ registry, policy });
    store.dispatch([start({ "/a": "loading", "/s": "suppressed" }), ev("message.end")]);
    expect(store.getMessage("m1")!.annotations).toEqual({ "/s": "suppressed" });
  });
});

describe("error isolation in non-streaming input (PRD P10)", () => {
  it("drops only the invalid surface; text and other surfaces are kept", () => {
    const s = store();
    const good = { id: "good", revision: 0, rootId: "k", nodes: { k: { id: "k", type: "Kpi", props: { label: "Revenue", value: { path: "/r" } } } } };
    const bad = { id: "bad", revision: 0, rootId: "k", nodes: { k: { id: "k", type: "Kpi", props: { label: "Invented", value: 4200000 } } } };
    const result = s.setMessage({ id: "iso", status: "complete", data: { r: 1 }, parts: [{ type: "text", id: "t", text: "Prose" }, { type: "surface", id: "bad", surface: bad }, { type: "surface", id: "good", surface: good }] });
    const message = s.getMessage("iso")!;
    expect(message.parts.map((p) => p.id)).toEqual(["t", "good"]);
    const codes = result.diagnostics.map((d) => d.code);
    expect(codes).toContain("binding.required");
    expect(result.diagnostics.find((d) => d.code === "surface.invalid")?.surfaceId).toBe("bad");
  });
});
