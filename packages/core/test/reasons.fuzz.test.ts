import fc from "fast-check";
import { expect, it } from "vitest";
import { compose, readResult } from "../src/index.js";

const cell = fc.oneof(fc.integer({ min: 1, max: 9000 }), fc.constantFrom("West", "North", "2026-01-01", "2026-01-02", "2026-02-01", "04/03/2026", "Total", "forecast"), fc.constant(null), fc.boolean());
const rows = fc.uniqueArray(fc.constantFrom("month", "date", "region", "orders", "visits", "price", "id"), { minLength: 1, maxLength: 5 }).chain((keys) => fc.array(fc.tuple(...keys.map(() => cell)).map((v) => Object.fromEntries(keys.map((k, i) => [k, v[i]]))), { minLength: 1, maxLength: 15 }));

it("never gives a reason against a chart that is drawn", () => {
  fc.assert(
    fc.property(rows, (data) => {
      const read = readResult(data);
      const types = Object.values(compose({ messageId: "m", data: read.data, descriptors: read.descriptors }).surface?.nodes ?? {}).map((n) => n.type);
      const against = new Set(read.reasons.map((r) => r.not));
      if (types.includes("LineChart")) expect(against.has("line")).toBe(false);
      if (types.includes("BarChart")) expect(against.has("bars")).toBe(false);
    }),
    { numRuns: 400 },
  );
});
