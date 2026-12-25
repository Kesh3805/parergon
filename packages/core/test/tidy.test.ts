import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { formatPointer, parsePointer } from "../src/bindings/pointer.js";
import { resolvePointer } from "../src/bindings/resolve.js";
import { tidy } from "../src/compose/tidy.js";
import { CORPUS } from "./corpus.js";
import { PUBLIC } from "./corpus-public.js";

/** The invariant: every plain value in the output is in the original, where `sourceOf` says. */
function traces(input: unknown) {
  const before = structuredClone(input);
  const { data, sourceOf } = tidy(input);
  const visit = (value: unknown, tokens: string[]): void => {
    // Blocked names are never read through a pointer.
    if (typeof value === "object" && value !== null) {
      for (const [k, v] of Object.entries(value)) if (!["__proto__", "prototype", "constructor"].includes(k)) visit(v, [...tokens, k]);
      return;
    }
    const path = formatPointer(tokens);
    const source = sourceOf(path);
    expect(source, path).toBeDefined();
    const there = resolvePointer(input, source!.path);
    if (source!.from === "key") {
      expect(there.state, path).not.toBe("missing");
      const parsed = parsePointer(source!.path);
      expect(parsed.ok && parsed.tokens.at(-1), path).toBe(value);
    } else if (value === null) expect(there.state, path).toBe("null");
    else expect(there, path).toEqual({ state: "present", value });
  };
  visit(data, []);
  expect(input).toEqual(before);
}

const data = (v: unknown) => tidy(v).data;
const reasons = (v: unknown) => tidy(v).issues.map((i) => `${i.reason} ${i.path}`);

describe("tidy: fields further down", () => {
  it("opens them, with each currency beside its own figure", () => {
    const rows = [{ id: 1, cost: { value: 5, currency: "USD" }, tax: { value: 1, currency: "EUR" } }];
    expect(data(rows)).toEqual([{ id: 1, "cost.value": 5, "cost.currency": "USD", "tax.value": 1, "tax.currency": "EUR" }]);
    expect(tidy(rows).sourceOf("/0/tax.currency")).toEqual({ path: "/0/tax/currency", from: "value" });
    traces(rows);
  });
  it("keeps zero, null and absent apart", () => {
    const rows = [{ a: { v: 0, w: null } }, { a: null }, {}, { a: {} }];
    expect(data(rows)).toStrictEqual([{ "a.v": 0, "a.w": null }, { "a.v": null, "a.w": null }, {}, {}]);
    expect(tidy(rows).sourceOf("/1/a.v")).toEqual({ path: "/1/a", from: "value" });
    expect(tidy(rows).sourceOf("/2/a.v")).toBeUndefined();
    traces(rows);
  });
  it("goes four names down, and no further", () => {
    const rows = [{ a: { b: { c: { d: 1, e: { f: 2, g: { h: 3 } } } } } }, { a: { b: null } }];
    expect(data(rows)).toEqual([{ "a.b.c.d": 1, "a.b.c.e.f": 2, "a.b.c.e.g": { h: 3 } }, { "a.b.c.d": null, "a.b.c.e.f": null, "a.b.c.e.g": null }]);
    expect(tidy(rows).sourceOf("/1/a.b.c.d")).toEqual({ path: "/1/a/b", from: "value" });
    expect(reasons(rows)).toEqual(["too-deep /*/a/b/c/e/g"]);
    traces(rows);
  });
  it("opens a list of one, and says where in the list it was", () => {
    const rows = [{ day: "a", stats: [{ metrics: { sent: 3 } }] }, { day: "b", stats: [] }, { day: "c", stats: [{ metrics: { sent: 5 } }] }];
    expect(data(rows)).toEqual([{ day: "a", "stats.metrics.sent": 3 }, { day: "b" }, { day: "c", "stats.metrics.sent": 5 }]);
    expect(tidy(rows).sourceOf("/2/stats.metrics.sent")).toEqual({ path: "/2/stats/0/metrics/sent", from: "value" });
    traces(rows);
    const keys = [{ keys: ["tent pegs"], clicks: 3 }, { keys: ["stove"], clicks: 5 }];
    expect(data(keys)).toEqual([{ keys: "tent pegs", clicks: 3 }, { keys: "stove", clicks: 5 }]);
    traces(keys);
  });
  it("never picks one of several", () => {
    const rows = [{ total: 1, status: [{ says: "late" }] }, { total: 2, status: [{ says: "good" }, { says: "closed" }] }];
    expect(data(rows)).toBe(rows);
    expect(reasons(rows)).toEqual(["a-list /*/status"]);
    const tags = [{ id: 1, tags: ["x"] }, { id: 2, tags: ["y", "z"] }];
    expect(data(tags)).toBe(tags);
  });
  it("leaves a field with two shapes", () => {
    const rows = [{ a: { x: 1 } }, { a: 3 }];
    expect(data(rows)).toBe(rows);
    expect(reasons(rows)).toEqual(["mixed-shapes /*/a"]);
  });
  it("does not overwrite a name", () => {
    const rows = [{ "amount.value": 7, amount: { value: 9 } }];
    expect(data(rows)).toBe(rows);
    expect(reasons(rows)).toEqual(["collision /*/amount"]);
    expect(reasons([{ a: { "b.c": 1 }, "a.b": { c: 2 } }])).toEqual(["collision /*/a.b"]);
  });
  it("is safe with odd names", () => {
    const rows: unknown = JSON.parse('[{"fields":{"a/b":1,"a~b":2,"__proto__":3}}]');
    expect(data(rows)).toEqual([{ "fields.a/b": 1, "fields.a~b": 2 }]);
    expect(tidy(rows).sourceOf("/0/fields.a~1b")).toEqual({ path: "/0/fields/a~1b", from: "value" });
    traces(rows);
    expect(data([{ a: { toString: 1 } }, { a: {} }])).toEqual([{ "a.toString": 1 }, {}]);
  });
  it("leaves a list that is too large", () => {
    const rows = Array.from({ length: 10_001 }, () => ({ a: { b: 1 } }));
    expect(data(rows)).toBe(rows);
    expect(reasons(rows)).toEqual(["too-large "]);
    expect(reasons([{ a: Object.fromEntries(Array.from({ length: 101 }, (_, i) => [`k${i}`, i])) }])).toEqual(["too-large /*/a"]);
  });
});

