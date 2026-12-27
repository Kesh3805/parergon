import { expect, it } from "vitest";
import { describeData } from "../src/compose/describe.js";
import { factOf, fitRows, markOf, stackable, titleOf } from "../src/catalog/format.js";

const row = (...texts: string[]) => texts.map((text) => ({ text, align: "start" }));

it("lays rows out by field when a column holds a text, or when columns do not fit", () => {
  expect(stackable([row("a", "b")])).toBe("narrow");
  expect(stackable([row("a", "x".repeat(200))])).toBe("always");
  expect(stackable([row("a")])).toBeUndefined();
  expect(stackable(Array.from({ length: 60 }, () => row("a", "x".repeat(200))))).toBeUndefined();
  expect(stackable([[{ text: "a", align: "start" }, ...Array.from({ length: 8 }, () => ({ text: "1", align: "end" }))]])).toBeUndefined();
});
it("goes back to columns once there is room for them", () => {
  const on = new Set<string>();
  const box = { clientWidth: 300, scrollWidth: 500, toggleAttribute: (n: string, v: boolean) => (v ? on.add(n) : on.delete(n)) };
  const needs = fitRows(box, "narrow");
  expect([needs, on.has("data-stack")]).toEqual([500, true]);
  fitRows({ ...box, clientWidth: 400, scrollWidth: 400 }, "narrow", needs);
  expect(on.has("data-stack")).toBe(true);
  fitRows({ ...box, clientWidth: 520, scrollWidth: 520 }, "narrow", needs);
  expect(on.has("data-stack")).toBe(false);
});
it("heads a row by its name where the first field is an id", () => {
  expect(titleOf([{ key: "event_id" }, { key: "sport" }, { key: "event" }])).toBe(2);
  expect(titleOf([{ key: "publisher" }, { key: "name" }])).toBe(0);
  expect(titleOf([{ key: "id" }, { key: "price" }])).toBe(0);
});
it("sets a status apart, and leaves a state of the union alone", () => {
  expect(markOf("status", "overdue")).toBe("danger");
  expect(markOf("order_status", "in_progress")).toBe("none");
  expect(markOf("state", "Ohio")).toBeUndefined();
  expect(markOf("title", "overdue")).toBeUndefined();
});
it("keeps the lines of a text, and gives a long list an item on each", () => {
  expect(factOf("code", "a\nb")).toMatchObject({ long: true, text: "a\nb" });
  expect(factOf("places", ["switzerland", "singapore", "germany", "japan", "hong kong", "netherlands"]).text.split("\n")).toHaveLength(6);
  expect(factOf("tags", ["a", "b"])).toMatchObject({ long: false, text: "a, b" });
});
it("takes a currency under another heading for what the figure is about", () => {
  const units = (data: object) => describeData(data).flatMap((d) => [d.unit, ...Object.values(d.fields ?? {}).map((f) => f && f.unit)]).filter(Boolean);
  expect(units({ inverse_rates: { JPY: 0.0061 }, decimals: { JPY: 0 } })).toEqual([]);
  expect(units({ converted: { JPY: 40488 } })).toContain("JPY");
});
