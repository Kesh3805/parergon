/** What a whole answer looks like: what leads, what stands beside it, and what is said once (ADR-057). */
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { compose, describeData, leadOf, placeSurface, type DataDescriptor, type Message, type Surface } from "../src/index.js";
import { headOf, isLong, isTotal } from "../src/catalog/index.js";

const surfaceOf = (data: unknown, descriptors: readonly DataDescriptor[] = describeData(data)): Surface => compose({ messageId: "m", data, descriptors }).surface!;
/** The surface as nested types: "Stack(Kpi, Table)". */
const shape = (s: Surface, id = s.rootId): string => {
  const { type, children } = s.nodes[id]!;
  return children ? `${type}(${children.map((c) => shape(s, c)).join(", ")})` : type;
};
const rows = <T>(n: number, of: (i: number) => T) => Array.from({ length: n }, (_, i) => of(i));
const days = rows(5, (i) => ({ date: `2026-05-0${i + 1}`, high: 20 + i }));
const sentence = "Bamboo grove early, then the garden for its views over the valley";

describe("what leads", () => {
  it("facts about an answer stand beside it, wherever they were in the result", () => {
    const place = { name: "Lisbon", country: "Portugal" };
    expect(shape(surfaceOf({ place, days }))).toBe("Grid(LineChart, KeyValue)");
    expect(surfaceOf({ place, days }).nodes["lead"]!.props).toEqual({ lead: true });
    expect(shape(surfaceOf({ days, place }))).toBe("Grid(LineChart, KeyValue)");
    // With nothing to stand beside, they are the answer.
    expect(shape(surfaceOf({ place }))).toBe("KeyValue");
  });

  it("figures open, and facts go beside what follows them", () => {
    const s = surfaceOf({ company: { name: "Acme", city: "Oslo" }, now: { users: 40, teams: 3 }, days });
    expect(shape(s)).toBe("Stack(Grid(Kpi, Kpi), Grid(LineChart, KeyValue))");
  });

  it("two small parts pair up, the first of three has the width, and long or broad ones stand alone", () => {
    const small = (key: string, n = 3) => rows(n, (i) => ({ [key]: `${key} ${i}`, note: "x" }));
    expect(shape(surfaceOf({ a: small("a"), b: small("b") }))).toBe("Grid(Table, Table)");
    expect(shape(surfaceOf({ a: small("a"), b: small("b"), c: small("c") }))).toBe("Stack(Table, Grid(Table, Table))");
    expect(shape(surfaceOf({ a: small("a"), b: small("b", 20) }))).toBe("Stack(Table, Table)");
    const broad = [{ a: "x", b: "x", c: "x", d: "x", e: "x", f: "x" }];
    expect(shape(surfaceOf({ a: small("a"), b: broad }))).toBe("Stack(Table, Table)");
  });

  it("evidence is headed only where it does not name itself", () => {
    const d = (path: string, kind: "table" | "metric"): DataDescriptor => ({ path, kind, role: "evidence" });
    const data = { n: 1, a: [{ x: "p" }], b: [{ x: "q" }] };
    expect(shape(surfaceOf(data, [{ path: "/n", kind: "metric" }, d("/a", "table")]))).toBe("Stack(Kpi, Table)");
    expect(shape(surfaceOf(data, [{ path: "/n", kind: "metric" }, d("/a", "table"), d("/b", "table")]))).toBe("Stack(Kpi, Section(Table, Table))");
    expect(shape(surfaceOf(data, [{ path: "/a", kind: "table" }, d("/n", "metric")]))).toBe("Stack(Table, Section(Kpi))");
  });

  it("a layout too deep for its budget is laid flat, and keeps every part", () => {
    const data = { place: { name: "Lisbon", country: "Portugal" }, days };
    const flat = compose({ messageId: "m", data, descriptors: describeData(data), budgets: { maxDepth: 2, maxNodes: 3 } }).surface!;
    expect(shape(flat)).toBe("Grid(LineChart, KeyValue)");
    const more = { now: { a: 1, b: 2 }, ...data };
    expect(shape(compose({ messageId: "m", data: more, descriptors: describeData(more), budgets: { maxDepth: 2 } }).surface!)).toBe("Stack(Kpi, Kpi, KeyValue, LineChart)");
  });
});

