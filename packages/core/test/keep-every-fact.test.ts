import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { formatCell, formatField, formatNumber, headOf } from "../src/catalog/format.js";
import { compose, readResult, resolvePointer, tidy } from "../src/index.js";

type Column = { key: string; label: string; unit?: string };
const columnsIn = (result: unknown) => {
  const { data, descriptors } = readResult(result);
  const { surface } = compose({ messageId: "m", data, descriptors });
  const found: Column[] = [];
  JSON.stringify(surface, (_, v) => {
    for (const k of ["columns", "fields"]) if (v && Array.isArray(v[k])) found.push(...v[k]);
    return v;
  });
  return found.map((c) => c.key);
};

describe("every fact is shown", () => {
  it("keeps the currency of rows paid in different ones", () => {
    const rows = [{ invoice: "A-1", client: "Oslo Tak", amount: 1200, currency: "NOK" }, { invoice: "A-2", client: "Lund Bygg", amount: 900, currency: "SEK" }];
    expect(columnsIn({ invoices: rows })).toContain("currency");
  });
  it("keeps a list of plain values in a record and in rows", () => {
    expect(columnsIn({ recipe: "Dal", minutes: 35, allergens: ["mustard", "celery"] })).toContain("allergens");
    expect(columnsIn([{ course: "Pottery", places: 4, days: ["Mon", "Wed"] }, { course: "Life drawing", places: 9, days: [] }, { course: "Etching", places: 2, days: ["Fri"] }])).toContain("days");
  });
  it("keeps records inside rows", () => {
    expect(columnsIn([{ van: "V1", km: 210, stops: [{ town: "Bray", late: true }, { town: "Cobh", late: false }], fuel: [{ l: 9 }] }, { van: "V2", km: 90, stops: [], fuel: [] }])).toContain("stops");
  });
  it("writes lists and records as people read them", () => {
    expect(formatCell(["mustard", 2, null])).toBe("mustard, 2, —");
    expect(formatCell([])).toBe("None");
    expect(formatCell([{ town: "Bray", late: true, due_at: "2026-03-05" }, { town: "Cobh", late: false }])).toBe("Town: Bray, Late: Yes, Due at: Mar 5, 2026; Town: Cobh, Late: No");
    expect(formatCell(Array.from({ length: 30 }, (_, i) => `t${i}`))).toMatch(/, t11 and 18 more$/);
  });
});

describe("a number is not rounded into another", () => {
  it.each([[0.9987, "0.9987"], [0.0175, "0.0175"], [1.0842, "1.0842"], [0.99996, "0.99996"], [0.000031, "0.000031"], [-0.0042, "−0.0042"], [0.1 + 0.2, "0.3"], [2 / 3, "0.6667"], [14 / 3, "4.67"], [100 / 3, "33.33"], [33.3333333333, "33.33"], [182.3456, "182.3456"], [1.27346, "1.27346"], [53.3703842, "53.3703842"], [2.7e-7, "0.00000027"], [1234567.891, "1,234,567.891"], [0, "0"]])("%s", (n, text) => expect(formatNumber(n)).toBe(text));
  it("shows a price below a cent", () => {
    expect(formatNumber(0.0025, "USD")).toBe("$0.0025");
    expect(formatNumber(0.5, "USD")).toBe("$0.50");
  });
  it("writes years in a range as years", () => {
    const { fields } = readResult({ hall: "Usher", built_from: 1871, valid_to: 2031, copied_to: 12500 }).descriptors[0]!;
    expect(fields).toEqual({ built_from: { unit: "plain" }, valid_to: { unit: "plain" }, copied_to: { unit: "plain" } });
    expect(formatField("built_from", 1871, "plain")).toBe("1871");
  });
});

