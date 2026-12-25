import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { compose, describeData, resolvePointer, type Fixes, type FixProblem } from "../src/index.js";

const figure = fc.integer({ min: 1_000_000, max: 900_000_000 }); // far above any number a layout has of its own
const date = fc.integer({ min: 1, max: 28 }).map((d) => `2026-03-${String(d).padStart(2, "0")}`);
const scalar = fc.oneof(figure, figure.map((n) => -n - 0.5), date, fc.boolean(), fc.constantFrom(null, "", "a", "b", "c", "12.50", "USD", "EUR", "usd", "kg", "Total"));
const key = fc.constantFrom("name", "id", "date", "month", "total", "amount", "currency", "unit", "done", "createdAt", "latencyMs", "page", "items", "data", "a/b", "~", "", "constructor", "__proto__", "0");
const row = fc.record({ name: fc.oneof(fc.string({ maxLength: 3 }), fc.constant(null)), date: fc.oneof(date, scalar), amount: fc.oneof(figure, scalar), done: fc.boolean(), currency: scalar, "a/b": scalar, "~": scalar, "": figure, constructor: scalar }, { requiredKeys: [] });
const rows = fc.oneof(fc.array(row, { maxLength: 6 }), fc.uniqueArray(fc.record({ date, name: fc.string({ maxLength: 3 }), amount: figure }), { minLength: 2, maxLength: 6, selector: (r) => r.date }));
const nested = (depth: number): fc.Arbitrary<unknown> => (depth === 0 ? scalar : fc.oneof(scalar, rows, fc.dictionary(key, nested(depth - 1), { maxKeys: 4 })));
const data = fc.oneof(rows, fc.dictionary(key, nested(4), { maxKeys: 5 })).map((d): unknown => JSON.parse(JSON.stringify(d)));

const nodesOf = (d: unknown, fixes?: Fixes) => Object.values(compose({ messageId: "m", data: d, descriptors: describeData(d, fixes) }).surface?.nodes ?? {});
const escape = (t: string) => t.replace(/~/g, "~0").replace(/\//g, "~1");
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Every place a fix can name: a key of an object, or a field of every row. */
function places(value: unknown, path = ""): { holder: string; name: string }[] {
  if (Array.isArray(value)) return value.every(isObject) ? [...new Set(value.flatMap(Object.keys))].map((name) => ({ holder: path, name })) : [];
  if (!isObject(value)) return [];
  return Object.entries(value).flatMap(([name, v]) => [{ holder: path, name }, ...places(v, `${path}/${escape(name)}`)]);
}

/** Hides one place and returns what the surface still says about it, in the given props of the nodes bound to its holder. */
function leaks(d: unknown, pick: number, props: readonly string[]): string[] {
  const all = places(d);
  if (!all.length) return [];
  const { holder, name } = all[pick % all.length]!;
  let inRows: unknown = d;
  for (const t of holder.split("/").slice(1)) inRows = (inRows as Record<string, unknown>)[t.replace(/~1/g, "/").replace(/~0/g, "~")];
  const target = `${holder}${Array.isArray(inRows) ? "/*" : ""}/${escape(name)}`;
  return nodesOf(d, { [target]: false }).flatMap((node) => {
    const bound = Object.values(node.props).map((v) => (isObject(v) ? v["path"] : undefined)).filter((p) => typeof p === "string");
    const below = `${holder}/${escape(name)}`;
    const direct = Array.isArray(inRows) ? [] : bound.filter((p) => p === below || (p as string).startsWith(`${below}/`));
    const said = bound.includes(holder) ? props.filter((prop) => [node.props[prop]].flat().some((v) => (isObject(v) ? v["key"] : v) === name)) : [];
    return [...direct, ...said].map((what) => `${node.type}.${String(what)} shows ${target}`);
  });
}

const reorder = (v: unknown, salt: number): unknown => {
  if (Array.isArray(v)) return v.map((x) => reorder(x, salt));
  if (!isObject(v)) return v;
  const rank = (k: string) => [...k].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) ^ salt, salt) >>> 0;
  return Object.fromEntries(Object.keys(v).sort((a, b) => rank(a) - rank(b)).map((k) => [k, reorder(v[k], salt)]));
};
const paths = (d: unknown) => [...new Set(describeData(d).map((x) => x.path))].sort();

