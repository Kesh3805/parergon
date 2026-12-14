import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { compose, composeRegistryDefinitions, type DataDescriptor } from "../src/compose/index.js";
import { createRegistry, DEFAULT_LIMITS, isBinding, isValidId, validateSurface, type Surface } from "../src/index.js";

const registry = createRegistry(composeRegistryDefinitions());
const SENTINEL = 777_777.125;

const month = fc.integer({ min: 1, max: 12 }).map((m) => `2026-${String(m).padStart(2, "0")}`);
const scalar = fc.oneof(fc.integer({ min: -50, max: 100 }), fc.constantFrom("a", "b", "c", "d", "e", "f", "g"), fc.boolean(), month, fc.constant(null));
const row = fc.dictionary(fc.constantFrom("t", "v", "w", "k", "label", "done", "unit", "date", "__proto__"), scalar, { maxKeys: 6 });
const value = fc.oneof(
  fc.constant(SENTINEL),
  fc.integer(),
  fc.constant(null),
  fc.array(row, { maxLength: 15 }),
  row,
  fc.string({ maxLength: 4 }),
  fc.array(fc.integer(), { maxLength: 3 }),
);
const series = fc
  .array(fc.record({ v: fc.integer({ min: 0, max: 100 }), w: fc.integer({ min: -10, max: 100 }), k: fc.constantFrom("x", "y", "z") }), { minLength: 1, maxLength: 14 })
  .map((rows) => rows.map((r, i) => ({ t: `2026-${String(i + 1).padStart(2, "0")}`, ...r })));
const data = fc.record({ a: value, b: value, c: series, d: fc.oneof(value, series), e: fc.constant(SENTINEL) }, { requiredKeys: ["a", "c", "e"] });

const descriptor: fc.Arbitrary<DataDescriptor> = fc
  .record(
    {
      path: fc.constantFrom("/a", "/b", "/c", "/d", "/e", "/a/0", "/missing", "", "bad", "/__proto__", "/a~1b"),
      kind: fc.constantFrom("metric", "series", "table", "record", "list"),
      label: fc.string({ maxLength: 8 }),
      unit: fc.constantFrom("USD", "%", "ms"),
      role: fc.constantFrom("answer", "evidence"),
      time: fc.record({ field: fc.constantFrom("t", "date", "v"), grain: fc.constantFrom("day", "week", "month", "quarter", "year") }),
      measures: fc.array(fc.constantFrom("v", "w", "t", "k"), { maxLength: 3 }),
      dimensions: fc.array(fc.constantFrom("k", "label", "x"), { maxLength: 2 }),
      key: fc.constantFrom("k", "label", "t"),
      factId: fc.constantFrom("f1", "f2", "f3"),
    },
    { requiredKeys: ["path", "kind"] },
  )
  .map((d) => d as DataDescriptor);

const budgets = fc.record(
  { maxNodes: fc.integer({ min: 1, max: 40 }), maxDepth: fc.integer({ min: 1, max: 4 }), maxChartPoints: fc.integer({ min: 0, max: 20 }), maxKpis: fc.integer({ min: 0, max: 8 }) },
  { requiredKeys: [] },
);

function depth(surface: Surface): number {
  const visit = (id: string): number => 1 + Math.max(0, ...(surface.nodes[id]!.children ?? []).map(visit));
  return visit(surface.rootId);
}

function bindings(value: unknown, out: string[]): void {
  if (isBinding(value)) out.push(value.path);
  else if (Array.isArray(value)) for (const v of value) bindings(v, out);
  else if (value && typeof value === "object") for (const v of Object.values(value)) bindings(v, out);
}

function run(params: { numRuns: number; seed?: number }) {
  const seenTypes = new Set<string>();
  let surfaces = 0;
  {
    fc.assert(
      fc.property(data, fc.array(descriptor, { minLength: 1, maxLength: 12 }), fc.option(fc.string({ maxLength: 10 }), { nil: undefined }), budgets, (d, descriptors, text, b) => {
        const input = { messageId: "m", data: d, descriptors, budgets: b, ...(text !== undefined ? { text } : {}) };
        const result = compose(input);
        expect(compose(structuredClone(input))).toEqual(result);
        if (result.intent === "TEXT_ONLY") expect(result.surface).toBeUndefined();
        const surface = result.surface;
        if (!surface) return;
        surfaces++;
        const check = validateSurface(surface, { limits: DEFAULT_LIMITS, registry, allowStaged: false });
        expect(check.diagnostics.filter((x) => x.severity === "error")).toEqual([]);
        expect(check.ok).toBe(true);
        expect(check.orphans).toEqual([]);
        expect(surface.revision).toBe(0);
        const ids = Object.keys(surface.nodes);
        expect(ids.length).toBeLessThanOrEqual(b.maxNodes ?? 40);
        expect(depth(surface)).toBeLessThanOrEqual(b.maxDepth ?? 4);
        expect(ids.filter((id) => surface.nodes[id]!.type === "Kpi").length).toBeLessThanOrEqual(b.maxKpis ?? 8);
        for (const id of ids) {
          expect(isValidId(id, DEFAULT_LIMITS)).toBe(true);
          seenTypes.add(surface.nodes[id]!.type);
        }
        const paths: string[] = [];
        for (const id of ids) bindings(surface.nodes[id]!.props, paths);
        const allowed = new Set(descriptors.map((x) => x.path));
        for (const p of paths) expect(allowed.has(p)).toBe(true);
        // Values are never copied into props or the manifest.
        expect(JSON.stringify(surface)).not.toContain(String(SENTINEL));
        expect(JSON.stringify(result.manifest)).not.toContain(String(SENTINEL));
        expect(JSON.stringify(result.diagnostics)).not.toContain(String(SENTINEL));
        // Donuts never appear for mixed or negative data, or more than 6 categories.
        for (const id of ids) {
          if (surface.nodes[id]!.type !== "DonutChart") continue;
          const entry = result.manifest.entries.find((e) => id === `d${e.index}.donut`)!;
          expect(entry.units).toBe("uniform");
          expect(entry.rowCount).toBeLessThanOrEqual(6);
          expect(entry.fields!.find((f) => f.name === entry.measures![0])!.nonNegative).toBe(true);
        }
      }),
      params,
    );
  }
  return { seenTypes, surfaces };
}

describe("compose properties", () => {
  it("every composed surface validates, respects budgets, binds only descriptor paths and is deterministic", () => {
    run({ numRuns: 400 });
  }, 60_000);

  it("the generator exercises the whole pattern library (fixed seed, so coverage is deterministic)", () => {
    const { seenTypes, surfaces } = run({ numRuns: 1000, seed: 20261214 });
    // The generator must exercise the pattern library, not only produce empty results.
    expect(surfaces).toBeGreaterThan(300); // observed 396-432 per 1000 across six seeds
    expect([...seenTypes].sort()).toEqual(expect.arrayContaining(["BarChart", "Grid", "Kpi", "KeyValue", "LineChart", "Section", "Stack", "Table"]));
  }, 60_000);
});