describe("one form for each part", () => {
  const type = (data: unknown) => shape(surfaceOf(data));

  it("steps that count up are an order, and not an amount", () => {
    const steps = (from: number) => rows(4, (i) => ({ step: from + i, title: `Part ${i}` }));
    expect(type(steps(1))).toBe("Table");
    expect(type(steps(0))).toBe("Table");
    // Anything else under that name may be a figure.
    expect(type([{ stage: "a", step: 40 }, { stage: "b", step: 90 }])).toBe("BarChart");
  });

  it("rows compared on several things, or described in sentences, are one table", () => {
    const cars = [{ car: "A", price_usd: 5.5, range_km: 300, seats: 4 }, { car: "B", price_usd: 7, range_km: 340, seats: 2 }];
    expect(type(cars)).toBe("Table");
    // Each figure keeps its own unit.
    expect(describeData(cars)[0]!.fields).toMatchObject({ price_usd: { unit: "USD" }, range_km: { unit: "km" } });
    expect(type([{ place: "A", entry: 12, why: sentence }, { place: "B", entry: 14, why: sentence }])).toBe("Table");
    // One thing more is not several.
    expect(type([{ shop: "A", cost_usd: 5.5, orders: 3 }, { shop: "B", cost_usd: 7, orders: 4 }])).toContain("BarChart");
  });

  it("the table under a trend says its units too", () => {
    const [, table] = describeData([{ date: "2026-05-01", rain_pct: 5, sky: "Clear" }, { date: "2026-05-02", rain_pct: 60, sky: "Rain" }, { date: "2026-05-03", rain_pct: 5, sky: "Clear" }]);
    expect(table).toMatchObject({ kind: "table", role: "evidence", fields: { rain_pct: { unit: "%" } } });
  });

  it("how many there are goes unsaid beside all of them, and is said beside some, or where they are not shown", () => {
    const places = rows(3, (i) => ({ name: `P${i}` }));
    expect(describeData({ count: 3, places }).map((d) => d.path)).toEqual(["/places"]);
    expect(describeData({ count: 30, places }).map((d) => d.path)).toEqual(["/count", "/places"]);
    // It may be an amount, or a size: three metres is not three rows.
    expect(describeData({ currency: "USD", total: 3, places }).map((d) => d.path)).toContain("/total");
    expect(describeData({ length: 3, places }).map((d) => d.path)).toContain("/length");
    expect(describeData({ total: 2, tags: ["a", "b"] }).map((d) => d.path)).toEqual(["/total"]);
    expect(describeData({ total: 1, edges: [{ cursor: "x", node: { a: 1 } }] }).map((d) => d.path)).toEqual(["/total"]);
  });

  it("a price's highs and lows are money where a currency is beside them, and never without one", () => {
    const quotes = [{ month: "2026-01", close: 12.5, currency: "USD" }, { month: "2026-02", close: 13, currency: "USD" }];
    expect(type(quotes)).toBe("LineChart");
    expect(describeData(quotes)[0]!.unit).toBe("USD");
    expect(describeData({ currency: "USD", high_52w: 20.5 })[0]!.unit).toBe("USD");
    expect(describeData({ high: 20 })[0]).not.toHaveProperty("unit");
    // Whole amounts beside a code may still be cents (ADR-054).
    expect(describeData({ currency: "USD", close: 1250 })[0]).not.toHaveProperty("unit");
  });
});

