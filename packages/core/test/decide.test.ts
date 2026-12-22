/** Why a figure moved: the parts add up whatever the rows hold, and what is not known is said and never counted as 0. */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { attribute, attributeBetween, partsOf, JOINT, rank, sumOf, type Joint, type Variance, type VarianceFields } from "../src/decide/index.js";

const F: VarianceFields = { key: "k", before: "a", after: "b", status: "s" };
const PV: VarianceFields = { ...F, price: ["p0", "p1"], volume: ["v0", "v1"] };
const whole = (rows: readonly unknown[], fields = F, joint?: Joint) => {
  const r = attribute(rows, fields, joint ? { joint } : {});
  if (!r.ok || !r.complete) throw new Error(JSON.stringify(r));
  return r;
};
/** Exact for whole cents, however many there are. */
const cents = fc.integer({ min: -1e12, max: 1e12 }).map((n) => n / 100);
const amount = fc.oneof(cents, fc.double({ min: -1e15, max: 1e15, noNaN: true }), fc.constantFrom(0, -0, 1e-9, 0.1, 0.2, 1e15));
const plain = fc.uniqueArray(fc.record({ k: fc.string({ minLength: 1 }).filter((k) => k.trim() !== ""), a: amount, b: amount }), { minLength: 1, maxLength: 40, selector: (r) => r.k });
const status = fc.constantFrom("both", "both", "both", "new", "gone");
const sold = fc.uniqueArray(fc.record({ k: fc.integer(), p0: cents, v0: amount, p1: cents, v1: amount, s: status }), { minLength: 1, maxLength: 30, selector: (r) => r.k }).map((rows) =>
  rows.map(({ s, ...r }) => (s === "new" ? { k: r.k, s, a: null, b: r.p1 * r.v1, p1: r.p1, v1: r.v1 } : s === "gone" ? { k: r.k, s, a: r.p0 * r.v0, p0: r.p0, v0: r.v0 } : { ...r, a: r.p0 * r.v0, b: r.p1 * r.v1 })),
);

describe("properties", () => {
  it("each row's part adds up to the change, within the stated tolerance", () => {
    fc.assert(fc.property(plain, (rows) => {
      const v = whole(rows);
      expect(Math.abs(sumOf(v.effects.map((e) => e.change)) - v.change)).toBeLessThanOrEqual(v.tolerance);
      expect(Math.abs(v.before + v.change - v.after)).toBeLessThanOrEqual(v.tolerance);
      // The tolerance is a sliver of the sizes involved, not a way out.
      expect(v.tolerance).toBeLessThanOrEqual(3e-9 * rows.reduce((n, r) => n + Math.abs(r.a) + Math.abs(r.b), 0) + Number.MIN_VALUE);
    }), { numRuns: 500 });
  });

  it("price, volume, both, new and gone add up too, however the joint part is given out", () => {
    fc.assert(fc.property(sold, fc.constantFrom(...JOINT), (rows, joint) => {
      const v = whole(rows, PV, joint);
      for (const e of v.effects) {
        if (!e.split) continue;
        const { price, volume, joint: both, rounding } = e.split;
        const size = Math.abs(price) + Math.abs(volume) + Math.abs(both) + Math.abs(e.change);
        expect(Math.abs(sumOf([price, volume, both, rounding]) - e.change)).toBeLessThanOrEqual(1e-9 * size);
        if (joint !== "separate") expect(both).toBe(0);
      }
      expect(Math.abs(sumOf(partsOf(v.effects).map((c) => c.change)) - v.change)).toBeLessThanOrEqual(v.tolerance);
    }), { numRuns: 500 });
  });

  it("does not depend on the order of the rows", () => {
    fc.assert(fc.property(plain.chain((rows) => fc.tuple(fc.constant(rows), fc.shuffledSubarray(rows, { minLength: rows.length }))), ([rows, mixed]) => {
      const [x, y] = [whole(rows), whole(mixed)];
      expect(Math.abs(x.change - y.change)).toBeLessThanOrEqual(x.tolerance);
      expect(new Map(x.effects.map((e) => [e.key, e.change]))).toEqual(new Map(y.effects.map((e) => [e.key, e.change])));
    }));
  });

  it("shared half and half, going back undoes going there", () => {
    fc.assert(fc.property(fc.record({ p0: cents, p1: cents, v0: cents, v1: cents }), ({ p0, p1, v0, v1 }) => {
      const row = { k: 1, a: p0 * v0, b: p1 * v1, p0, p1, v0, v1 };
      const back = { k: 1, a: row.b, b: row.a, p0: p1, p1: p0, v0: v1, v1: v0 };
      const [there, home] = [whole([row], PV).effects[0]!.split!, whole([back], PV).effects[0]!.split!];
      const size = (Math.abs(p0) + Math.abs(p1)) * (Math.abs(v0) + Math.abs(v1));
      expect(Math.abs(there.price + home.price)).toBeLessThanOrEqual(1e-9 * size);
      expect(Math.abs(there.volume + home.volume)).toBeLessThanOrEqual(1e-9 * size);
    }));
  });

  it("ranking keeps every change: what is shown and the rest are the whole", () => {
    fc.assert(fc.property(plain, fc.integer({ min: 1, max: 12 }), (rows, most) => {
      const v = whole(rows);
      const { shown, rest, unchanged } = rank(v.effects, most);
      expect(shown.length + (rest?.count ?? 0) + unchanged).toBe(rows.length);
      expect(rest?.count).not.toBe(1);
      expect(shown.length).toBeLessThanOrEqual(most + 1);
      expect(Math.abs(sumOf([...shown.map((e) => e.change), rest?.up ?? 0, rest?.down ?? 0]) - v.change)).toBeLessThanOrEqual(v.tolerance);
      for (const [i, e] of shown.entries()) if (i > 0) expect(Math.abs(e.change)).toBeLessThanOrEqual(Math.abs(shown[i - 1]!.change));
    }));
  });

  it("one unknown value among any rows takes the total away, and no junk makes it throw or slip through", () => {
    const junk = fc.anything().filter((x) => typeof x !== "number" || !Number.isFinite(x));
    fc.assert(fc.property(plain, junk, fc.nat(), fc.boolean(), (rows, bad, n, end) => {
      const at = n % rows.length;
      const r = attribute(rows.map((row, i) => (i === at ? { ...row, [end ? "a" : "b"]: bad } : row)), F);
      expect(r.ok && r.complete).toBe(false);
      if (r.ok) {
        expect(r.unknown.map((u) => u.index)).toEqual([at]);
        expect(r.effects).toHaveLength(rows.length - 1);
        expect(r).not.toHaveProperty("change");
      }
    }), { numRuns: 500 });
    fc.assert(fc.property(fc.array(fc.anything()), (rows) => void attribute(rows, PV)));
  });
});

