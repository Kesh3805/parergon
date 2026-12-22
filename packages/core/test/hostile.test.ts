import { expect, it } from "vitest";
import { barChart } from "../src/catalog/index.js";
import { createEngineStore, DEFAULT_LIMITS } from "../src/index.js";
import { isValidId } from "../src/protocol/guards.js";

// "__proto__" and "constructor" are refused as ids.
const NAMES = Object.getOwnPropertyNames(Object.prototype).filter((n) => isValidId(n, DEFAULT_LIMITS));

it("a very long label is cut to its room in one pass", () => {
  const data = ["a", "b", "c"].map((c, i) => ({ name: c.repeat(50_000), v: i + 1 }));
  const started = performance.now();
  const shape = JSON.stringify(barChart({ title: "T", data, x: "name", y: ["v"] } as never));
  // It took 13 seconds at a tenth of this length, and ran out of stack at a quarter.
  expect(performance.now() - started).toBeLessThan(2_000);
  expect(shape).toContain("a…");
});

it.each(NAMES)("a message called %s is a message like any other", (id) => {
  const store = createEngineStore({});
  expect(() => store.setMessage({ id, parts: [] })).not.toThrow();
  expect(store.getMessage(id)?.id).toBe(id);
});

it.each(NAMES)("a control kept under %s starts at its default", (stateKey) => {
  const store = createEngineStore({});
  store.setMessage({ id: "m", parts: [{ type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: "r", nodes: { r: { id: "r", type: "Slider", props: { label: "L", min: 1, max: 9, stateKey, defaultValue: 5 } } } } }] } as never);
  expect(store.getFrame("m", "s")?.state[stateKey]).toBe(5);
});