describe("tidy: column names apart from rows", () => {
  it("names the cells and drops the names", () => {
    const input = { columnHeaders: [{ name: "day" }, { name: "views" }], rows: [["2026-05-01", "812"]] };
    expect(data(input)).toEqual({ rows: [{ day: "2026-05-01", views: "812" }] });
    expect(tidy(input).sourceOf("/rows/0/views")).toEqual({ path: "/rows/0/1", from: "value" });
    expect(data({ headers: ["a"], rows: [[null]] })).toEqual({ rows: [{ a: null }] });
    traces(input);
  });
  it("reads the cells under values or data, and what is inside them", () => {
    const cells = [["Kite", { diners: 21 }], ["Marlow", { diners: 40 }]];
    const rows = [{ venue: "Kite", "mar.diners": 21 }, { venue: "Marlow", "mar.diners": 40 }];
    for (const key of ["rows", "values", "data"]) {
      const input = { name: "covers", columns: ["venue", "mar"], [key]: cells };
      expect(data(input)).toEqual({ name: "covers", [key]: rows });
      expect(tidy(input).sourceOf(`/${key}/1/mar.diners`)).toEqual({ path: `/${key}/1/1/diners`, from: "value" });
      traces(input);
    }
    // Beside headers, a list of anything else is not cells.
    for (const input of [{ columns: ["a"], values: [1, 2] }, { columns: ["a"], data: [{ a: 1 }] }]) expect(data(input)).toBe(input);
  });
  it("reads schema.fields", () => {
    const input = { schema: { fields: [{ name: "n" }] }, rows: [{ f: [{ v: "1.50" }] }] };
    expect(data(input)).toEqual({ rows: [{ n: "1.50" }] });
    expect(tidy(input).sourceOf("/rows/0/n")).toEqual({ path: "/rows/0/f/0/v", from: "value" });
    traces(input);
  });
  it("refuses bad headers", () => {
    for (const columns of [["a", "a"], ["a", ""], ["a", "constructor"], ["a", 2]]) {
      const input = { columns, rows: [[1, 2]] };
      expect(data(input)).toBe(input);
      expect(reasons(input)).toEqual(["bad-headers /columns"]);
    }
  });
  it("refuses ragged rows", () => {
    const input = { columns: ["a", "b"], rows: [[1, 2], [3]] };
    expect(data(input)).toBe(input);
    expect(reasons(input)).toEqual(["uneven-rows /rows"]);
  });
});