const only = (v: Variance) => v.effects[0]!;
const crew = { k: "Crew", a: 1000, b: 1800, p0: 10, v0: 100, p1: 12, v1: 150 };

it("splits by the three conventions, worked by hand", () => {
  // Price rose 2 on 100, volume rose 50 at 10, and 2 times 50 is both.
  expect(only(whole([crew], PV, "separate")).split).toEqual({ price: 200, volume: 500, joint: 100, rounding: 0 });
  expect(only(whole([crew], PV, "price")).split).toEqual({ price: 300, volume: 500, joint: 0, rounding: 0 });
  expect(only(whole([crew], PV)).split).toEqual({ price: 250, volume: 550, joint: 0, rounding: 0 });
  expect(whole([crew], PV).joint).toBe("split");
});

it("a row that came or went is its own part, and only when the data says so", () => {
  const v = whole([crew, { k: "New", s: "new", a: null, b: 40, p1: 4, v1: 10 }, { k: "Gone", s: "gone", a: 70, b: 0, p0: 7, v0: 10 }], PV);
  expect(v.effects.slice(1).map((e) => [e.kind, e.before, e.after, e.change, e.split])).toEqual([["new", undefined, 40, 40, undefined], ["gone", 70, undefined, -70, undefined]]);
  expect(partsOf(v.effects)).toContainEqual({ kind: "new", change: 40, rows: 1 });
  // An empty value alone may be one nobody wrote down.
  expect(attribute([{ k: "x", a: null, b: 40 }], F)).toMatchObject({ ok: true, complete: false, unknown: [{ index: 0, key: "x", side: "before", reason: "missing" }] });
  // Marked as new, and it had a value.
  expect(attribute([{ k: "x", s: "new", a: 5, b: 40 }], F)).toMatchObject({ complete: false, unknown: [{ side: "before", reason: "contradiction" }] });
  // None sold, and no price for it, says it as well.
  expect(only(whole([{ k: "x", a: null, b: 40, p0: null, v0: 0, p1: 4, v1: 10 }], PV))).toMatchObject({ kind: "new", change: 40 });
  // A recorded 0 is a value, and the row was there.
  expect(only(whole([{ k: "x", a: 0, b: 40 }]))).toMatchObject({ kind: "changed", before: 0, change: 40 });
});

it("leaves a row whole when price times volume is not its value", () => {
  expect(only(whole([{ ...crew, p0: 1000, p1: 1200 }], PV))).toMatchObject({ change: 800, whole: "does-not-multiply" });
  expect(only(whole([{ ...crew, p1: null }], PV))).toMatchObject({ change: 800, whole: "incomplete" });
  expect(only(whole([{ ...crew, b: 1801 }], PV)).split).toEqual({ price: 250, volume: 550, joint: 0, rounding: 1 });
});

