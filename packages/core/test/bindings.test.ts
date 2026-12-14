import { describe, expect, it } from "vitest";
import { annotationFor, formatPointer, parsePointer, resolvePointer, resolveProps } from "../src/index.js";

describe("RFC 6901 pointer", () => {
  it("parses root, escapes and empty tokens", () => {
    expect(parsePointer("")).toEqual({ ok: true, tokens: [] });
    expect(parsePointer("/")).toEqual({ ok: true, tokens: [""] });
    expect(parsePointer("/a~1b/m~0n")).toEqual({ ok: true, tokens: ["a/b", "m~n"] });
    expect(parsePointer("/~01")).toEqual({ ok: true, tokens: ["~1"] });
  });

  it("rejects invalid pointers", () => {
    expect(parsePointer("a").ok).toBe(false);
    expect(parsePointer("/a~2").ok).toBe(false);
    expect(parsePointer("/a~").ok).toBe(false);
  });

  it("formats inversely to parsing", () => {
    expect(formatPointer(["a/b", "m~n", ""])).toBe("/a~1b/m~0n/");
  });

  // RFC 6901 §5 examples.
  const doc = { foo: ["bar", "baz"], "": 0, "a/b": 1, "c%d": 2, "e^f": 3, "g|h": 4, "i\\j": 5, 'k"l': 6, " ": 7, "m~n": 8 };
  it.each([
    ["/foo/0", "bar"],
    ["/", 0],
    ["/a~1b", 1],
    ["/c%d", 2],
    ["/e^f", 3],
    ["/g|h", 4],
    ["/i\\j", 5],
    ['/k"l', 6],
    ["/ ", 7],
    ["/m~0n", 8],
  ])("resolves RFC example %s", (pointer, expected) => {
    expect(resolvePointer(doc, pointer)).toEqual({ state: "present", value: expected });
  });
});

describe("value states", () => {
  const data = { zero: 0, no: false, empty: "", nil: null, list: [10, 20], nested: { x: 1 } };

  it("preserves zero, false and empty string as present", () => {
    expect(resolvePointer(data, "/zero")).toEqual({ state: "present", value: 0 });
    expect(resolvePointer(data, "/no")).toEqual({ state: "present", value: false });
    expect(resolvePointer(data, "/empty")).toEqual({ state: "present", value: "" });
  });

  it("distinguishes null and missing", () => {
    expect(resolvePointer(data, "/nil")).toEqual({ state: "null" });
    expect(resolvePointer(data, "/absent")).toEqual({ state: "missing" });
    expect(resolvePointer(data, "/nil/x")).toEqual({ state: "missing" });
    expect(resolvePointer(undefined, "/x")).toEqual({ state: "missing" });
  });

  it("handles array indices strictly", () => {
    expect(resolvePointer(data, "/list/1")).toEqual({ state: "present", value: 20 });
    expect(resolvePointer(data, "/list/2")).toEqual({ state: "missing" });
    expect(resolvePointer(data, "/list/01")).toEqual({ state: "missing" });
    expect(resolvePointer(data, "/list/-").state).toBe("invalid");
    expect(resolvePointer(data, "/list/length")).toEqual({ state: "missing" });
  });

  it("applies loading/suppressed annotations by longest prefix", () => {
    const annotations = { "/nested": "loading", "/nested/x": "suppressed" } as const;
    expect(resolvePointer(data, "/nested/x", annotations)).toEqual({ state: "suppressed" });
    expect(resolvePointer(data, "/nested/y", annotations)).toEqual({ state: "loading" });
    expect(resolvePointer(data, "/nestedother", annotations)).toEqual({ state: "missing" });
    expect(annotationFor("/a", { "": "loading" })).toBe("loading");
  });
});

describe("binding safety (threat model T1, R8)", () => {
  it("never reads prototype members", () => {
    expect(resolvePointer({}, "/__proto__").state).toBe("invalid");
    expect(resolvePointer({}, "/constructor/prototype").state).toBe("invalid");
    expect(resolvePointer({ a: {} }, "/a/toString")).toEqual({ state: "missing" });
    expect(resolvePointer([], "/map")).toEqual({ state: "missing" });
  });

  it("treats own __proto__ keys from JSON.parse as blocked", () => {
    const parsed = JSON.parse('{"__proto__": {"secret": 1}}');
    expect(resolvePointer(parsed, "/__proto__/secret").state).toBe("invalid");
  });

  it("refuses accessors and non-plain objects", () => {
    let calls = 0;
    const withGetter = Object.defineProperty({}, "x", { get: () => ++calls, enumerable: true });
    expect(resolvePointer(withGetter, "/x").state).toBe("invalid");
    expect(calls).toBe(0);
    expect(resolvePointer({ d: new Date(0) }, "/d/x").state).toBe("invalid");
    expect(resolvePointer({ m: new Map([["k", 1]]) }, "/m/k").state).toBe("invalid");
  });
});

describe("resolveProps", () => {
  it("replaces bindings deeply and reports states without values", () => {
    const result = resolveProps(
      { label: "Revenue", value: { path: "/v" }, series: [{ y: { path: "/missing" } }], nested: { n: { path: "/n" } } },
      { v: 0, n: null },
      undefined,
      { nodeId: "k" },
    );
    expect(result.props).toEqual({ label: "Revenue", value: 0, series: [{ y: undefined }], nested: { n: null } });
    expect(result.bindings.map((b) => [b.propPointer, b.state])).toEqual([
      ["/value", "present"],
      ["/series/0/y", "missing"],
      ["/nested/n", "null"],
    ]);
    expect(result.diagnostics).toHaveLength(1);
    expect(result.diagnostics[0]).toMatchObject({ code: "value.missing", nodeId: "k", pointer: "/missing" });
    expect(JSON.stringify(result.diagnostics)).not.toContain("Revenue");
  });

  it("only treats single-key {path} objects as bindings", () => {
    const result = resolveProps({ literal: { path: "/v", other: 1 } }, { v: 5 });
    expect(result.props).toEqual({ literal: { path: "/v", other: 1 } });
    expect(result.bindings).toHaveLength(0);
  });
});
