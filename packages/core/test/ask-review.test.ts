/** What a reader was told that was not so: found by a review of the two meanings and of the average, on 26 December 2026. */
import { describe, expect, it } from "vitest";
import { askPrompt, checkAsk, createDesk, createTalk, sheetsOf, type Ask, type Terms, type Turn } from "../src/ask/index.js";
import { tidy } from "../src/compose/tidy.js";

const words = (t: Turn) => t.message.parts.map((p) => (p.type === "text" ? p.text : "")).join("");
const today = "2026-12-01";
const net: Terms = { "net sales": { of: { minus: ["paid", "refund"] } }, "gross sales": { of: "paid" }, sales: { readings: ["net sales", "gross sales"] } };
const talk = (data: unknown, options: { terms?: Terms; today?: string }, ...said: unknown[]) => { let n = 0; return createTalk(data, { today, ...options, say: async () => said[Math.min(n++, said.length - 1)] }); };
const ORDERS = { orders: [
  { id: 1, customer: "Ada", market: "East", placed_on: "2026-11-20" }, { id: 2, customer: "Bo", market: "West", placed_on: "2026-10-03" }, { id: 3, customer: "Ada", market: "East", placed_on: "2026-10-09" }, { id: 4, customer: "Cy", market: "West", placed_on: "2026-11-25" },
] };

describe("a count is held back only for a word that says which", () => {
  const asked = (q: string, ask: unknown) => talk(ORDERS, {}, ask, ask).ask(q);
  const all = { want: "value", how: "count" };
  it("and answers ordinary ones", async () => {
    expect(words(await asked("How many customers are there?", { ...all, by: "customer", tally: true }))).toMatch(/^3: /);
    expect(words(await asked("How many markets do we sell in?", { ...all, by: "market", tally: true }))).toMatch(/^2: /);
    expect(words(await asked("What is the average number of orders per customer?", { ...all, by: "customer", tally: "average" }))).toMatch(/^Average number of orders per customer is 1\.33\d*\. That is 4 over 3 customers\.$/);
    for (const q of ["How many orders were placed?", "How many orders are in the database?", "How many orders have we had so far?", "How many orders did we ship?", "How many orders exist?"]) expect([q, (await asked(q, all)).ok]).toEqual([q, true]);
  });
  it("and holds every way of counting", async () => {
    for (const [q, ask] of [["How many overdue customers are there?", { want: "value", how: "distinct", of: "customer" }], ["How many overdue orders per market?", { want: "rank", how: "count", by: "market" }], ["How many overdue orders in November?", { ...all, where: [{ field: "placed_on", during: { from: "2026-11-01", to: "2026-11-30" } }] }]] as const) {
      const t = await asked(q, ask);
      expect([q, t.ok, !t.ok && t.next?.map((s) => s.text)]).toEqual([q, false, ["Go on without \u201coverdue\u201d"]]);
    }
  });
});

