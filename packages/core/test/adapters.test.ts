import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { fromUIMessage, sanitizeId, type UIMessageLike } from "../src/adapters/index.js";
import { DEFAULT_LIMITS, formatPointer, isValidId, normalizeMessage, resolvePointer } from "../src/index.js";

const normalize = (input: unknown) => normalizeMessage(input, { limits: DEFAULT_LIMITS });

describe("fromUIMessage (AI SDK snapshot adapter)", () => {
  it("maps text parts in order, one TextPart each, and ignores non-content parts", () => {
    const message: UIMessageLike = {
      id: "msg_1",
      role: "assistant",
      parts: [
        { type: "step-start" },
        { type: "text", text: "Hello ", state: "done" },
        { type: "reasoning", text: "secret thoughts" },
        { type: "text", text: "world", state: "done" },
        { type: "source-url", sourceId: "s", url: "https://example.com" },
        { type: "file", mediaType: "image/png", url: "data:..." },
      ],
    };
    const result = fromUIMessage(message, {});
    expect(result).toEqual({
      id: "msg_1",
      status: "complete",
      parts: [
        { type: "text", id: "text-1", text: "Hello " },
        { type: "text", id: "text-3", text: "world" },
      ],
    });
    expect(JSON.stringify(result)).not.toContain("secret");
    expect(normalize(result).ok).toBe(true);
  });

  it("copies trusted tool output into data and links it with dataPath", () => {
    const output = { metrics: { revenue: 0 }, rows: [{ a: 1 }] };
    const result = fromUIMessage(
      {
        id: "m",
        role: "assistant",
        parts: [
          { type: "tool-getMetrics", toolCallId: "call_1", state: "output-available", input: { q: 1 }, output },
          { type: "dynamic-tool", toolName: "search", toolCallId: "call_2", state: "output-available", output: { hits: 3 } },
        ],
      },
      { trustedTools: ["getMetrics", "search"] },
    );
    expect(result.parts).toEqual([
      { type: "tool", id: "call_1", toolName: "getMetrics", state: "complete", dataPath: "/tools/call_1" },
      { type: "tool", id: "call_2", toolName: "search", state: "complete", dataPath: "/tools/call_2" },
    ]);
    expect(resolvePointer(result.data, "/tools/call_1")).toEqual({ state: "present", value: output });
    expect(resolvePointer(result.data, "/tools/call_1/metrics/revenue")).toEqual({ state: "present", value: 0 });
    expect(normalize(result).ok).toBe(true);
  });

  it("waits for the last output of a tool that sends earlier ones", () => {
    const at = (preliminary?: boolean) => fromUIMessage({ id: "m", role: "assistant", parts: [{ type: "tool-getMetrics", toolCallId: "c", state: "output-available", output: { revenue: 1 }, ...(preliminary === undefined ? {} : { preliminary }) }] }, { trustedTools: ["getMetrics"] });
    const early = at(true);
    expect(early.status).toBe("streaming");
    expect(early.parts).toEqual([{ type: "tool", id: "c", toolName: "getMetrics", state: "pending" }]);
    expect(JSON.stringify(early)).not.toContain("revenue");
    for (const last of [at(), at(false)]) expect(resolvePointer(last.data, "/tools/c/revenue")).toEqual({ state: "present", value: 1 });
  });

  it("never grounds untrusted tool output", () => {
    const result = fromUIMessage(
      {
        id: "m",
        role: "assistant",
        parts: [
          { type: "tool-evil", toolCallId: "c1", state: "output-available", output: { injected: "UNTRUSTED-VALUE" } },
          { type: "data-evil", data: { injected: "UNTRUSTED-DATA" } },
          { type: "tool-good", toolCallId: "c2", state: "input-available", input: {} },
        ],
      },
      { trustedTools: ["good"] },
    );
    expect(result.data).toBeUndefined();
    expect(JSON.stringify(result)).not.toContain("UNTRUSTED");
    expect(result.parts).toEqual([
      { type: "tool", id: "c1", toolName: "evil", state: "complete" },
      { type: "tool", id: "c2", toolName: "good", state: "pending" },
    ]);
  });

  it("escapes pointer tokens and sanitizes ids", () => {
    const result = fromUIMessage(
      { id: "msg with spaces/é", role: "assistant", parts: [{ type: "tool-t", toolCallId: "a/b~c d", state: "output-available", output: 1 }] },
      { trustedTools: ["t"] },
    );
    expect(result.id).toBe("msg_with_spaces__");
    const tool = result.parts[0]!;
    expect(tool).toEqual({ type: "tool", id: "a_b_c_d", toolName: "t", state: "complete", dataPath: "/tools/a~1b~0c d" });
    expect(resolvePointer(result.data, "/tools/a~1b~0c d")).toEqual({ state: "present", value: 1 });
    expect(normalize(result).ok).toBe(true);
  });

  it("never uses or writes blocked keys", () => {
    const result = fromUIMessage(
      {
        id: "__proto__",
        role: "assistant",
        parts: [
          { type: "tool-t", toolCallId: "__proto__", state: "output-available", output: { polluted: true } },
          { type: "tool-t", toolCallId: "constructor", state: "output-available", output: 1 },
          { type: "data-__proto__", data: { polluted: true } },
        ],
      },
      { trustedTools: ["t", "__proto__"] },
    );
    expect(result.id).toBe("___proto__");
    expect(result.parts.map((p) => p.id)).toEqual(["___proto__", "_constructor"]);
    expect(result.data).toBeUndefined();
    expect(({} as Record<string, unknown>)["polluted"]).toBeUndefined();
    expect(normalize(result).ok).toBe(true);
  });

  it("keeps part ids unique and within maxIdLength", () => {
    const long = "x".repeat(300);
    const result = fromUIMessage(
      {
        id: long,
        role: "assistant",
        parts: [
          { type: "text", text: "a" },
          { type: "tool-t", toolCallId: "text-0", state: "input-streaming" },
          { type: "tool-t", toolCallId: long, state: "output-error", errorText: "boom" },
          { type: "tool-t", toolCallId: long, state: "output-error" },
        ],
      },
      {},
    );
    const ids = result.parts.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of [result.id, ...ids]) expect(isValidId(id, DEFAULT_LIMITS)).toBe(true);
    expect(result.parts[2]).toMatchObject({ state: "error", errorText: "boom" });
    expect(normalize(result).ok).toBe(true);
  });

  it("routes trusted data-* parts to /data/<name>, last write wins", () => {
    const result = fromUIMessage(
      {
        id: "m",
        role: "assistant",
        parts: [
          { type: "data-weather", id: "w1", data: { temp: 1 } },
          { type: "data-weather", id: "w1", data: { temp: 2 } },
          { type: "data-other", data: { x: 1 } },
        ],
      },
      { trustedTools: ["weather"] },
    );
    expect(result.parts).toEqual([]);
    expect(result.data).toEqual({ data: { weather: { temp: 2 } } });
  });

  it("places grounded data under dataRoot", () => {
    const result = fromUIMessage(
      { id: "m", role: "assistant", parts: [{ type: "tool-t", toolCallId: "c", state: "output-available", output: [1, 2] }] },
      { trustedTools: ["t"], dataRoot: "/ai/v1" },
    );
    expect(result.data).toEqual({ ai: { v1: { tools: { c: [1, 2] } } } });
    expect(result.parts[0]).toMatchObject({ dataPath: "/ai/v1/tools/c" });
    expect(() => fromUIMessage({ id: "m", role: "assistant", parts: [] }, { dataRoot: "nope" })).toThrow(TypeError);
    expect(() => fromUIMessage({ id: "m", role: "assistant", parts: [] }, { dataRoot: "/__proto__" })).toThrow(TypeError);
  });

  it("derives status from streaming text and pending tool input", () => {
    const status = (parts: UIMessageLike["parts"]) => fromUIMessage({ id: "m", role: "assistant", parts }, {}).status;
    expect(status([{ type: "text", text: "a", state: "streaming" }])).toBe("streaming");
    expect(status([{ type: "tool-t", toolCallId: "c", state: "input-streaming" }])).toBe("streaming");
    expect(status([{ type: "tool-t", toolCallId: "c", state: "input-available" }])).toBe("streaming");
    expect(status([{ type: "tool-t", toolCallId: "c", state: "approval-requested" }])).toBe("complete");
    expect(status([{ type: "tool-t", toolCallId: "c", state: "output-error", errorText: "x" }])).toBe("complete");
    expect(status([{ type: "text", text: "a", state: "done" }])).toBe("complete");
    expect(status([])).toBe("complete");
  });

  it("drops non-JSON tool output instead of grounding it", () => {
    const result = fromUIMessage(
      { id: "m", role: "assistant", parts: [{ type: "tool-t", toolCallId: "c", state: "output-available", output: { n: Number.NaN, d: new Date(0) } }] },
      { trustedTools: ["t"] },
    );
    expect(result.data).toBeUndefined();
    expect(result.parts[0]).toEqual({ type: "tool", id: "c", toolName: "t", state: "complete" });
  });

  it("sanitizeId", () => {
    expect(sanitizeId("")).toBe("_");
    expect(sanitizeId("prototype")).toBe("_prototype");
    expect(sanitizeId("a b")).toBe("a_b");
    expect(sanitizeId(undefined)).toBe("_");
  });

  it("property: any UIMessage-like input yields a snapshot accepted by normalizeMessage, without untrusted data", () => {
    const anyId = fc.oneof(fc.string({ maxLength: 20 }), fc.constantFrom("__proto__", "constructor", "text-0", "a/b", "~"), fc.string({ minLength: 120, maxLength: 140 }));
    const json = fc.jsonValue({ maxDepth: 3 });
    const state = fc.constantFrom("input-streaming", "input-available", "approval-requested", "approval-responded", "output-available", "output-error", "weird");
    const toolName = fc.constantFrom("a", "b", "c");
    const part = fc.oneof(
      fc.record({ type: fc.constant("text"), text: fc.string({ maxLength: 10 }), state: fc.constantFrom("streaming", "done") }, { requiredKeys: ["type", "text"] }),
      fc.record({ type: toolName.map((n) => `tool-${n}`), toolCallId: anyId, state, output: json, errorText: fc.string({ maxLength: 5 }) }, { requiredKeys: ["type", "toolCallId", "state"] }),
      fc.record({ type: fc.constant("dynamic-tool"), toolName, toolCallId: anyId, state, output: json }, { requiredKeys: ["type", "toolName", "toolCallId", "state"] }),
      fc.record({ type: toolName.map((n) => `data-${n}`), data: json }),
      fc.record({ type: fc.constantFrom("reasoning", "file", "step-start", "source-url", "tool-", "data-"), text: fc.string() }),
      fc.anything(),
    );
    fc.assert(
      fc.property(anyId, fc.array(part, { maxLength: 12 }), fc.subarray(["a", "b", "c"]), (id, parts, trustedTools) => {
        const result = fromUIMessage({ id, role: "assistant", parts: parts as UIMessageLike["parts"] }, { trustedTools });
        const normalized = normalize(result);
        expect(normalized.diagnostics).toEqual([]);
        expect(normalized.ok).toBe(true);
        const data = (result.data ?? {}) as { tools?: Record<string, unknown>; data?: Record<string, unknown> };
        for (const p of result.parts) {
          if (p.type !== "tool") continue;
          if (p.dataPath !== undefined) {
            expect(trustedTools).toContain(p.toolName);
            expect(resolvePointer(result.data, p.dataPath).state === "present" || resolvePointer(result.data, p.dataPath).state === "null").toBe(true);
          }
        }
        for (const name of Object.keys(data.data ?? {})) expect(trustedTools).toContain(name);
        // Every grounded tool output is referenced by a trusted tool part.
        const referenced = new Set(result.parts.flatMap((p) => (p.type === "tool" && p.dataPath !== undefined ? [p.dataPath] : [])));
        for (const key of Object.keys(data.tools ?? {})) expect(referenced.has(formatPointer(["tools", key]))).toBe(true);
      }),
      { numRuns: 300 },
    );
  });
});