describe("tidy: cells without names", () => {
  const input = { prices: [[1767225600000, 45.5], [1767312000000, 47]] };
  it("says that names are missing", () => {
    expect(data(input)).toBe(input);
    expect(reasons(input)).toEqual(["no-names /prices"]);
  });
  it("takes the names it is given", () => {
    const out = tidy(input, { "/prices": ["time", "price"] });
    expect(out.data).toEqual({ prices: [{ time: 1767225600000, price: 45.5 }, { time: 1767312000000, price: 47 }] });
    expect(out.sourceOf("/prices/1/price")).toEqual({ path: "/prices/1/1", from: "value" });
    expect(out.issues).toEqual([]);
  });
  it("refuses names that do not fit", () => {
    for (const [names, reason] of [[["time"], "uneven-rows"], [["a", "a"], "bad-headers"], [["a", "__proto__"], "bad-headers"], [[], "bad-headers"]] as const) {
      const out = tidy(input, { "/prices": names });
      expect(out.data).toBe(input);
      expect(out.issues).toEqual([{ path: "/prices", reason }]);
    }
  });
});

describe("tidy: dates as names", () => {
  it("makes rows in date order", () => {
    const input = { "2026-03-02": 4, "2026-03-01": 8 };
    expect(data(input)).toEqual([{ date: "2026-03-01", value: 8 }, { date: "2026-03-02", value: 4 }]);
    expect(tidy(input).sourceOf("/0/date")).toEqual({ path: "/2026-03-01", from: "key" });
    expect(tidy(input).sourceOf("/0/value")).toEqual({ path: "/2026-03-01", from: "value" });
    traces(input);
  });
  it("takes the fields of an object, and opens them", () => {
    const input = { by: { "2026-02": { n: 2, m: { x: 1 } }, "2026-01": { n: 1, m: null } } };
    expect(data(input)).toEqual({ by: [{ date: "2026-01", n: 1, "m.x": null }, { date: "2026-02", n: 2, "m.x": 1 }] });
    traces(input);
  });
  it("leaves what is not all dates", () => {
    for (const input of [{ "2026-02-29": 4, "2026-03-01": 8 }, { "2026-03": 4, "2026-03-01": 8 }, { "2026-03-01": 4 }, { "2026-03-01": null, "2026-03-02": 1 }]) {
      expect(data(input)).toBe(input);
      expect(reasons(input)).toEqual([]);
    }
  });
  it("does not overwrite a date", () => {
    const input = { "2026-03-01": { date: "x" }, "2026-03-02": { n: 1 } };
    expect(data(input)).toBe(input);
    expect(reasons(input)).toEqual(["collision "]);
  });
});

describe("tidy, over many results", () => {
  it("gives back the same reference when nothing changes", () => {
    const input = { rows: [{ a: 1, tags: ["x"] }], meta: { total: 1 } };
    expect(data(input)).toBe(input);
    const half = { kept: [{ a: 1 }], opened: [{ a: { b: 1 } }, { c: 1 }] };
    const out = data(half) as typeof half;
    expect(out.kept).toBe(half.kept);
    expect(out.opened[1]).toBe(half.opened[1]);
  });
  it("traces every value of every payload", () => {
    for (const payload of [...Object.values(CORPUS), ...Object.values(PUBLIC).map((p) => p.data)]) traces(payload);
  });
  it("traces every value of made-up data", () => {
    const scalar = fc.oneof(fc.integer(), fc.boolean(), fc.constantFrom(null, "", "a", "2026-03-01"));
    const key = fc.constantFrom("a", "b", "a.b", "date", "value", "rows", "columns", "a/b", "~", "toString", "constructor", "__proto__", "2026-03-01", "2026-03-02");
    const object = <T>(v: fc.Arbitrary<T>) => fc.dictionary(key, v, { maxKeys: 4 });
    const row = object(fc.oneof(scalar, object(fc.oneof(scalar, fc.array(scalar, { maxLength: 2 }), fc.array(object(scalar), { maxLength: 2 }), object(object(scalar))))));
    const columns = fc.record({ columns: fc.uniqueArray(key, { minLength: 2, maxLength: 2 }), rows: fc.array(fc.array(scalar, { minLength: 2, maxLength: 2 }), { maxLength: 3 }) });
    const fields = fc.record({ schema: fc.record({ fields: fc.tuple(fc.record({ name: key })) }), rows: fc.array(fc.record({ f: fc.tuple(fc.record({ v: scalar })) }), { maxLength: 3 }) });
    const dates = fc.dictionary(fc.constantFrom("2026-03-01", "2026-03-02", "2026-03-03"), fc.oneof(scalar, row), { minKeys: 2 });
    const one = fc.oneof(scalar, fc.array(row, { maxLength: 4 }), columns, fields, dates);
    fc.assert(fc.property(fc.oneof(one, object(fc.oneof(one, object(one)))), (d) => traces(JSON.parse(JSON.stringify(d)))), { numRuns: 500 });
  });
});