describe("what several rows share", () => {
  const group = (data: readonly object[]) => describeData(data)[0]!.group;
  const trip = rows(6, (i) => ({ day: `Day ${1 + Math.floor(i / 3)}`, time: `${9 + i}:00`, plan: sentence }));

  it("is said once over them", () => {
    expect(group(trip)).toBe("day");
    const s = surfaceOf(trip);
    expect(s.nodes[s.rootId]!.props).toMatchObject({ groupBy: "day" });
    expect(group(trip.map((r) => ({ ...r, day: r.day.length })))).toBeUndefined();
  });

  it("short field names are spelled out in a table of several measures, in series and in a group", () => {
    const table = surfaceOf([{ cust_nm: "A", ship_amt_usd: 5.5, pkg_qty: 300, doors: 4 }, { cust_nm: "B", ship_amt_usd: 7, pkg_qty: 340, doors: 2 }]);
    expect((table.nodes[table.rootId]!.props["columns"] as { label: string; unit?: string }[]).map((c) => [c.label, c.unit])).toEqual([["Customer name", undefined], ["Ship amount", "USD"], ["Pkg quantity", undefined], ["Doors", undefined]]);
    const line = surfaceOf(days.map((d, i) => ({ date: d.date, in_qty_pct: 5 + i, out_qty_pct: 9 - i })));
    expect(line.nodes[line.rootId]!.props["labels"]).toEqual(["In quantity", "Out quantity"]);
    const groups = surfaceOf(trip.map(({ day, ...r }) => ({ dept: day, ...r })));
    expect((groups.nodes[groups.rootId]!.props["columns"] as object[])[0]).toMatchObject({ key: "dept", label: "Department" });
    expect(groups.nodes[groups.rootId]!.props["groupBy"]).toBe("dept");
  });

  it("only when they are together, there is more than one, and most rows share", () => {
    const say = (days: readonly (string | null)[]) => group(days.map((day, i) => ({ day, a: `a${i}`, b: `b${i}` })));
    expect(say(["x", "x", "y", "y"])).toBe("day");
    expect(say(["x", "y", "x", "y"])).toBeUndefined();
    expect(say(["x", "x", "x", "x"])).toBeUndefined();
    expect(say(["x", "x", "y", "z"])).toBeUndefined();
    expect(say(["x", "x", null, "y"])).toBeUndefined();
    // With one column left there would be a heading and a word.
    expect(group([{ day: "x", a: "1a" }, { day: "x", a: "2a" }, { day: "y", a: "3a" }, { day: "y", a: "4a" }])).toBeUndefined();
  });

  it("a host's own is used when the rows have it, and ignored when they do not", () => {
    const table = (g: string) => { const s = surfaceOf(trip, [{ path: "", kind: "table", group: g }]); return s.nodes[s.rootId]!.props["groupBy"]; };
    expect(table("time")).toBe("time");
    for (const g of ["nope", "__proto__", "constructor"]) expect(table(g)).toBeUndefined();
  });

  it("heads each run once, and names a bare number", () => {
    const by = { key: "day", label: "Day" };
    const r = [{ day: 1 }, { day: 1 }, { day: 2 }];
    expect(r.map((_, i) => headOf(r, i, by))).toEqual(["Day 1", undefined, "Day 2"]);
    expect(headOf([{ day: "2026-05-01" }], 0, by)).toBe("May 1, 2026");
    expect(headOf(r, 0, undefined)).toBeUndefined();
  });
});

it("knows words from figures, and a total from a team called Total Football", () => {
  expect([isLong("$1,234,567.00"), isLong(sentence)]).toEqual([false, true]);
  expect(["Total", "Grand total", "Subtotal", "total"].every((t) => isTotal(t, true))).toBe(true);
  expect([isTotal("Total", false), isTotal("Total Football", true), isTotal("Totals by team", true)]).toEqual([false, false, false]);
});