describe("two meanings", () => {
  const rows = (west: number) => ({ orders: [{ region: "East", paid: 1000, refund: 0 }, { region: "West", paid: 1000, refund: west }, { region: "North", paid: 100, refund: 0 }] });
  const first = { want: "rank", by: "region", order: "desc", top: 1, figure: "net sales" };
  const beside = (data: unknown, terms: Terms, ask: object) => createTalk(data, { terms, today }).follow("", { over: "/orders", how: "sum", ...ask } as Ask);

  it("a shared first place is shared", async () => {
    expect(words(beside(rows(0), net, { ...first, beside: "gross sales" }))).toContain("By net sales, East is highest, at 1,000. West has the same. By gross sales, East and West are highest too, at 1,000.");
    expect(words(await talk(rows(0), { terms: net }, first).ask("Which region has the highest sales?"))).toContain("Either way, East and West are highest.");
    expect(words(await talk(rows(100), { terms: net }, first).ask("Which region has the highest sales?"))).toContain("It changes the answer: East is highest by net sales, and East and West are highest by gross sales.");
  });

  it("do not go into a change, a share or a line, on a page with no definitions either", () => {
    const b = { name: "gross sales", instead: "net sales", how: "sum", of: "paid" };
    for (const want of ["share", "value"] as const) {
      const c = checkAsk({ over: "/orders", want, by: want === "share" ? "region" : undefined, how: "sum", of: { minus: ["paid", "refund"] }, figure: "net sales", beside: b }, sheetsOf(rows(0)));
      expect([want, c.ok && !!c.ask.beside]).toEqual([want, want === "value"]);
    }
  });

  it("a word about now is not worked out for October", async () => {
    const terms: Terms = { "all customers": { of: "customer", how: "distinct" }, "active customers": { of: "customer", how: "distinct", where: [{ field: "placed_on", last: 30 }] }, customers: { readings: ["all customers", "active customers"] } };
    const t = await talk(ORDERS, { terms }, { want: "value", figure: "all customers", where: [{ field: "placed_on", during: { from: "2026-10-01", to: "2026-10-31" } }] }).ask("How many customers in October 2026?");
    expect(!t.ok && t.next?.map((s) => s.text)).toEqual(["All customers"]);
    expect(words(t)).not.toContain("0");
    // Rows of the last days may be put by date.
    const recent: Terms = { recent: { where: [{ field: "placed_on", last: 30 }] } };
    const c = checkAsk({ want: "trend", how: "count", by: "placed_on", grain: "week", terms: ["recent"] }, sheetsOf(ORDERS, { terms: recent, today }), "Recent orders by week?", { today });
    expect(c.ok).toBe(true);
  });

  it("of two kinds are not put on one scale", () => {
    const data = { orders: [{ buyer: "a", region: "East", paid: 1000, refund: 0 }, { buyer: "b", region: "West", paid: 500, refund: 0 }] };
    const terms: Terms = { "gross sales": { of: "paid" }, buyers: { of: "buyer", how: "distinct" } };
    const one = beside(data, terms, { want: "value", figure: "gross sales", beside: "buyers" });
    expect(words(one)).toContain("By buyers, it is 2.");
    const each = beside(data, terms, { want: "rank", by: "region", figure: "gross sales", beside: "buyers" });
    expect(each.message.parts.flatMap((p) => (p.type === "surface" ? Object.values(p.surface.nodes).map((n) => n.type) : []))).toEqual(["Table"]);
  });

  it("differ by points, and are not compared over currencies", () => {
    const margin = { orders: [{ paid: 100, net: 25, gross: 45 }] };
    const terms: Terms = { "net margin": { of: { over: ["net", "paid"] } }, "gross margin": { of: { over: ["gross", "paid"] } } };
    expect(words(beside(margin, terms, { want: "value", figure: "net margin", beside: "gross margin" }))).toContain("it is 45%: 20 points more.");
    const money = { orders: [{ currency: "JPY", paid: 90000, refund: 0 }, { currency: "EUR", paid: 1000, refund: 0 }] };
    const t = words(beside(money, net, { want: "rank", by: "currency", figure: "net sales", beside: "gross sales" }));
    expect(t).toContain("Gross sales cannot be shown beside it, as there is more than one currency.");
    expect(t).not.toContain("highest too");
  });

  it("are asked about though a team goes by the word", async () => {
    const data = { orders: [{ team: "Sales", paid: 100, refund: 25 }, { team: "Ops", paid: 50, refund: 0 }] };
    const ask = { want: "value", figure: "net sales", where: [{ field: "team", is: ["Sales"] }] };
    const t = await talk(data, { terms: net }, ask, ask).ask("What were sales for the Sales team?");
    expect(!t.ok && t.next?.map((s) => s.text)).toEqual(["Net sales", "Gross sales", "Show both"]);
  });

  it("the last one pressed holds, on the same choice too", async () => {
    const it0 = talk(rows(100), { terms: net }, first);
    const t = await it0.ask("Which region has the highest sales?");
    for (const s of t.next!.slice(0, 2)) it0.follow(s.text, s.ask);
    const again = await it0.ask("Which region has the highest sales?");
    expect(again.ok && again.ask.figure).toBe("gross sales");
  });
});

