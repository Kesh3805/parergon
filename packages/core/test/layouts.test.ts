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
    expect(describeData({ total: 2, tags: ["a", "b"] }).map((d) => d.path)).toEqual(["/total", ""]);
    expect(describeData({ total: 1, edges: [{ cursor: "x", node: { a: 1 } }] }).map((d) => d.path)).toEqual(["/total"]);
  });

  describe("a record says its units with its values", () => {
    const facts = (data: unknown) => {
      const node = Object.values(compose({ messageId: "m", data, descriptors: describeData(data) }).surface!.nodes).find((n) => n.type === "KeyValue")!;
      return Object.fromEntries((node.props["fields"] as { key: string; label: string; unit?: string }[]).map((f) => [f.key, `${f.label}${f.unit ? `, ${f.unit}` : ""}`]));
    };

    it("sizes, and other units a name ends in", () => {
      expect(facts({ plan: "Pro", storage_gb: 50, upload_kb: 3, sentMB: 9, archive_tb: 2, latency_ms: 20 })).toEqual({ plan: "Plan", storage_gb: "Storage, GB", upload_kb: "Upload, kB", sentMB: "Sent, MB", archive_tb: "Archive, TB", latency_ms: "Latency, ms" });
      const plans = [{ plan: "A", storage_gb: 5, seats: 3 }, { plan: "B", storage_gb: 9, seats: 4 }];
      expect(describeData(plans)[0]!.fields).toMatchObject({ storage_gb: { label: "Storage" } });
    });

    it("what an amount is for is not its unit, and a country is not a size", () => {
      expect(facts({ plan: "Pro", price_per_gb: 0.25, currency: "USD" })).toEqual({ plan: "Plan", price_per_gb: "Price per gb, USD" });
      expect(facts({ plan: "Pro", price_per_gb: 0.25, revenue_gb: 12.5, users_gb: 40 })).toEqual({ plan: "Plan", price_per_gb: "Price per gb", revenue_gb: "Revenue gb", users_gb: "Users gb" });
      expect(JSON.stringify(describeData([{ plan: "A", price_per_gb: 0.5 }, { plan: "B", price_per_gb: 0.75 }]))).not.toContain('"GB"');
    });

    it("leaves out a currency that every amount carries as a sign", () => {
      expect(facts({ shop: "Ada", total: 64.35, currency: "GBP" })).toEqual({ shop: "Shop", total: "Total, GBP" });
      expect(facts({ shop: "Ada", total: 64.35, tax_cents: 510, items: 3, storage_gb: 5, currency: "GBP" })).not.toHaveProperty("currency");
    });

    it.each([
      ["an amount nobody would know is one", { shop: "Ada", total: 64.35, deposit: 20, currency: "GBP" }],
      ["an amount kept as text", { shop: "Ada", total: 64.35, tax: "5.10", currency: "GBP" }],
      ["amounts that may be cents", { shop: "Ada", total: 6435, currency: "GBP" }],
      ["no amount at all", { shop: "Ada", items: 3, currency: "GBP" }],
      ["a currency that is no code", { shop: "Ada", total: 64.35, currency: "pounds" }],
    ])("says the currency beside %s", (_, data) => expect(facts(data)).toHaveProperty("currency"));

    it("says the currency when a correction takes the sign away, or asks for it", () => {
      const data = { shop: "Ada", total: 64.35, currency: "GBP" };
      expect(describeData(data, { "/total": { unit: null } })[0]!.fields ?? {}).not.toHaveProperty("currency");
      expect(describeData(data, { "/currency": { label: "Paid in" } })[0]!.fields ?? {}).not.toHaveProperty("currency", false);
    });
  });

  describe("high, low, open and close beside a currency", () => {
    /** Every field that would be drawn with a sign, by any descriptor. */
    const signed = (data: unknown) => {
      const { nodes } = compose({ messageId: "m", data, descriptors: describeData(data) }).surface!;
      const found = new Set<string>();
      for (const { props } of Object.values(nodes)) {
        for (const c of [props["columns"], props["fields"]].flat() as ({ key: string; unit?: string } | undefined)[]) if (c?.unit?.startsWith("USD")) found.add(c.key);
        if (String(props["unit"]).startsWith("USD")) for (const y of [props["y"] ?? (props["value"] as { path: string }).path.split("/").at(-1)].flat() as string[]) found.add(y);
      }
      return [...found].sort();
    };

    it("are prices beside a price of the same thing", () => {
      expect(signed({ currency: "USD", price: 140.81, high_52w: 201.4, low_52w: 128.36 })).toEqual(["high_52w", "low_52w", "price"]);
      expect(signed({ currency: "USD", bars: rows(4, (i) => ({ date: `2026-05-0${i + 1}`, open: 12.5 + i, high: 14.5 + i, low: 11.5 + i, close: 13.5 + i })) })).toEqual(["close", "high", "low", "open"]);
      const quotes = rows(3, (i) => ({ month: `2026-0${i + 1}`, close: 12.5 + i, currency: "USD" }));
      expect(type(quotes)).toBe("LineChart");
      expect(signed(quotes)).toEqual(["close"]);
      // Yesterday's close can be outside today's range.
      expect(signed({ currency: "USD", price: 12.5, day_high: 12.9, day_low: 12.1, previous_close: 13.4 })).toEqual(["day_high", "day_low", "previous_close", "price"]);
    });

    it.each([
      ["deals", { currency: "USD", pipeline: { revenue: 1200.5, open: 4, high: 2, low: 9 } }, ["revenue"]],
      ["tickets", { currency: "USD", refunds: 45.5, tickets: { open: 12, close: 30 } }, ["refunds"]],
      ["tickets in rows", { currency: "USD", teams: [{ team: "A", cost: 10.5, open: 4, closed: 9 }, { team: "B", cost: 12.5, open: 2, closed: 5 }] }, ["cost"]],
      ["priorities", { currency: "USD", budget: 99.5, priority: { high: 3, medium: 5, low: 8 } }, ["budget"]],
      ["priorities beside a price", { currency: "USD", plans: [{ plan: "A", price: 5.5, high: 9, low: 2 }, { plan: "B", price: 7.5, high: 11, low: 3 }] }, ["price"]],
      ["seats beside a price", { currency: "USD", shows: [{ show: "A", price: 45.5, open: 12 }, { show: "B", price: 30, open: 9 }] }, ["price"]],
      ["chances to close", { currency: "USD", deals: [{ deal: "A", amount: 1200.5, close: 45.5 }, { deal: "B", amount: 90, close: 0.7 }] }, ["amount"]],
      ["a day's temperatures", { currency: "USD", fare: 12.5, days: rows(4, (i) => ({ date: `2026-05-0${i + 1}`, high: 20.5 + i, low: 11.5 })) }, []],
      ["temperatures beside a price", { currency: "USD", days: rows(4, (i) => ({ date: `2026-05-0${i + 1}`, high: 20.5 + i, low: 11.5, room_price: 95.5 + i })) }, ["room_price"]],
      ["temperatures around a price", { currency: "USD", days: rows(4, (i) => ({ date: `2026-05-0${i + 1}`, high: 20.5 + i, low: 11.5, price: 15.5, conditions: "Sunny" })) }, ["price"]],
      ["below zero", { currency: "USD", days: rows(3, (i) => ({ date: `2026-05-0${i + 1}`, high: 20.5, low: -2.5, price: 15.5 })) }, ["price"]],
      ["no price at all", { currency: "USD", high: 20.5, low: 3.5 }, []],
    ])("are not amounts when they are %s", (_, data, money) => expect(signed(data).filter((k) => k !== "fare")).toEqual(money));

    it("do not settle whether other amounts are cents", () => {
      const seen: string[] = [];
      expect(describeData({ currency: "USD", amount: 124050, high: 20.5, low: 3.5 }, {}, (p) => seen.push(`${p.reason} ${p.path}`))[0]).not.toHaveProperty("unit");
      expect(seen).toEqual(["cents-or-whole /amount"]);
      expect(describeData({ currency: "USD", close: 1250 })[0]).toHaveProperty("unit", "plain");
      expect(describeData({ high: 20.5, low: 3.5, price: 9.5 })[0]).not.toHaveProperty("unit");
    });

    it("are prices only with the ones from the same object, once opened", () => {
      const row = (i: number) => ({ day: `D${i}`, "quote.price": 12.5 + i, "quote.high": 14.5 + i, "weather.high": 20.5, "weather.low": 3.5 });
      expect(signed({ currency: "USD", list: [row(1), row(2)] })).toEqual(["quote.high", "quote.price"]);
    });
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

  it("cuts no block in two where no blank line parts it from the sentence", () => {
    for (const block of ["```js\nconst a = 1;\n\nconst b = 2;\n```", "~~~\na\n\nb\n~~~", "- one\n\n- two", "* one\n* two", "1. one\n\n2. two", "| a | b |\n|---|---|\n| 1 | 2 |", "a | b\n---|---\n1 | 2", "$$\nx\n\ny\n$$", "> one\n\n> two", "## Next\n\nMore.", "***\nMore.", "<details>\na\n\nb\n</details>"]) {
      expect(leadOf(`Run this:\n${block}\nDone.`)).toEqual(["Run this:", `${block}\nDone.`]);
      expect(leadOf(`${block}\nDone.`)[0]).toBe(/^(##|\*\*\*)/.test(block) ? `${block}${block.startsWith("#") ? "\nDone." : "\nDone."}` : "");
    }
    // A line of figures, and a year at the start of one, are words.
    expect(leadOf("It fell by\n-5% in\n1999. Then it rose.\n\nMore.")).toEqual(["It fell by\n-5% in\n1999. Then it rose.", "More."]);
    // A formula inside the sentence stays whole.
    expect(leadOf("The sum is $$a\n\nb$$ here.\n\nMore.")).toEqual(["The sum is $$a\n\nb$$ here.", "More."]);
  });

  it("knows a rule and a title from a sentence, and reads lines that end as Windows ends them", () => {
    expect(leadOf("First.\r\n\r\nSecond.\r\n\r\nThird.")).toEqual(["First.", "Second.\r\n\r\nThird."]);
    expect(leadOf("Run this:\r\n```\r\na\r\n\r\nb\r\n```")).toEqual(["Run this:", "```\r\na\r\n\r\nb\r\n```"]);
    for (const t of ["---", "Title\n===", "Title\n---\n\n- a", "## May", "---\n\n- a", "## May\n\n| a |"]) expect(leadOf(t)).toEqual(["", t]);
    expect(leadOf("---\n\nIt rose.\n\nMore.")).toEqual(["---\n\nIt rose.", "More."]);
    expect(leadOf("Title\n===\n\nIt rose.\n\nMore.")).toEqual(["Title\n===\n\nIt rose.", "More."]);
    // Meant as a rule, though it makes a title.
    expect(leadOf("It rose.\n---\nMore.")).toEqual(["It rose.\n---", "More."]);
  });

  const BLOCKS = ["It rose.", "Two\nlines, 5% up", "Run this:", "```js\na\n\nb\n```", "~~~\n- a\n~~~", "- one\n\n- two", "1. one\n\n2. two", "3) x", "| a | b |\n|---|---|\n| 1 | 2 |", "a | b\n--- | ---\n1 | 2", "either | or", "$$\nx\n\ny\n$$", "So $$x$$ it is", "$5 more", "> said", "## May", "---", "***", "**Up** by 3", "-5% on it", "1999 was good", "    code", "* a\n* b"];
  const document = fc.array(fc.tuple(fc.constantFrom(...BLOCKS), fc.constantFrom("\n", "\n\n", "\n \n", "\n\n\n")), { minLength: 1, maxLength: 6 }).chain((bits) => fc.constantFrom("\n", "\r\n").map((nl) => bits.map(([b, gap]) => b + gap).join("").replace(/\n/g, nl)));
  const written = (t: string) => t.split("\n").map((l) => l.trimEnd()).filter(Boolean);
  const whole = (t: string) => written(t).filter((l) => /^(```|~~~)/.test(l)).length % 2 === 0 && t.split("$$").length % 2 === 1;

  it("holds every line in order, with no fence or formula left open, for any mix of blocks", () => {
    fc.assert(
      fc.property(document, (t) => {
        const [lead, rest] = leadOf(t);
        expect([...written(lead), ...written(rest)]).toEqual(written(t));
        expect([whole(lead), whole(rest)]).toEqual([true, true]);
        // A list or a table is on one side.
        expect(written(lead).some((l) => /^([-*] |1[.)] |> |\|)/.test(l))).toBe(false);
      }),
      { numRuns: 3000 },
    );
  });

  it("what has been drawn above the figures stays above them, at every letter", () => {
    fc.assert(
      fc.property(document, (t) => {
        let above = "";
        for (let n = 1; n <= t.length; n++) {
          const now = t.slice(0, n);
          const lead = leadOf(now, true)[0].trimEnd().replace(/\r/g, "");
          // A title, and a table with no line at its edge, are known only by the line under them.
          if (!lead.startsWith(above) && !/\n(-+\r?\n|---.*\|)/.test(now)) throw new Error(`${JSON.stringify(above)} then ${JSON.stringify(lead)} at ${JSON.stringify(now)}`);
          above = lead;
        }
        // Ended, it may only have grown.
        const last = leadOf(t)[0].trimEnd().replace(/\r/g, "");
        if (!/\n(-+\r?\n|---.*\|)/.test(t)) expect(last.startsWith(above)).toBe(true);
      }),
      { numRuns: 600 },
    );
  });

  it("holds a place while the first letters could still open a list", () => {
    const at = (t: string) => read(message([text("a", t)], { status: "streaming" }));
    expect(at("1")).toEqual(["", "surface", "1"]);
    expect(at("## May")).toEqual(["", "surface", "## May"]);
    expect(at("1. a")).toEqual(["surface", "1. a"]);
    expect(at("12 are late")).toEqual(["12 are late", "surface"]);
    expect(at("Run this:\n``")).toEqual(["Run this:", "surface", "``"]);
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
