import { describe, expect, it } from "vitest";
import { applyDataPatch, DEFAULT_LIMITS, type DataPatchOp, type JsonValue } from "../src/index.js";

const apply = (doc: JsonValue | undefined, ops: DataPatchOp[]) => applyDataPatch(doc, ops, DEFAULT_LIMITS);

describe("RFC 6902 subset", () => {
  it("adds, replaces, removes and tests", () => {
    const doc = { a: 1, list: [1, 2] };
    const result = apply(doc, [
      { op: "add", path: "/b", value: 2 },
      { op: "replace", path: "/a", value: 0 },
      { op: "add", path: "/list/1", value: 9 },
      { op: "add", path: "/list/-", value: 3 },
      { op: "remove", path: "/list/0" },
      { op: "test", path: "/b", value: 2 },
    ]);
    expect(result).toEqual({ ok: true, value: { a: 0, b: 2, list: [9, 2, 3] } });
    expect(doc).toEqual({ a: 1, list: [1, 2] });
  });

  it("is all-or-nothing", () => {
    const doc = { a: 1 };
    const result = apply(doc, [
      { op: "replace", path: "/a", value: 2 },
      { op: "test", path: "/a", value: 99 },
    ]);
    expect(result).toMatchObject({ ok: false, index: 1, reason: "test failed" });
  });

  it("keeps untouched branches by reference", () => {
    const keep = { deep: [1] };
    const doc = { keep, change: { x: 1 } };
    const result = apply(doc, [{ op: "replace", path: "/change/x", value: 2 }]);
    expect(result.ok && (result.value as typeof doc).keep).toBe(keep);
  });

  it("replaces the root and refuses to remove it", () => {
    expect(apply({ a: 1 }, [{ op: "replace", path: "", value: [1] }])).toEqual({ ok: true, value: [1] });
    expect(apply(undefined, [{ op: "add", path: "", value: { a: 1 } }])).toEqual({ ok: true, value: { a: 1 } });
    expect(apply({ a: 1 }, [{ op: "remove", path: "" }]).ok).toBe(false);
  });

  it("rejects missing paths and bad indices", () => {
    expect(apply({}, [{ op: "replace", path: "/nope", value: 1 }]).ok).toBe(false);
    expect(apply({}, [{ op: "add", path: "/a/b", value: 1 }]).ok).toBe(false);
    expect(apply({ l: [] }, [{ op: "add", path: "/l/1", value: 1 }]).ok).toBe(false);
    expect(apply({ l: [1] }, [{ op: "remove", path: "/l/01" }]).ok).toBe(false);
  });

  it("blocks sparse-array amplification (R6)", () => {
    expect(apply({ l: [] }, [{ op: "add", path: "/l/99999999", value: 1 }]).ok).toBe(false);
  });

  it("blocks prototype pollution (T1)", () => {
    const result = apply({}, [{ op: "add", path: "/__proto__/polluted", value: true }]);
    expect(result.ok).toBe(false);
    expect(({} as Record<string, unknown>)["polluted"]).toBeUndefined();
    expect(apply({}, [{ op: "add", path: "/constructor", value: 1 }]).ok).toBe(false);
  });

  it("rejects non-JSON values and oversize patches", () => {
    expect(apply({}, [{ op: "add", path: "/n", value: Number.NaN }]).ok).toBe(false);
    const ops = Array.from({ length: DEFAULT_LIMITS.maxPatchOps + 1 }, (_, i) => ({ op: "add" as const, path: `/k${i}`, value: i }));
    expect(apply({}, ops).ok).toBe(false);
  });
});