describe("real answers", () => {
  it("draws times and figures that come as lists side by side", () => {
    const result = { place: "Cork", hourly: { time: ["2026-06-01", "2026-06-02", "2026-06-03"], wind_speed: [12, 14.5, null] } };
    const { data, descriptors } = readResult(result);
    expect(descriptors.find((d) => d.path === "/hourly")).toMatchObject({ kind: "series" });
    expect(data).toMatchObject({ hourly: [{ time: "2026-06-01", wind_speed: 12 }, {}, { wind_speed: null }] });
    expect(tidy(result).sourceOf("/hourly/1/wind_speed")).toEqual({ path: "/hourly/wind_speed/1", from: "value" });
  });
  it("does not join lists that only happen to be as long", () => {
    const result = { pros: ["light", "cheap"], cons: ["noisy", "slow"] };
    expect(readResult(result).data).toBe(result);
    expect(columnsIn(result)).toEqual(["pros", "cons"]);
  });
  it("keeps big figures big beside a list, and says the list", () => {
    const { descriptors } = readResult({ visitors: 812, returning: 44, pages: ["/a", "/b"] });
    expect(descriptors.map((d) => d.kind)).toEqual(["metric", "metric", "record"]);
    expect(columnsIn({ visitors: 812, returning: 44, pages: ["/a", "/b"] })).toEqual(["pages"]);
  });
  it("leaves out a column that is empty in every row", () => {
    expect(columnsIn([{ plot: "A", size: 3, notes: [], extra: {} }, { plot: "B", size: 5, notes: [], extra: {} }])).toEqual(expect.not.arrayContaining(["notes", "extra"]));
  });
  it("keeps a list inside a record inside a row", () => {
    expect(columnsIn([{ id: 1, owner: { name: "Ida", pets: ["cat", "dog"] } }, { id: 2, owner: { name: "Per", pets: ["hen"] } }])).toContain("owner.pets");
  });
});

/** All a reader could read: every cell, fact and figure of the layout, as the components write them. */
function textOf(result: unknown): { text: string; told: boolean } {
  let told = false;
  const { data, descriptors } = readResult(result, { onProblem: () => (told = true) });
  const { surface, diagnostics } = compose({ messageId: "m", data, descriptors });
  const at = (v: unknown) => (typeof v === "object" && v !== null && "path" in v ? (resolvePointer(data, v.path as string) as { value?: unknown }).value : v);
  const text = Object.values(surface?.nodes ?? {}).flatMap(({ type, props }) => {
    if (/^(Stack|Grid|Card|Section)$/.test(type)) return [];
    const value = at(props["rows"] ?? props["data"] ?? props["items"] ?? props["value"]);
    const keys = ((props["columns"] ?? props["fields"]) as Column[] | undefined)?.map((c) => c.key) ?? Object.values(props).filter((v): v is string => typeof v === "string");
    return typeof value === "object" && value !== null ? [value].flat().flatMap((row) => keys.map((k) => formatField(k, (row as Record<string, unknown>)?.[k]))) : [formatCell(value)];
  });
  return { text: ` ${text.join(" ")} `, told: told || diagnostics.length > 0 };
}

it("shows every value of any result, or says that it did not", () => {
  const { json } = fc.letrec((tie) => ({
    leaf: fc.constantFrom("word", "word", null, true),
    list: fc.array(tie("leaf"), { maxLength: 4 }),
    rows: fc.tuple(fc.integer({ min: 1, max: 3 }), tie("record")).map(([n, r]) => Array.from({ length: n }, () => r)),
    record: fc.dictionary(fc.constantFrom("name", "owner", "tags", "stops", "state", "note", "plan"), fc.oneof({ depthSize: "small", withCrossShrink: true }, tie("leaf"), tie("list"), tie("record"), tie("rows")), { minKeys: 1, maxKeys: 4 }),
    json: fc.oneof(tie("record"), tie("rows")),
  }));
  fc.assert(
    fc.property(json, (shape) => {
      let n = 0;
      const words: string[] = [];
      const result: unknown = JSON.parse(JSON.stringify(shape), (_, v) => (v === "word" ? (words.push(`w${++n}x`), words.at(-1)) : v));
      const { text, told } = textOf(result);
      const lost = words.filter((w) => !text.includes(w));
      if (!told) expect(lost).toEqual([]);
    }),
    { numRuns: 2000 },
  );
}, 30_000);