it("refuses what cannot be added up", () => {
  expect(attribute([], F)).toEqual({ ok: false, reason: "no-rows" });
  expect(attribute([{ k: 7, a: 1, b: 2 }, { k: "7", a: 3, b: 4 }], F)).toEqual({ ok: false, reason: "duplicate-keys", keys: ["7"] });
  const money = { ...F, unit: "u" };
  expect(attribute([{ k: 1, a: 1, b: 2, u: "USD" }, { k: 2, a: 1, b: 2, u: "EUR" }], money)).toEqual({ ok: false, reason: "mixed-units", units: ["USD", "EUR"] });
  expect(attribute([{ k: 1, a: 1, b: 2, u: "USD" }, { k: 2, a: 1, b: 2 }], money)).toEqual({ ok: false, reason: "unit-missing", count: 1 });
  expect(attribute([{ k: 1, a: 1.7e308, b: 0 }, { k: 2, a: 1.7e308, b: 0 }], F)).toEqual({ ok: false, reason: "too-large" });
  expect(attribute([{ k: 1, a: -1.7e308, b: 1.7e308 }], F)).toEqual({ ok: false, reason: "too-large" });
  for (const bad of [NaN, Infinity, "12"]) expect(attribute([{ k: 1, a: bad, b: 2 }], F)).toMatchObject({ complete: false, unknown: [{ reason: "not-a-number" }] });
});

it("does not read what is withheld, and does not tell what it was", () => {
  const rows = [{ k: "x", a: 1, b: 987 }, { k: "y", a: 1, b: 2 }, { k: "z", a: 5, b: 654 }];
  const r = attribute(rows, F, { withheld: ["/0/b", "/2"] });
  expect(r).toMatchObject({ complete: false, unknown: [{ index: 0, key: "x", side: "after", reason: "withheld" }, { index: 2, key: undefined, side: "both", reason: "withheld" }] });
  expect(JSON.stringify(r)).not.toMatch(/987|654/);
  expect(attribute([crew], PV, { withheld: ["/0/p1"] })).toMatchObject({ complete: true, effects: [{ change: 800, whole: "incomplete" }] });
  // Every name is a name: a field called constructor is not found on a row that has none.
  expect(attribute([{ a: 1, b: 2 }], { ...F, key: "constructor" })).toMatchObject({ effects: [{ key: undefined }] });
  expect(attribute([{ k: "x", "a/b": 1, b: 2 }], { ...F, before: "a/b" }, { withheld: ["/0/a~1b"] })).toMatchObject({ complete: false });
});

it("pairs two lists by key, where being in only one means it came or went", () => {
  const [q1, q2] = [[{ n: "a", v: 10, u: "USD" }, { n: "b", v: 5, u: "USD" }], [{ n: "c", v: 7, u: "USD" }, { n: "a", v: 12, u: "USD" }]];
  const v = attributeBetween(q1, q2, { key: "n", value: "v", unit: "u" });
  expect(v).toMatchObject({ complete: true, before: 15, after: 19, change: 4, unit: "USD" });
  expect(v.ok && v.effects.map((e) => [e.key, e.kind, e.change])).toEqual([["a", "changed", 2], ["b", "gone", -5], ["c", "new", 7]]);
  const f = { key: "n", value: "v" };
  expect(attributeBetween([...q1, null], q2, f)).toEqual({ ok: false, reason: "unreadable-rows" });
  expect(attributeBetween([{ v: 1 }], q2, f)).toEqual({ ok: false, reason: "no-name" });
  expect(attributeBetween([q1[0], q1[0]], q2, f)).toEqual({ ok: false, reason: "duplicate-keys", keys: ["a"] });
  expect(attributeBetween(q1, [{ n: "a", v: 1, u: "EUR" }], { ...f, unit: "u" })).toEqual({ ok: false, reason: "mixed-units", units: ["USD", "EUR"] });
  expect(attributeBetween(q1, [{ n: "a", v: 1 }], { ...f, unit: "u" })).toEqual({ ok: false, reason: "unit-missing", count: 1 });
  // In both lists, with no value in one: not known, and not new.
  expect(attributeBetween([{ n: "a" }], [{ n: "a", v: 3 }], f)).toMatchObject({ complete: false, unknown: [{ key: "a", reason: "missing" }] });
  expect(attributeBetween([{ n: "a", p: 2, q: 3, v: 6 }], [{ n: "a", p: 3, q: 4, v: 12 }], { ...f, price: "p", volume: "q" }, { joint: "separate" })).toMatchObject({ effects: [{ split: { price: 3, volume: 2, joint: 1 } }] });
});

it("adds up without losing small amounts beside large ones", () => {
  expect(sumOf([0.1, 0.2])).toBe(0.3);
  expect(sumOf([1e16, 1, -1e16])).toBe(1);
  expect(sumOf([])).toBe(0);
  expect(whole([{ k: 1, a: 1000, b: 1000.1 }]).change).toBe(0.1);
  // Cents on eleven trillion.
  const v = whole([{ k: 1, a: 8_412_345_678_901.25, b: 9_120_345_678_901.75 }, { k: 2, a: 2_100_000_000_000.1, b: 1_890_000_000_000.35 }, { k: 3, a: 640_000_000_000, b: 655_500_000_000.05 }]);
  expect([v.before, v.after, v.change].map((n) => n.toFixed(2))).toEqual(["11152345678901.35", "11665845678902.15", "513500000000.80"]);
});
