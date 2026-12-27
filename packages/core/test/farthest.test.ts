import { expect, it } from "vitest";
import { barChart, farthest } from "../src/catalog/index.js";

const days = (...ms: (number | null)[]) => ms.map((v, i) => ({ day: `2026-11-${23 + i}`, ms: v }));
const say = (...ms: (number | null)[]) => farthest(days(...ms), "day", "ms", "ms");

it("says the value the latest one leaves out", () => {
  expect(say(388, 391, 402, 655, 430, 398, 395)).toBe("Highest 655 ms, Nov 26");
  expect(say(99, 98, 99, 12, 97, 99)).toBe("Lowest 12 ms, Nov 26");
  expect(say(5, null, 6, 30, 5, 7)).toBe("Highest 30 ms, Nov 26");
});

it("names the year when the latest is in another", () => {
  const rows = [["2025-12", 9], ["2026-01", 2], ["2026-02", 3], ["2026-03", 1], ["2026-04", 2]].map(([m, v]) => ({ m, v }));
  expect(farthest(rows, "m", "v")).toBe("Highest 9, Dec 2025");
});

it("says nothing where there is nothing to add", () => {
  expect(say(1, 2, 3, 4, 9)).toBeUndefined(); // it is the latest
  expect(say(1, 9, 1, 9, 1, 2)).toBeUndefined(); // twice: neither is the one
  expect(say(5, 5, 5, 5, 5)).toBeUndefined();
  expect(say(1, 9, 2)).toBeUndefined(); // three points can be read
});

it("keeps every name under the bars whole when they only just fit", () => {
  const data = ["West", "South", "Northeast", "Midwest", "Online only"].map((region, i) => ({ region, sales: 10 - i }));
  const at = (width: number) => {
    const c = barChart({ title: "Sales", data, x: "region", y: ["sales"] }, width);
    return c.kind === "table" ? [] : c.axis!.labels.map((l) => l.text);
  };
  expect(at(326)).toEqual(data.map((d) => d.region));
  expect(at(280).at(-1)).toMatch(/…$/);
});