describe("describeData, fuzzed", () => {
  it("never throws, and every path resolves", () => {
    fc.assert(fc.property(data, (d) => {
      for (const { path } of describeData(d)) expect(resolvePointer(d, path).state, path).toBe("present");
      nodesOf(d);
    }), { numRuns: 200 });
  });

  it("copies no number into a prop", () => {
    let drawn = 0;
    const numbers = (v: unknown): number[] => (typeof v === "number" ? [v] : typeof v === "object" && v !== null ? Object.values(v).flatMap(numbers) : []);
    fc.assert(fc.property(data, (d) => {
      const nodes = nodesOf(d);
      drawn += nodes.length;
      expect(nodes.flatMap((n) => numbers(n.props)).filter((n) => Math.abs(n) >= 1_000_000)).toEqual([]);
    }), { numRuns: 200 });
    expect(drawn).toBeGreaterThan(100);
  });

  it("is deterministic", () => {
    fc.assert(fc.property(data, (d) => {
      expect(describeData(structuredClone(d))).toEqual(describeData(d));
      expect(nodesOf(structuredClone(d))).toEqual(nodesOf(d));
    }), { numRuns: 100 });
  });

  it("keeps the same paths in any key order, within its limits", () => {
    fc.assert(fc.property(data, fc.nat(), (d, salt) => {
      const other = reorder(d, salt);
      const said = [describeData(d), describeData(other)];
      fc.pre(said.every((s) => s.length < 12 && s.filter((x) => x.kind === "metric").length + 4 < 8));
      expect(paths(other)).toEqual(paths(d));
    }), { numRuns: 100 });
  });

  it("binds nothing hidden, and lists no column or field for it", () => {
    fc.assert(fc.property(data, fc.nat(), (d, pick) => {
      expect(leaks(d, pick, ["columns", "fields", "rowKey"])).toEqual([]);
    }), { numRuns: 300 });
  });

  it("puts nothing hidden on an axis or in a list", () => {
    expect(leaks([{ name: "a", n: 1 }, { name: "b", n: 2 }], 0, ["x", "y", "label", "labelKey", "doneKey", "dateKey"])).toEqual([]);
  });

  it("reports a fix for nothing once, and changes nothing", () => {
    const fix = fc.constantFrom<Fixes[string]>(false, { label: "L" }, { unit: "USD" }, { table: true });
    fc.assert(fc.property(data, fc.nat(), fc.constantFrom("/gone", "/*/gone", "/gone/0"), fix, (d, pick, tail, what) => {
      const all = places(d);
      const at = all.length ? all[pick % all.length]!.holder + tail : tail;
      const problems: FixProblem[] = [];
      expect(describeData(d, { [at]: what }, (p) => problems.push(p))).toEqual(describeData(d));
      // What it says of the data itself, it says with and without the fix.
      expect(problems.filter((p) => !["cents-or-whole", "not-a-date", "nested-rows", "not-shown"].includes(p.reason))).toEqual([{ path: at, reason: "nothing-there" }]);
    }), { numRuns: 100 });
  });

  it("is quick on wide rows and deep objects", () => {
    const wide = Array.from({ length: 500 }, (_, r) => Object.fromEntries(Array.from({ length: 50 }, (_, c) => [`f${c}`, (r + c) % 7 === 0 ? null : c % 2 ? r * c : `v${r}`])));
    let deep: unknown = { total: 1 };
    for (let i = 0; i < 200; i++) deep = { child: deep, total: i };
    for (const d of [wide, deep]) {
      expect(nodesOf(d).length).toBeGreaterThan(0);
      // The best of five, so that a busy machine does not count as slow code.
      const times = Array.from({ length: 5 }, () => {
        const start = performance.now();
        nodesOf(d);
        return performance.now() - start;
      });
      expect(Math.min(...times)).toBeLessThan(200);
    }
  });
});
