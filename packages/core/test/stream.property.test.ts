/**
 * Property tests for streaming invariants S1, S2, S9, S10 and binding safety.
 */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { applyDataPatch, createEngineStore, createUtf8Accumulator, DEFAULT_LIMITS, displayableText, resolvePointer } from "../src/index.js";

type Ev = Record<string, unknown> & { seq: number };

function textEvents(chunks: string[]): Ev[] {
  return chunks.map((delta, seq) => ({ v: 1, type: "text.delta", messageId: "m", streamId: "s", seq, partId: "t", delta }));
}

/** Splits a string at arbitrary UTF-16 positions (may split surrogate pairs). */
const chunked = fc
  .tuple(fc.string({ unit: "binary", maxLength: 80 }), fc.array(fc.nat(), { maxLength: 12 }))
  .map(([text, cuts]) => {
    const points = [...new Set(cuts.map((c) => (text.length === 0 ? 0 : c % (text.length + 1))))].sort((a, b) => a - b);
    const chunks: string[] = [];
    let last = 0;
    for (const p of points) {
      chunks.push(text.slice(last, p));
      last = p;
    }
    chunks.push(text.slice(last));
    return { text, chunks };
  });

describe("streaming properties", () => {
  it("S9: any chunking reproduces the text", () => {
    fc.assert(
      fc.property(chunked, ({ text, chunks }) => {
        const store = createEngineStore();
        store.dispatch(textEvents(chunks));
        const part = store.getMessage("m")?.parts[0];
        expect(part?.type === "text" ? part.text : "").toBe(text);
      }),
    );
  });

  it("S1/S10: any arrival permutation within the buffer bound yields deep-equal state", () => {
    fc.assert(
      fc.property(
        chunked.chain(({ chunks }) => fc.tuple(fc.constant(chunks), fc.shuffledSubarray(textEvents(chunks), { minLength: chunks.length, maxLength: chunks.length }))),
        ([chunks, shuffled]) => {
          const ordered = createEngineStore();
          ordered.dispatch(textEvents(chunks));
          const permuted = createEngineStore();
          permuted.dispatch(shuffled);
          expect(permuted.getSnapshot().messages["m"]?.message).toEqual(ordered.getSnapshot().messages["m"]?.message);
        },
      ),
    );
  });

  it("S2: re-delivering any already-applied events never changes state", () => {
    fc.assert(
      fc.property(chunked, fc.array(fc.nat(), { maxLength: 10 }), ({ chunks }, picks) => {
        const events = textEvents(chunks);
        const store = createEngineStore();
        store.dispatch(events);
        const snapshot = store.getSnapshot();
        store.dispatch(picks.map((i) => ({ ...events[i % events.length]! })));
        expect(store.getSnapshot()).toBe(snapshot);
      }),
    );
  });

  it("S9: UTF-8 byte splits at any position decode to the original string", () => {
    fc.assert(
      fc.property(fc.string({ unit: "grapheme", maxLength: 40 }), fc.array(fc.nat(), { maxLength: 8 }), (text, cuts) => {
        const bytes = new TextEncoder().encode(text);
        const points = [...new Set(cuts.map((c) => c % (bytes.length + 1)))].sort((a, b) => a - b);
        const acc = createUtf8Accumulator();
        let out = "";
        let last = 0;
        for (const p of points) {
          out += acc.push(bytes.slice(last, p));
          last = p;
        }
        out += acc.push(bytes.slice(last)) + acc.flush();
        expect(out).toBe(text);
      }),
    );
  });

  it("displayableText never ends with a lone high surrogate while streaming", () => {
    fc.assert(
      fc.property(fc.string({ unit: "binary", maxLength: 30 }), (text) => {
        const shown = displayableText(text, true);
        const last = shown.charCodeAt(shown.length - 1);
        expect(last >= 0xd800 && last <= 0xdbff).toBe(false);
        expect(displayableText(text, false)).toBe(text);
      }),
    );
  });
});

describe("binding and patch safety properties (T1)", () => {
  const hostile = fc.constantFrom("__proto__", "constructor", "prototype");

  it("pointers containing blocked keys never resolve", () => {
    fc.assert(
      fc.property(fc.array(fc.string({ maxLength: 5 }), { maxLength: 3 }), hostile, fc.array(fc.string({ maxLength: 5 }), { maxLength: 3 }), (pre, bad, post) => {
        const pointer = "/" + [...pre, bad, ...post].map((t) => t.replace(/~/g, "~0").replace(/\//g, "~1")).join("/");
        const doc = JSON.parse('{"__proto__":{"a":1},"constructor":{"a":1},"prototype":{"a":1}}');
        expect(["invalid", "missing"]).toContain(resolvePointer(doc, pointer).state);
      }),
    );
  });

  it("patches never pollute Object.prototype", () => {
    fc.assert(
      fc.property(fc.array(fc.oneof(hostile, fc.string({ maxLength: 4 })), { minLength: 1, maxLength: 4 }), fc.jsonValue(), (tokens, value) => {
        const path = "/" + tokens.map((t) => t.replace(/~/g, "~0").replace(/\//g, "~1")).join("/");
        applyDataPatch({}, [{ op: "add", path, value: value as never }], DEFAULT_LIMITS);
        expect(Object.keys(Object.prototype)).toEqual([]);
        expect(({} as Record<string, unknown>)["a"]).toBeUndefined();
      }),
    );
  });

  it("zero is always resolved as present", () => {
    fc.assert(
      fc.property(fc.array(fc.string({ minLength: 1, maxLength: 5 }).filter((s) => !["__proto__", "constructor", "prototype"].includes(s)), { minLength: 1, maxLength: 4 }), (tokens) => {
        let doc: unknown = 0;
        for (let i = tokens.length - 1; i >= 0; i--) doc = Object.defineProperty({}, tokens[i]!, { value: doc, enumerable: true });
        const pointer = "/" + tokens.map((t) => t.replace(/~/g, "~0").replace(/\//g, "~1")).join("/");
        expect(resolvePointer(doc, pointer)).toEqual({ state: "present", value: 0 });
      }),
    );
  });
});