describe("records under ids, and moments in seconds", () => {
  const boats = { b17: { name: "Tern", length_m: 9 }, b20: { name: "Skua", length_m: 12, note: "in dock" }, b31: { name: "Gannet", length_m: 7 } };
  it("reads records kept under ids as rows, and can say where each value was", () => {
    const { data, sourceOf } = tidy({ harbour: "Leith", boats });
    expect(data).toMatchObject({ boats: [{ id: "b17", name: "Tern" }, { id: "b20", note: "in dock" }, { id: "b31" }] });
    expect(sourceOf("/boats/1/note")).toEqual({ path: "/boats/b20/note", from: "value" });
    expect(sourceOf("/boats/1/id")).toEqual({ path: "/boats/b20", from: "key" });
  });
  it.each([
    ["parts of one record", { user: { name: "Al" }, address: { city: "Rome" }, plan: { tier: "pro" } }],
    ["one size in several units", { metres: { min: 3, max: 9 }, feet: { min: 9.8, max: 29.5 }, miles: { min: 0.001, max: 0.005 } }],
  ])("leaves %s as it is", (_, size) => expect(tidy({ size }).data).toEqual({ size }));
  it("writes a moment in seconds or milliseconds as a date, and a length of time as a number", () => {
    const notes = (o: object) => readResult({ ref: "x", ...o }).descriptors[0]!.fields;
    expect(notes({ renews_at: 1893456000 })).toEqual({ renews_at: { unit: "epoch" } });
    expect(notes({ total_time: 1893456000 })).toEqual({ total_time: { unit: "plain" } });
    expect(notes({ visits_per_day: 1893456000 })).toEqual({ visits_per_day: { unit: "plain" } });
    expect(formatCell(1893456000, "epoch")).toBe("Jan 1, 2030, 00:00 UTC");
    expect(formatCell(1e300, "epoch")).toBe("—");
    expect(formatCell(1893456000000, "epoch")).toBe("Jan 1, 2030, 00:00 UTC");
  });
});

describe("rows inside rows", () => {
  const kilns = [
    { kiln: "North", fired: 31, pots: [{ glaze: "ash", cone: 9, marks: [{ by: "Io" }, { by: "Una" }] }, { glaze: "salt", cone: 10, marks: [] }] },
    { kiln: "South", fired: 12, pots: [] },
    { kiln: "East", fired: 8, pots: [{ glaze: "ash", cone: 6, marks: [] }] },
  ];
  it("are one row each, under a heading that says once what is the outer row's own", () => {
    const { data, descriptors } = readResult({ kilns });
    expect((data as never as { kilns: unknown[] }).kilns).toHaveLength(4);
    expect(descriptors).toMatchObject([{ kind: "table", group: "kiln", measures: [], fields: { kiln: { group: true }, fired: { group: true } } }]);
    const { surface } = compose({ messageId: "m", data, descriptors });
    const table = Object.values(surface!.nodes).find((n) => n.type === "Table")!.props as unknown as { groupBy: string; columns: (Column & { group?: boolean })[] };
    expect(table.groupBy).toBe("kiln");
    expect(table.columns.filter((c) => !c.group).map((c) => c.label)).toEqual(["Glaze", "Cone", "Marks"]);
    const rows = (data as never as { kilns: Record<string, unknown>[] }).kilns;
    const more = table.columns.filter((c) => c.group && c.key !== "kiln");
    expect(rows.map((_, i) => headOf(rows, i, table.columns[0], more))).toEqual(["North · Fired: 31", undefined, "South · Fired: 12", "East · Fired: 8"]);
  });
  it("can say where each value was", () => {
    const { sourceOf } = tidy({ kilns });
    expect(sourceOf("/kilns/1/pots.glaze")).toEqual({ path: "/kilns/0/pots/1/glaze", from: "value" });
    expect(sourceOf("/kilns/3/fired")).toEqual({ path: "/kilns/2/fired", from: "value" });
    expect(sourceOf("/kilns/3/pots.cone")).toEqual({ path: "/kilns/2/pots/0/cone", from: "value" });
  });
  it.each([
    ["when two outer rows start alike", [{ day: "Mon", jobs: [{ a: 1 }, { a: 2 }] }, { day: "Mon", jobs: [{ a: 3 }] }]],
    ["when there are two lists", [{ day: "Mon", jobs: [{ a: 1 }, { a: 2 }], calls: [{ b: 1 }] }]],
  ])("stay in their row %s", (_, rows) => expect((tidy(rows).data as unknown[]).length).toBe(rows.length));
});

