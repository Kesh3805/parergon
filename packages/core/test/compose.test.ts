import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  buildManifest,
  classifyIntent,
  compose,
  composeRegistryDefinitions,
  type DataDescriptor,
  type Intent,
} from "../src/compose/index.js";
import { createRegistry, DEFAULT_LIMITS, normalizeMessage, validateSurface, type Surface } from "../src/index.js";

const registry = createRegistry(composeRegistryDefinitions());

/** Node types in depth-first pre-order from the root. */
function nodeTypes(surface: Surface | undefined): string[] {
  if (!surface) return [];
  const out: string[] = [];
  const visit = (id: string): void => {
    const node = surface.nodes[id]!;
    out.push(node.type);
    for (const child of node.children ?? []) visit(child);
  };
  visit(surface.rootId);
  return out;
}

function expectValid(surface: Surface | undefined): void {
  if (!surface) return;
  const result = validateSurface(surface, { limits: DEFAULT_LIMITS, registry, allowStaged: false });
  expect(result.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
  expect(result.ok).toBe(true);
  expect(result.orphans).toEqual([]);
}

interface Fixture {
  description: string;
  input: { messageId: string; data: unknown; descriptors: DataDescriptor[]; text?: string };
  expected: { intent: Intent; nodeTypes: string[]; diagnosticCodes?: string[] };
}

const fixtureDir = join(import.meta.dirname, "..", "fixtures", "compose");
const fixtures = readdirSync(fixtureDir)
  .filter((f) => f.endsWith(".json"))
  .sort()
  .map((f) => [f, JSON.parse(readFileSync(join(fixtureDir, f), "utf8")) as Fixture] as const);

describe("compose golden fixtures (PRD P05)", () => {
  it("has at least 8 fixtures", () => expect(fixtures.length).toBeGreaterThanOrEqual(8));
  for (const [file, fixture] of fixtures) {
    it(`${file}: ${fixture.description}`, () => {
      const result = compose(fixture.input);
      expect(result.intent).toBe(fixture.expected.intent);
      expect(nodeTypes(result.surface)).toEqual(fixture.expected.nodeTypes);
      if (fixture.expected.intent === "TEXT_ONLY") expect(result.surface).toBeUndefined();
      expectValid(result.surface);
      for (const code of fixture.expected.diagnosticCodes ?? []) expect(result.diagnostics.map((d) => d.code)).toContain(code);
      expect(result.diagnostics.filter((d) => d.severity === "error")).toEqual([]);
      // Determinism: identical (and cloned) input gives deep-equal output.
      expect(compose(structuredClone(fixture.input))).toEqual(result);
    });
  }
});

describe("buildManifest", () => {
  it("is value-free for metrics", () => {
    const data = { a: 987654.321, b: { c: 123456.789 } };
    const manifest = buildManifest(data, [
      { path: "/a", kind: "metric", label: "A", unit: "USD" },
      { path: "/b/c", kind: "metric", label: "C" },
    ]);
    const json = JSON.stringify(manifest);
    expect(json).not.toContain("987654");
    expect(json).not.toContain("123456");
    expect(manifest.entries.map((e) => [e.status, e.valueType, e.usable])).toEqual([
      ["ok", "number", true],
      ["ok", "number", true],
    ]);
  });

  it("records shape: rows, field types, time order, units, unique fields", () => {
    const data = {
      s: [
        { month: "2026-01", v: 1, region: "N" },
        { month: "2026-02", v: -2, region: "S" },
      ],
    };
    const [entry] = buildManifest(data, [{ path: "/s", kind: "series", unit: "USD", time: { field: "month", grain: "month" } }]).entries;
    expect(entry).toMatchObject({
      rowCount: 2,
      units: "uniform",
      measures: ["v"],
      dimensions: ["region"],
      time: { field: "month", valid: true, ordered: true },
      fields: [
        { name: "month", type: "date", nullable: false },
        { name: "v", type: "number", nullable: false, nonNegative: false },
        { name: "region", type: "string", nullable: false },
      ],
    });
    expect(entry!.uniqueFields).toEqual(["month", "v", "region"]);
  });

  it("detects unordered time, invalid time and non-unique keys", () => {
    const data = {
      a: [{ t: "2026-02", v: 1 }, { t: "2026-01", v: 2 }, { t: "2026-03", v: 3 }],
      b: [{ t: "yesterday", v: 1 }, { t: "2026-01", v: 2 }],
      c: [{ k: "x", v: 1 }, { k: "x", v: 2 }],
    };
    const m = buildManifest(data, [
      { path: "/a", kind: "series", unit: "u", time: { field: "t", grain: "month" } },
      { path: "/b", kind: "series", unit: "u", time: { field: "t", grain: "month" } },
      { path: "/c", kind: "table", key: "k" },
    ]);
    expect(m.entries[0]!.time).toMatchObject({ valid: true, ordered: false });
    expect(m.entries[1]!.time).toMatchObject({ valid: false });
    expect(m.entries[2]!.keyUnique).toBe(false);
    expect(m.diagnostics.map((d) => d.code)).toEqual(["value.invalid", "value.invalid", "data.invalid"]);
  });

  it("distinguishes missing, null, invalid and blocked paths; preserves zero", () => {
    const data = { zero: 0, nothing: null, text: "12", arr: [1, 2] };
    const m = buildManifest(data, [
      { path: "/zero", kind: "metric" },
      { path: "/nothing", kind: "metric" },
      { path: "/absent", kind: "metric" },
      { path: "/text", kind: "metric" },
      { path: "/__proto__/x", kind: "metric" },
      { path: "no-slash", kind: "metric" },
      { path: "/arr", kind: "table" },
    ]);
    expect(m.entries.map((e) => [e.index, e.status, e.usable])).toEqual([
      [0, "ok", true],
      [1, "null", true],
      [2, "missing", false],
      [3, "invalid", false],
      [6, "invalid", false],
    ]);
    expect(m.diagnostics.map((d) => d.code)).toEqual(["value.missing", "value.invalid", "value.invalid", "value.invalid", "data.invalid"]);
    // Diagnostics never carry data values.
    expect(JSON.stringify(m.diagnostics)).not.toContain('"12"');
  });

  it("honours loading/suppressed annotations for metrics", () => {
    const m = buildManifest({ a: 1 }, [{ path: "/a", kind: "metric" }, { path: "/b", kind: "metric" }], { annotations: { "/a": "loading", "/b": "suppressed" } });
    expect(m.entries.map((e) => [e.status, e.usable])).toEqual([
      ["loading", true],
      ["suppressed", true],
    ]);
  });

  it("does not read through accessors or prototypes", () => {
    const data = Object.defineProperty({}, "x", { get: () => 5, enumerable: true });
    const proto = Object.create({ inherited: 3 }) as object;
    const m = buildManifest({ data, proto }, [
      { path: "/data/x", kind: "metric" },
      { path: "/proto/inherited", kind: "metric" },
    ]);
    expect(m.entries.map((e) => e.status)).toEqual(["invalid", "invalid"]);
  });

  it("rejects malformed descriptors without throwing", () => {
    const m = buildManifest({}, [null, { path: 1, kind: "metric" }, { path: "/a", kind: "pie" }] as unknown as DataDescriptor[]);
    expect(m.entries).toEqual([]);
    expect(m.diagnostics).toHaveLength(3);
  });
});

describe("classifyIntent", () => {
  const intent = (data: unknown, descriptors: DataDescriptor[], text?: string): Intent =>
    classifyIntent(buildManifest(data, descriptors), text === undefined ? {} : { text });

  it("TEXT_ONLY without descriptors, even with numeric prose", () => {
    expect(intent({}, [], "Revenue was 5")).toBe("TEXT_ONLY");
  });

  it("precedence: TREND > BREAKDOWN > COMPARISON > PLAN > METRIC > DETAIL", () => {
    const data = {
      m: 1,
      rec: { a: 1 },
      plan: [{ title: "x", done: false }],
      cmp: [{ k: "a", v: -1 }, { k: "b", v: 2 }],
      brk: [{ k: "a", v: 1 }, { k: "b", v: 2 }],
      trend: [{ t: "2026-01", v: 1 }, { t: "2026-02", v: 2 }],
    };
    const metric: DataDescriptor = { path: "/m", kind: "metric" };
    const record: DataDescriptor = { path: "/rec", kind: "record" };
    const plan: DataDescriptor = { path: "/plan", kind: "list" };
    const cmp: DataDescriptor = { path: "/cmp", kind: "table", key: "k", unit: "u" };
    const brk: DataDescriptor = { path: "/brk", kind: "table", key: "k", unit: "u" };
    const trend: DataDescriptor = { path: "/trend", kind: "series", unit: "u", time: { field: "t", grain: "month" } };
    expect(intent(data, [record])).toBe("DETAIL");
    expect(intent(data, [record, metric])).toBe("METRIC");
    expect(intent(data, [record, metric, plan])).toBe("PLAN");
    expect(intent(data, [record, metric, plan, cmp])).toBe("COMPARISON");
    expect(intent(data, [record, metric, plan, cmp, brk])).toBe("BREAKDOWN");
    expect(intent(data, [record, metric, plan, cmp, brk, trend])).toBe("TREND");
  });

  it("a trend needs one unit on its axis, ordered time and ≥ 2 points", () => {
    const rows = [{ t: "2026-01", v: 1 }, { t: "2026-02", v: 2 }];
    const time = { field: "t", grain: "month" } as const;
    expect(intent({ s: rows }, [{ path: "/s", kind: "series", time }])).toBe("TREND");
    expect(intent({ s: rows.map((r) => ({ ...r, w: 1 })) }, [{ path: "/s", kind: "series", time }])).toBe("COMPARISON");
    expect(intent({ s: rows.map((r, i) => ({ ...r, unit: i ? "kg" : "km" })) }, [{ path: "/s", kind: "series", time }])).toBe("DETAIL");
    expect(intent({ s: [rows[1]!, rows[0]!, { t: "2026-03", v: 3 }] }, [{ path: "/s", kind: "series", unit: "u", time }])).toBe("COMPARISON");
    expect(intent({ s: [...rows].reverse() }, [{ path: "/s", kind: "series", unit: "u", time }])).toBe("TREND");
    expect(intent({ s: rows.slice(0, 1) }, [{ path: "/s", kind: "series", unit: "u", time: { field: "t", grain: "month" } }])).toBe("DETAIL");
  });

  it("evidence-only data with prose is EXPLAIN; without prose it is classified", () => {
    const d: DataDescriptor[] = [{ path: "/m", kind: "metric", role: "evidence" }];
    expect(intent({ m: 1 }, d, "Because…")).toBe("EXPLAIN");
    expect(intent({ m: 1 }, d)).toBe("METRIC");
  });

  it("a breakdown needs role answer", () => {
    const data = { b: [{ k: "a", v: 1 }, { k: "b", v: 2 }] };
    expect(intent(data, [{ path: "/b", kind: "table", key: "k", unit: "u" }])).toBe("BREAKDOWN");
    expect(intent(data, [{ path: "/b", kind: "table", key: "k", unit: "u", role: "evidence" }])).toBe("COMPARISON");
  });
});

describe("compose", () => {
  it("binds values instead of copying them; labels and units come from descriptors", () => {
    const result = compose({ messageId: "m", data: { r: 5 }, descriptors: [{ path: "/r", kind: "metric", label: "Revenue", unit: "USD" }] });
    expect(result.surface).toEqual({
      id: "auto",
      revision: 0,
      rootId: "d0.kpi",
      nodes: { "d0.kpi": { id: "d0.kpi", type: "Kpi", props: { label: "Revenue", value: { path: "/r" }, unit: "USD" } } },
    });
  });

  it("uses the path's last token when no label is given", () => {
    const result = compose({ messageId: "m", data: { stats: { orders: 5 } }, descriptors: [{ path: "/stats/orders", kind: "metric" }] });
    expect(result.surface!.nodes["d0.kpi"]!.props["label"]).toBe("orders");
  });

  it("emits the documented chart props", () => {
    const trend = compose({
      messageId: "m",
      data: { s: [{ t: "2026-01", v: 1, w: 2 }, { t: "2026-02", v: 2, w: 3 }] },
      descriptors: [{ path: "/s", kind: "series", label: "S", unit: "ms", time: { field: "t", grain: "month" } }],
      surfaceId: "chart-1",
    });
    expect(trend.surface!.id).toBe("chart-1");
    expect(trend.surface!.nodes["d0.line"]!.props).toEqual({ title: "S", data: { path: "/s" }, x: "t", xLabel: "T", y: ["v", "w"], unit: "ms", labels: ["V", "W"] });

    const breakdown = compose({ messageId: "m", data: { b: [{ k: "a", v: 1 }, { k: "b", v: 2 }] }, descriptors: [{ path: "/b", kind: "table", label: "B", key: "k", unit: "%" }] });
    expect(breakdown.surface!.nodes["d0.donut"]!.props).toEqual({ title: "B", data: { path: "/b" }, label: "k", value: "v", unit: "%" });

    const table = compose({ messageId: "m", data: { b: [{ k: "a", v: 1, w: true }] }, descriptors: [{ path: "/b", kind: "table", label: "B", key: "k", unit: "%" }] });
    expect(table.surface!.nodes["d0.table"]!.props).toEqual({
      caption: "B",
      rows: { path: "/b" },
      columns: [
        { key: "k", label: "K", align: "start" },
        { key: "v", label: "V", unit: "%", align: "end" },
        { key: "w", label: "W", align: "start" },
      ],
      rowKey: "k",
    });
  });

  it("keeps the table under bars that leave a column out", () => {
    const rows = [{ k: "a", v: 1, note: "x" }, { k: "b", v: -2, note: "y" }];
    const drawn = (t: unknown) => nodeTypes(compose({ messageId: "m", data: { t }, descriptors: [{ path: "/t", kind: "table", key: "k", measures: ["v"], unit: "u" }] }).surface);
    expect(drawn(rows)).toEqual(["Card", "BarChart", "Table"]);
    expect(drawn(rows.map(({ k, v }) => ({ k, v })))).toEqual(["BarChart"]);
  });

  it("puts one figure and the charts in its unit on one card, within the budgets", () => {
    const data = { total: 30, by: [{ month: "2026-01", v: 10 }, { month: "2026-02", v: 20 }] };
    const drawn = (unit: string | undefined, budgets = {}) =>
      nodeTypes(compose({ messageId: "m", data, budgets, descriptors: [{ path: "/total", kind: "metric", ...(unit ? { unit } : {}) }, { path: "/by", kind: "series", time: { field: "month", grain: "month" }, measures: ["v"], unit: "USD" }] }).surface);
    expect(drawn("USD")).toEqual(["Card", "Kpi", "LineChart"]);
    expect(drawn("EUR")).toEqual(["Stack", "Kpi", "LineChart"]);
    expect(drawn(undefined)).toEqual(["Stack", "Kpi", "LineChart"]);
  });

  it("never draws a BarChart for more than 12 rows or without a shared unit", () => {
    const rows = Array.from({ length: 13 }, (_, i) => ({ k: `c${i}`, v: i }));
    expect(nodeTypes(compose({ messageId: "m", data: { t: rows }, descriptors: [{ path: "/t", kind: "table", key: "k", unit: "u" }] }).surface)).toEqual(["Table"]);
    expect(nodeTypes(compose({ messageId: "m", data: { t: rows.slice(0, 3) }, descriptors: [{ path: "/t", kind: "table", key: "k" }] }).surface)).toEqual(["BarChart"]);
    expect(nodeTypes(compose({ messageId: "m", data: { t: rows.slice(0, 3).map((r) => ({ ...r, w: 1 })) }, descriptors: [{ path: "/t", kind: "table", key: "k" }] }).surface)).toEqual(["Table"]);
  });

  it("falls back to a Table when a trend exceeds maxChartPoints", () => {
    const rows = Array.from({ length: 20 }, (_, i) => ({ t: 2000 + i, v: i }));
    const result = compose({ messageId: "m", data: { s: rows }, descriptors: [{ path: "/s", kind: "series", unit: "u", time: { field: "t", grain: "year" } }], budgets: { maxChartPoints: 10 } });
    expect(result.intent).toBe("TREND");
    expect(nodeTypes(result.surface)).toEqual(["Table"]);
  });

  it("enforces maxKpis, maxNodes and maxDepth", () => {
    const data = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`m${i}`, i]));
    const descriptors: DataDescriptor[] = Object.keys(data).map((k) => ({ path: `/${k}`, kind: "metric" }));
    const kpis = compose({ messageId: "m", data, descriptors });
    expect(nodeTypes(kpis.surface).filter((t) => t === "Kpi")).toHaveLength(8);
    expect(kpis.diagnostics.map((d) => d.code)).toContain("surface.too-many-nodes");

    const small = compose({ messageId: "m", data, descriptors, budgets: { maxNodes: 4 } });
    expect(Object.keys(small.surface!.nodes).length).toBeLessThanOrEqual(4);
    expectValid(small.surface);

    const evidence: DataDescriptor[] = [...descriptors.slice(0, 2), ...descriptors.slice(2, 4).map((d) => ({ ...d, role: "evidence" as const }))];
    const deep = compose({ messageId: "m", data, descriptors: evidence });
    expect(nodeTypes(deep.surface)).toEqual(["Stack", "Grid", "Kpi", "Kpi", "Section", "Grid", "Kpi", "Kpi"]);
    const shallow = compose({ messageId: "m", data, descriptors: evidence, budgets: { maxDepth: 3 } });
    expect(nodeTypes(shallow.surface)).toEqual(["Stack", "Kpi", "Kpi", "Section", "Kpi", "Kpi"]);
    const flatter = compose({ messageId: "m", data, descriptors: evidence, budgets: { maxDepth: 2 } });
    expect(nodeTypes(flatter.surface)).toEqual(["Stack", "Kpi", "Kpi"]);
    const flat = compose({ messageId: "m", data, descriptors: evidence, budgets: { maxDepth: 1 } });
    expect(nodeTypes(flat.surface)).toEqual(["Kpi"]);
  });

  it("returns no surface for an invalid surfaceId", () => {
    const result = compose({ messageId: "m", data: { a: 1 }, descriptors: [{ path: "/a", kind: "metric" }], surfaceId: "__proto__" });
    expect(result.surface).toBeUndefined();
    expect(result.diagnostics.map((d) => d.code)).toContain("surface.invalid");
  });

  it("does not merge rows with ambiguous keys", () => {
    const result = compose({ messageId: "m", data: { t: [{ k: "a", v: 1 }, { k: "a", v: 2 }] }, descriptors: [{ path: "/t", kind: "table", key: "k", unit: "u" }] });
    expect(nodeTypes(result.surface)).toEqual(["Table"]);
    expect(result.surface!.nodes["d0.table"]!.props["rowKey"]).toBeUndefined();
  });

  it("plans: Timeline for dated items without a status", () => {
    const result = compose({ messageId: "m", data: { l: [{ name: "Kickoff", date: "2026-05-01" }, { name: "Launch", date: "2026-06-01" }] }, descriptors: [{ path: "/l", kind: "list", label: "Milestones" }] });
    expect(result.intent).toBe("PLAN");
    expect(result.surface!.nodes["d0.timeline"]!.props).toEqual({ title: "Milestones", items: { path: "/l" }, labelKey: "name", dateKey: "date" });
  });

  it("composed surfaces are accepted by normalizeMessage with the compose registry", () => {
    const input = { messageId: "msg-1", data: { r: 1, s: [{ t: "2026-01", v: 1 }, { t: "2026-02", v: 2 }] }, descriptors: [{ path: "/r", kind: "metric" }, { path: "/s", kind: "series", unit: "u", time: { field: "t", grain: "month" } }] } as const;
    const { surface } = compose({ ...input, descriptors: [...input.descriptors] as DataDescriptor[] });
    const result = normalizeMessage({ id: "msg-1", parts: [{ type: "text", id: "text-0", text: "Here" }, { type: "surface", id: surface!.id, surface }], data: input.data }, { limits: DEFAULT_LIMITS, registry });
    expect(result.ok).toBe(true);
  });
});

describe("humanize (column labels)", () => {
  it("reformats field names without inventing words", async () => {
    const { humanize } = await import("../src/compose/index.js");
    expect(humanize("createdAt")).toBe("Created at");
    expect(humanize("created_at")).toBe("Created at");
    expect(humanize("id")).toBe("ID");
    expect(humanize("userId")).toBe("User ID");
    expect(humanize("title")).toBe("Title");
    expect(humanize("p95-latency")).toBe("P95 latency");
    expect(humanize("")).toBe("");
  });
});