describe("an average of several", () => {
  const SPEND = { days: [["2026-09-02", "A", 600], ["2026-10-01", "B", 300], ["2026-10-09", "C", 20], ["2026-11-03", null, 1000]].map(([day, team, spent]) => ({ day, team, spent })) };
  const follow = (ask: object, options: object = { today: "2026-11-10" }) => words(createTalk(SPEND, options).follow("", { over: "/days", want: "value", how: "sum", of: "spent", tally: "average", ...ask } as Ask));
  it("over months is of months, and says which is not over", () => {
    expect(follow({ by: "day", grain: "month" })).toMatch(/^Average spent per month is 640\. That is 1,920 over 3 months\..*Nov 2026 counts only/);
  });
  it("says what it leaves out, and takes no top", () => {
    expect(follow({ by: "team" })).toBe("Average spent per team is 306.67. That is 920 over 3 teams. One row has no team, and that is not in this.");
    expect(follow({ by: "team", having: [{ on: "value", above: 200 }] })).toContain("is 450, counting only those with over 200. That is 900 over 2 teams.");
    expect(follow({ by: "team", top: 2 })).toContain("is 306.67");
  });
  it("gives way to a list when one is asked for", () => {
    const last = { over: "/days", want: "value", how: "sum", of: "spent", by: "team", tally: "average" } as Ask;
    const c = checkAsk({ keep: true, want: "rank", order: "desc" }, sheetsOf(SPEND), "As a list?", { last });
    expect(c.ok && [c.ask.want, c.ask.tally]).toEqual(["rank", undefined]);
  });
});

describe("what an app said of its data", () => {
  it("names for cells come before those beside them", () => {
    const { data } = tidy({ columns: ["c0", "c1"], data: [["Kite", 3], ["Marlow", 4]] }, { "/data": ["venue", "diners"] });
    expect((data as { data: unknown[] }).data[0]).toEqual({ venue: "Kite", diners: 3 });
  });
  it("rows of pandas keep their names", () => {
    const input = { index: ["Reno", "Boise"], columns: ["parcels", "cost"], data: [[20, 310], [25, 120]] };
    const { data, sourceOf } = tidy(input);
    expect(data).toEqual({ data: [{ index: "Reno", parcels: 20, cost: 310 }, { index: "Boise", parcels: 25, cost: 120 }] });
    expect(sourceOf("/data/1/index")).toEqual({ path: "/index/1", from: "value" });
    expect(sourceOf("/data/1/cost")).toEqual({ path: "/data/1/1", from: "value" });
    expect(tidy({ index: [0, 1], columns: ["a"], data: [[5], [6]] }).data).toEqual({ index: [0, 1], data: [{ a: 5 }, { a: 6 }] });
  });
  it("a unit is not passed on from a field that has the very name", () => {
    const sheets = sheetsOf([{ item: "a", total: 5000, tax: { total: 12.5 } }, { item: "b", total: 700, tax: { total: 2 } }], { measures: { total: { unit: "EUR/100" } } });
    expect(Object.fromEntries(sheets.sheets[0]!.columns.map((c) => [c.key, c.unit]))).toMatchObject({ total: "EUR/100", "tax.total": undefined });
    expect(askPrompt("", sheets)).toMatch(/"tax\.total": figure\. /);
  });
});