describe("numbers that are not amounts", () => {
  it("get no comma, whatever their name is, and keep one where they have a unit or a part", () => {
    const fields = readResult({ of: "x", port: 5060, cost_centre: 4410, visitors: 40213, load_kg: 1200, odd: 12345.5, few: 12 }).descriptors[0]!.fields;
    expect(fields).toEqual({ port: { unit: "plain" }, cost_centre: { unit: "plain" }, visitors: { unit: "plain" }, load_kg: { label: "Load", unit: "kg" } });
    expect(formatField("x", [2026, 5060, -4100])).toBe("2026, 5060, \u22124100".replace("4100", "4,100"));
  });
  it("reads power, temperature, area, speed and length from the end of a name", () => {
    const units = readResult({ of: "x", power_kw: 3, temp_c: 21, area_m2: 40, speed_kmh: 90, width_cm: 5, plan_c: 7 }).descriptors[0]!.fields;
    expect(units).toMatchObject({ power_kw: { label: "Power", unit: "kW" }, temp_c: { label: "Temp", unit: "°C" }, area_m2: { label: "Area", unit: "m²" }, speed_kmh: { label: "Speed", unit: "km/h" }, width_cm: { label: "Width", unit: "cm" } });
    expect(units.plan_c?.unit).not.toBe("°C");
  });
  const notes = (o: object) => readResult({ of: "x", ...o }).descriptors[0]!.fields;
  it("never get a comma", () => {
    expect(notes({ year_opened: 1874, launched: 1902, dealer_no: 770214, lat: 41.90278, floor_area: 2450 })).toEqual({ year_opened: { unit: "plain" }, launched: { unit: "plain" }, dealer_no: { unit: "plain" }, lat: { unit: "plain" }, floor_area: { unit: "plain" } });
  });
  it("get their comma back from a fix that says they have no unit", () => {
    const { data, descriptors } = readResult({ who: "A", visitors: 40213 }, { fixes: { "/visitors": { unit: null } } });
    const fields = Object.values(compose({ messageId: "m", data, descriptors }).surface!.nodes).flatMap((n) => (n.props["fields"] ?? []) as Column[]);
    expect(formatField("visitors", 40213, fields.find((f) => f.key === "visitors")!.unit)).toBe("40,213");
  });
  it("leave prices alone", () => {
    const { descriptors } = readResult({ hire: [{ boat: "Tern", price: 1800, price_confirmed: 1950.5, currency: "EUR" }, { boat: "Skua", price: 1600.25, price_confirmed: 1700, currency: "EUR" }] });
    expect(descriptors).toMatchObject([{ unit: "EUR", measures: ["price", "price_confirmed"], fields: { currency: false } }]);
  });
  it("keep a field that only later rows have where those rows have it", () => {
    expect(columnsIn([{ dish: "Pie", grams: 3 }, { dish: "Pie", cut: "small", grams: 2 }])).toEqual(["dish", "cut", "grams"]);
  });
});