describe("where the figures stand among the words", () => {
  const text = (id: string, t: string) => ({ type: "text", id, text: t }) as const;
  const tool = { type: "tool", id: "t", toolName: "x", state: "complete" } as const;
  const surface: Surface = { id: "auto", revision: 0, rootId: "a", nodes: { a: { id: "a", type: "Kpi", props: {} } } };
  const answer = [{ path: "/a", kind: "metric" }] as DataDescriptor[];
  const message = (parts: readonly object[], more: Partial<Message> = {}) => ({ id: "m", parts, status: "complete", stream: "ended", data: undefined, dataRevision: 0, annotations: {}, ...more }) as Message;
  const read = (m: Message, d = answer) => placeSurface(m, surface, d).parts.map((p) => (p.type === "text" ? p.text : p.type));

  it("the first paragraph leads and the rest follows", () => {
    expect(read(message([text("a", "It rose.\n\nMostly in May.\n\n- x")]))).toEqual(["It rose.", "surface", "Mostly in May.\n\n- x"]);
    expect(read(message([text("a", "It rose.")]))).toEqual(["It rose.", "surface"]);
    expect(read(message([text("a", "## May\n\nIt rose.\n\nMore.")]))).toEqual(["## May\n\nIt rose.", "surface", "More."]);
  });

  it("an answer that opens with a list, a table or code has no sentence to lead with", () => {
    for (const t of ["- a\n\n- b", "1. a\n\n2. b", "| a |\n\nb", "```js\nx\n\ny\n```", "> a\n\nb", "$$\nx\n\ny\n$$"]) expect(read(message([text("a", t)]))).toEqual(["surface", t]);
    // Bold is not a list.
    expect(read(message([text("a", "**Up.**\n\nMore.")]))[0]).toBe("**Up.**");
  });

  it("a link keeps its address on both sides", () => {
    const [lead, rest] = leadOf("See [a][1].\n\nAnd [b][1].\n\n[1]: https://example.com");
    expect(lead).toContain("[1]: https://example.com");
    expect(rest).toContain("[1]: https://example.com");
  });

  it("what was said before a tool ran stays before it", () => {
    expect(read(message([text("a", "Let me look."), tool, text("b", "It rose.\n\nMore.")]))).toEqual(["Let me look.", "tool", "It rose.", "surface", "More."]);
    expect(read(message([text("a", "Let me look."), tool]))).toEqual(["Let me look.", "tool", "surface"]);
  });

  it("holds a place for words that are still to come, and none when the answer has ended", () => {
    expect(read(message([tool], { status: "streaming" }))).toEqual(["tool", "", "surface"]);
    expect(read(message([tool]))).toEqual(["tool", "surface"]);
  });

  it("evidence follows all the words", () => {
    expect(read(message([text("a", "It rose.\n\nMore.")]), [{ ...answer[0]!, role: "evidence" }])).toEqual(["It rose.\n\nMore.", "surface"]);
  });

  it("a refused part's gap stays between the same neighbours", () => {
    const at = (n: number) => placeSurface(message([text("a", "One.\n\nTwo."), text("b", "Three.")], { refused: [{ id: "r", at: n }] }), surface, answer).refused![0]!.at;
    expect([at(0), at(1), at(2)]).toEqual([0, 3, 4]);
  });

  it("no word is lost or said twice, whatever the text, and part ids stay different", () => {
    const words = (s: string) => s.replace(/\s+/g, "");
    fc.assert(
      fc.property(fc.array(fc.constantFrom("a", "**b**", "\n\n", "\n", "# h", "- x", "```", " ", "1. y", "| z |"), { maxLength: 14 }), fc.constantFrom("complete", "streaming"), (bits, status) => {
        const said = bits.join("");
        const { parts } = placeSurface(message([text("a", said)], { status: status as "complete" }), surface, answer);
        expect(words(parts.map((p) => (p.type === "text" ? p.text : "")).join(""))).toBe(words(said));
        expect(new Set(parts.map((p) => p.id)).size).toBe(parts.length);
      }),
      { numRuns: 500 },
    );
  });
});