describe("a talk with a real model", () => {
  const TWO = { orders: [["2025-11-04", 10, "West"], ["2025-12-03", 30, "East"], ["2026-10-02", 20, "West"], ["2026-11-05", 40, "East"]].map(([placed_at, paid, market], i) => ({ id: i, placed_at, paid, refund: 1, market, channel: i % 2 ? "Web" : "App" })) };
  const nov = (y: number) => ({ want: "rank", by: "market", top: 1, figure: "net sales", where: [{ field: "placed_at", during: { from: `${y}-11-01`, to: `${y}-11-30` } }] });
  const desk = (question: string) => { const d = createDesk({ questions: [question], today, terms: net }); d.shows("orders")({ toolCallId: "c1", input: {}, output: TWO }); return d; };
  it("the wrong year is put right before the person is asked which sales", () => {
    const d = desk("Which market had the highest sales in November?");
    const first = d.tool.execute(nov(2025));
    expect("problems" in first && first.problems.join()).toContain("2026-11");
    const then = d.tool.execute(nov(2026));
    expect("next" in then && then.next?.map((s) => s.text)).toEqual(["Net sales", "Gross sales", "Show both"]);
    // Meant after all: the same again is not asked about twice.
    const e = desk("Which market had the highest sales in November?");
    e.tool.execute(nov(2025));
    expect("next" in e.tool.execute(nov(2025))).toBe(true);
  });
  it("an ask that was sent back has to be answered, and nothing else is forced", () => {
    const d = desk("Sales in November?");
    const output = d.tool.execute(nov(2025));
    expect(d.again({ steps: [{ toolResults: [{ output }] }] })).toEqual({ toolChoice: "required" });
    expect(d.again({ steps: [{ toolResults: [{ output: d.tool.execute(nov(2026)) }] }] })).toEqual({});
    expect(d.again({ steps: [] })).toEqual({});
  });
  it("whose average it is, is asked about once", () => {
    const doubts = (q: string, ask: object) => { const c = checkAsk({ over: "/orders", ...ask }, sheetsOf(TWO, { terms: net }), q, { today }); return c.ok ? [c.doubts.length, c.notes.length] : c.problems; };
    const whole = { want: "value", how: "sum", of: "paid", by: "market", tally: "average" };
    const rows = { want: "rank", how: "avg", of: "paid", by: "market", order: "desc" };
    expect([doubts("Average order amount per market?", whole), doubts("Average order amount per market?", rows), doubts("Average paid per market?", whole)]).toEqual([[1, 0], [0, 0], [0, 0]]);
    // A defined figure has its own way of adding up, so "average" would go without a word.
    expect(doubts("What are average net sales per month?", { want: "trend", how: "avg", figure: "net sales", by: "placed_at", grain: "month" })).toEqual([1, 1]);
    expect(doubts("Which markets paid more than average?", { want: "rank", how: "sum", of: "paid", by: "market" })).toEqual([0, 0]);
  });
  it("does not say average twice", () => {
    expect(words(createTalk(TWO).follow("", { over: "/orders", want: "rank", how: "avg", of: "paid", called: "Average order amount", by: "market", order: "desc" } as Ask))).not.toMatch(/average average/i);
    const t = createTalk(TWO).follow("", { over: "/orders", want: "rank", how: "avg", of: "paid", called: "Average order amount", by: "market", order: "desc" } as Ask);
    expect(JSON.stringify(t.message)).toContain("Average order amount by market");
  });
  it("a ranking does not become a list, nor a total a first place, unasked", () => {
    const last = { over: "/orders", want: "rank", how: "sum", of: "paid", by: "market", order: "desc", top: 1 } as Ask;
    const doubts = (q: string, ask: unknown) => { const c = checkAsk(ask, sheetsOf(TWO), q, { last, today }); return c.ok ? c.doubts.length : c.problems; };
    const rows = { keep: true, want: "rows", drop: ["top", "order"], where: [{ field: "channel", not: ["App"] }] };
    expect([doubts("Leave out the app", rows), doubts("Show them without the app", rows), doubts("Orders without the app", rows)]).toEqual([1, 0, 0]);
    const top = { want: "rank", how: "sum", of: "paid", by: "market", order: "desc", top: 1 };
    expect([doubts("And total paid?", top), doubts("Which market has the highest total paid?", top), doubts("Top market by total paid?", top)]).toEqual([1, 0, 0]);
  });
});
