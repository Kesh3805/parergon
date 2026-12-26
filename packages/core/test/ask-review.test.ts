/** What a reader was told that was not so: found by a review of the two meanings and of the average, on 26 December 2026. */
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { askPrompt, checkAsk, createDesk, createTalk, nextSteps, sayProblem, sheetsOf, type Ask, type Terms, type Turn } from "../src/ask/index.js";
import { openTable } from "../src/ask/sql.js";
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

describe("everyday questions to a real model", () => {
  const SHOP = { orders: [["2025-02-04", 100, 0, "Web", "Tents"], ["2025-02-27", 100, 10, "App", "Shoes"], ["2025-08-09", 120, 0, "Web", "Shoes"], ["2025-08-30", 100, 50, "App", "Tents"], ["2026-08-03", 200, 0, "App", "Tents"], ["2026-08-29", 200, 20, "Web", "Shoes"], ["2026-12-01", 30, 0, "Web", "Tents"]].map(([placed_at, amount, refund, channel, category], i) => ({ order: `A-${i}`, placed_at, amount, refund, channel, category })) };
  const of = (ask: object, options: object = { today }) => createTalk(SHOP, options).follow("", { over: "/orders", how: "sum", of: "amount", ...ask } as Ask);
  const doubts = (q: string, ask: object, options: object = {}) => { const c = checkAsk({ over: "/orders", how: "sum", ...ask }, sheetsOf(SHOP, { terms: net2 }), q, { today, ...options }); return c.ok ? c.doubts : (c.doubts ?? c.problems.map((p) => p.code)); };
  const net2: Terms = { "net sales": { of: { minus: ["amount", "refund"] } }, "gross sales": { of: "amount" }, sales: { readings: ["net sales", "gross sales"] } };

  it("the share of one thing is of everything", () => {
    const t = of({ want: "share", by: "channel", where: [{ field: "channel", is: ["App"] }] });
    expect(words(t)).toBe("App is 47.1% of the total: 400 of 850.");
    expect(t.message.data).toMatchObject({ value: 47.1 });
    // Of two, each has its own, and the whole is not said to be theirs.
    expect(words(of({ want: "share", by: "category", where: [{ field: "category", is: ["Tents", "Shoes"] }, { field: "channel", is: ["Web"] }] }))).toMatch(/^Shoes is 71\.1% of the total\.$/);
    expect(doubts("What share of net sales comes from the app?", { want: "share", by: "channel", figure: "net sales" })[0]).toContain('"is": ["App"]');
    expect(doubts("What share of net sales comes from each channel?", { want: "share", by: "channel", figure: "net sales" })).toEqual([]);
  });
  it("a month that has just begun is not simply the worst", () => {
    expect(words(of({ want: "rank", by: "placed_at", grain: "month", order: "asc", top: 1 }))).toContain("Dec 2026 is lowest, at 30. Dec 2026 counts only up to Dec 1, 2026. Of those that count in full, Feb 2025 is lowest, at 200.");
    expect(words(of({ want: "rank", by: "placed_at", grain: "month", order: "desc", top: 1 }))).toBe("Aug 2026 is highest, at 400.");
  });
  it("a quarter with no year is the last one too", () => {
    const span = (y: number, a: string, b: string) => ({ from: `${y}-${a}`, to: `${y}-${b}` });
    const q = (y: number) => ({ want: "value", figure: "net sales", where: [{ field: "placed_at", during: span(y, "07-01", "09-30") }] });
    expect([doubts("Net sales in Q3?", q(2025)).length, doubts("Net sales in Q3?", q(2026)).length, doubts("Net sales in the third quarter?", q(2025)).length, doubts("Net sales in Q3 2025?", q(2025)).length]).toEqual([1, 0, 1, 0]);
  });
  it("a defined word can be one side of a share", async () => {
    const ask = { over: "/orders", want: "rank", how: "sum", of: { over: ["refund", "amount"] }, by: "category", order: "desc" };
    const t = await talk(SHOP, { terms: net2 }, ask).ask("Refunds as a share of sales, by category?");
    expect(!t.ok && t.next?.map((s) => s.ask.of)).toEqual([{ over: ["refund", { minus: ["amount", "refund"] }] }, { over: ["refund", "amount"] }]);
    const gross = await talk(SHOP, { terms: net2 }, ask).ask("Refunds as a share of gross sales, by category?");
    expect(gross.ok).toBe(true);
    // Picked, it holds and is not asked again.
    const again = talk(SHOP, { terms: net2 }, ask);
    const held = await again.ask("Refunds as a share of sales, by category?");
    again.follow(held.next![0]!.text, held.next![0]!.ask);
    const next = await again.ask("Refunds as a share of sales, by category?");
    expect(next.ok && next.ask.of).toEqual({ over: ["refund", { minus: ["amount", "refund"] }] });
    expect(doubts("As a share of its sales", { want: "rank", of: "refund", by: "category" })[0]).toContain('{"over":["refund","amount"]}');
  });
  it("what is behind a change is asked of the change", () => {
    const last = { over: "/orders", want: "change", how: "sum", of: "amount", from: { span: { from: "2025-08-01", to: "2025-08-31" }, said: "Aug 2025" }, to: { span: { from: "2026-08-01", to: "2026-08-31" }, said: "Aug 2026" } } as unknown as Ask;
    expect(doubts("Which category is behind that?", { want: "rank", of: "amount", by: "category" }, { last })[0]).toContain('"want": "change"');
    expect(doubts("Which category is behind that?", { keep: true, by: "category" }, { last })).toEqual([]);
  });
  it("says what a model put together, and not where in a list it came", () => {
    expect(words(of({ want: "value", of: { minus: ["amount", "refund"] }, called: "Net sales" }))).toBe("Net sales: 770. Net sales: amount less refund.");
    expect(words(of({ want: "value", called: "best month" }))).toBe("Amount: 850.");
    expect(checkAsk({ over: "/orders", want: "value", how: "sum", of: { minus: ["amount", "amount"] } }, sheetsOf(SHOP)).ok).toBe(false);
  });
});

describe("limits, weekdays and names", () => {
  const SHOP = { currency: "EUR", orders: Array.from({ length: 28 }, (_, i) => ({ order: `A-${i}`, placed_at: `2026-11-${String(i + 2).padStart(2, "0")}`, amount: i % 7 === 2 ? 180 : 90 + i, refund: i === 5 ? 9 : 0, market: i % 2 ? "Poland" : "Spain", channel: i % 3 ? "Web" : "App" })) };
  const check = (q: string, ask: object, options: object = {}) => checkAsk({ over: "/orders", ...ask }, sheetsOf(SHOP, { terms: net2 }), q, { today, ...options });
  const net2: Terms = { "net sales": { of: { minus: ["amount", "refund"] } }, "gross sales": { of: "amount" }, sales: { readings: ["net sales", "gross sales"] } };
  it("150 euros are not 15,000 on a field in euros", () => {
    const over = (above: number) => ({ want: "value", how: "count", where: [{ field: "amount", above }] });
    expect(check("How many orders over 150 euros?", over(150)).ok).toBe(true);
    const c = check("How many orders over 150 euros?", over(15000));
    expect(!c.ok && c.problems).toEqual([{ code: "added", figure: 15000 }]);
    const cents = checkAsk({ over: "/orders", ...over(15000) }, sheetsOf(SHOP, { measures: { amount: { unit: "EUR/100" } } }), "How many orders over 150 euros?");
    expect(cents.ok).toBe(true);
    const markets = check("How many markets sold over 150 euros?", { want: "value", how: "sum", of: "amount", by: "market", tally: true, having: [{ on: "value", above: 15000 }] });
    expect(markets.ok).toBe(false);
  });
  it("Mondays are put together", () => {
    const ask = { over: "/orders", want: "rank", how: "sum", of: "amount", by: "placed_at", grain: "weekday", order: "desc" } as Ask;
    const t = createTalk(SHOP, { today }).follow("", ask);
    // 4 November 2026 is a Wednesday.
    expect(t.ok && t.found.items?.map((i) => i.name)).toEqual(["Wednesday", "Sunday", "Saturday", "Friday", "Thursday", "Tuesday", "Monday"]);
    expect(words(t)).toMatch(/^Wednesday is highest at €720, then Sunday at €\d+\. All together: /);
    expect(JSON.stringify(t.message)).toContain("by weekday");
    const c = check("Which day of the week is busiest?", { want: "rank", how: "count", by: "placed_at", grain: "day", top: 1 });
    expect(c.ok && c.doubts.join()).toContain('"grain": "weekday"');
    expect(check("Orders over time by weekday?", { want: "trend", how: "count", by: "placed_at", grain: "weekday" }).ok).toBe(false);
  });
  it("a count is called by what is counted, and a figure by no word with two meanings", () => {
    const called = (q: string, ask: object) => { const c = check(q, ask); return c.ok ? c.ask.called : c.problems; };
    expect(called("What do we sell the least of?", { want: "rank", how: "count", by: "market", called: "units sold" })).toBe(undefined);
    expect(called("How many Polish orders?", { want: "value", how: "count", called: "Polish orders" })).toBe("Polish orders");
    expect(called("How many receipts?", { want: "value", how: "count", called: "receipts" })).toBe("receipts");
    expect(called("What was our best month?", { want: "rank", how: "sum", of: "amount", by: "placed_at", grain: "month", called: "sales" })).toBe(undefined);
  });
  it("days that are given are not a second end", () => {
    const c = check("Net sales, October to November?", { want: "change", figure: "net sales", from: { key: "market", from: "2026-10-01", to: "2026-10-31" }, to: { key: "market", from: "2026-11-01", to: "2026-11-30" } });
    expect(c.ok && c.ask.to).toMatchObject({ span: { from: "2026-11-01", to: "2026-11-30" } });
  });
  it("a share of what was just shown keeps what that was", () => {
    const last = { over: "/orders", want: "rank", how: "sum", of: "refund", by: "market", order: "desc" } as Ask;
    const c = check("As a share of its sales", { keep: true, figure: "net sales" }, { last });
    expect(!c.ok && c.doubts?.[0]).toContain('{"over":["refund","amount"]}');
  });
});

describe("a part of the rows, and a line for each thing", () => {
  const rows = Array.from({ length: 400 }, (_, i) => ({ order: `A-${i}`, placed_at: new Date(Date.UTC(2025, 0, 1 + Math.floor(i * 1.74))).toISOString().slice(0, 10), amount: 40 + ((i * 37) % 160), refund: i % 11 === 0 ? (i % 5) * 7 + 3 : 0, market: ["Poland", "Spain", "France"][i % 3]!, channel: i % 4 ? "Web" : "App" }));
  const EUR = { amount: { unit: "EUR" }, refund: { unit: "EUR" } };
  const terms: Terms = { "refunded order": { where: [{ field: "refund", above: 0 }] } };
  const table = { name: "orders", terms, columns: { order: { is: "id" }, placed_at: { is: "date" }, amount: { is: "figure", unit: "EUR" }, refund: { is: "figure", unit: "EUR" }, market: { is: "name" }, channel: { is: "name" } } } as const;
  const open = async () => {
    const db = new DatabaseSync(":memory:");
    db.exec('CREATE TABLE orders ("order" TEXT, placed_at TEXT, amount REAL, refund REAL, market TEXT, channel TEXT)');
    const put = db.prepare("INSERT INTO orders VALUES (?,?,?,?,?,?)");
    for (const r of rows) put.run(...Object.values(r));
    return openTable({ table, dialect: "sqlite", only: "all", today, query: (sql, params) => db.prepare(sql).all(...params) as Record<string, unknown>[] });
  };
  const check = (q: string, ask: object, options: object = {}) => checkAsk({ over: "/orders", ...ask }, sheetsOf({ orders: rows }, { measures: EUR }), q, { today, ...options });
  const answer = (ask: object) => createTalk({ orders: rows }, { today, measures: EUR, terms }).follow("", { over: "/orders", ...ask });
  const refunded = { met: [{ field: "refund", above: 0 }] };
  const web = { met: [{ field: "channel", is: ["Web"] }] };
  const days = { by: "placed_at", grain: "month" };

  it("says the same over rows and over a database", async () => {
    const source = await open();
    const text = (m: { parts: readonly { type: string; text?: string }[] }) => m.parts.map((p) => p.text ?? "").join("");
    for (const ask of [
      { want: "value", of: refunded, called: "orders refunded" }, { want: "rank", of: refunded, by: "channel" }, { want: "trend", of: refunded, ...days }, { want: "value", of: { met: [{ term: "refunded order" }] } },
      { want: "value", of: web, where: [{ field: "market", is: ["Poland"] }] }, { want: "change", of: web, from: { from: "2026-10-01", to: "2026-10-31" }, to: { from: "2026-11-01", to: "2026-11-30" } },
      { want: "trend", how: "sum", of: "amount", ...days, split: "channel" }, { want: "trend", how: "avg", of: "amount", ...days, split: "market" }, { want: "trend", how: "count", ...days, split: "market", where: [{ field: "market", not: ["Spain"] }] },
      { want: "trend", of: refunded, ...days, split: "channel" }, { want: "trend", how: "sum", of: "amount", by: "placed_at", grain: "week", where: [{ field: "placed_at", during: { from: "2026-10-01", to: "2026-12-01" } }], split: "channel" },
    ]) {
      const [a, b] = [answer(ask), await source.answer("", { over: "/orders", ...ask })];
      if (!a.ok || !("message" in b)) throw new Error(JSON.stringify([ask, a.message, b]));
      expect(text(b.message as never)).toBe(text(a.message as never));
      expect(b.message.data).toEqual(a.message.data);
    }
  });
  it("what percentage of orders were refunded", () => {
    const t = answer({ want: "value", of: refunded, called: "orders refunded" });
    expect(words(t)).toBe("Orders refunded: 9.25%. Orders refunded: share of orders where refund is over €0.");
    expect(t.message.data).toMatchObject({ value: 0.0925 });
    const wrong = check("What percentage of orders were refunded?", { want: "value", how: "count", called: "percentage of orders refunded", where: [{ field: "refund", above: 0 }] });
    expect(wrong.ok && wrong.doubts.join()).toContain('"met"');
    expect(wrong.ok && wrong.ask.called).toBe(undefined);
    const right = check("What percentage of orders were refunded?", { want: "value", of: refunded });
    expect(right.ok && right.doubts).toEqual([]);
    // Whatever word was used for it, and with a figure for each market.
    const each = check("By market", { keep: true, want: "value", how: "count", of: refunded, by: "market" }, { last: { over: "/orders", want: "value", how: "avg", of: refunded } as Ask });
    expect(each.ok && each.ask).toMatchObject({ want: "rank", how: "avg", by: "market" });
    // A row that does not say is not a no: it is left out, and that is said.
    const some = createTalk([{ id: "a", paid: 1 }, { id: "b", paid: null }, { id: "c", paid: 3 }], {}).follow("", { over: "", want: "value", of: { met: [{ field: "paid", above: 2 }] } });
    expect(some.ok && some.found.value).toBe(0.5);
    expect(words(some)).toContain("1 of the 3 rows has no paid, and is not in this.");
    for (const of of [{ met: [] }, { minus: ["amount", { met: [{ field: "refund", above: 0 }] }] }, { met: [{ field: "nope", above: 1 }] }]) expect(check("?", { want: "value", of }).ok).toBe(false);
    // It is a share already.
    expect(check("What share of orders was refunded, by market?", { want: "share", of: refunded, by: "market" })).toMatchObject({ ok: true, ask: { want: "rank" } });
  });
  it("web and app over time are two lines, and the sentence compares them", () => {
    const t = answer({ want: "trend", how: "sum", of: "amount", ...days, split: "channel" });
    expect(words(t)).toMatch(/^Amount: Web went from €[\d,]+ in Jan 2025 to €[\d,]+ in Oct 2026, and App from €[\d,]+ to €[\d,]+\. Web was higher in all \d+ months\./);
    const chart = t.message.parts.flatMap((p) => (p.type === "surface" ? Object.values((p as { surface: { nodes: Record<string, { type: string; props: Record<string, unknown> }> } }).surface.nodes) : []))[0]!;
    expect(chart).toMatchObject({ type: "LineChart", props: { title: "Amount by month and channel", y: ["line0", "line1"], labels: ["Web", "App"] } });
    const items = (t.message.data as { items: { name: string; line0: number; line1: number }[] }).items;
    const jan = rows.filter((r) => r.placed_at.startsWith("2025-01"));
    expect(items[0]).toEqual({ name: "2025-01", line0: jan.filter((r) => r.channel === "Web").reduce((n, r) => n + r.amount, 0), line1: jan.filter((r) => r.channel === "App").reduce((n, r) => n + r.amount, 0) });
    expect(t.ok && t.parts.map((p) => p.text)).toContain("each channel");
  });
  it("asks for the lines when the question compares", () => {
    const flat = { want: "trend", how: "sum", of: "amount", ...days };
    const both = { where: [{ field: "channel", is: ["Web", "App"] }] };
    const named = check("Compare web and app over time", flat);
    expect(!named.ok && named.problems.map(sayProblem).join()).toContain('"split": "channel"');
    for (const [q, field, more] of [["Compare web and app over time", "channel", both], ["Monthly amount by market", "market", {}]] as const) {
      const c = check(q, { ...flat, ...more });
      expect(c.ok && c.doubts.join()).toContain(`"split": "${field}"`);
      expect(check(q, { ...flat, ...more, split: field })).toMatchObject({ ok: true, doubts: [] });
    }
    const all = check("Compare web and app over time", { ...flat, split: "channel" });
    expect(all.ok && all.doubts.join()).toContain('"is": ["Web","App"]');
    expect(check("Amount over time", flat)).toMatchObject({ ok: true, doubts: [] });
    expect(check("By channel over time", { want: "trend", how: "sum", of: "amount", by: "channel" })).toMatchObject({ ok: false, problems: [{ code: "shape", at: "trend" }] });
    const many = sheetsOf(rows.map((r, i) => ({ ...r, market: `M${i % 9}` })));
    expect(checkAsk({ over: "", ...flat, split: "market" }, many, "By market")).toMatchObject({ ok: false, problems: [{ code: "lines", most: 6 }] });
  });
  it("a ranking goes on to a line for each, and a trend to its parts", () => {
    const rank = answer({ want: "rank", how: "sum", of: "amount", by: "market" });
    expect(rank.ok && rank.next.find((s) => s.text === "Over time")?.ask).toMatchObject({ want: "trend", split: "market" });
    const trend = answer({ want: "trend", how: "sum", of: "amount", ...days });
    expect(trend.ok && trend.next.find((s) => s.text === "A line for each channel")?.ask).toMatchObject({ want: "trend", split: "channel" });
  });
  it("compares, counts and names what was asked", () => {
    const orders = check("How many orders in Poland?", { want: "value", how: "count", by: "market", tally: true, where: [{ field: "market", is: ["Poland"] }] });
    expect(orders.ok && orders.doubts.join()).toContain('leave out "tally" and "by"');
    const year = check("Which markets grew compared to last year?", { want: "change", how: "sum", of: "amount", by: "market", having: [{ on: "change", above: 0 }], from: { from: "2025-01-01", to: "2025-12-31" }, to: { from: "2026-01-01", to: "2026-12-01" } });
    expect(year.ok && year.doubts.join()).toContain('"from": {"from":"2025-01-01","to":"2025-12-01"}, "to": {"from":"2026-01-01","to":"2026-12-01"}');
    const over = check("This year against last?", { want: "change", how: "sum", of: "amount", from: { from: "2025-01-01", to: "2026-12-01" }, to: { from: "2026-01-01", to: "2026-12-01" } });
    expect(!over.ok && over.problems[0]!.code).toBe("both");
    const refunds = { over: "/orders", want: "rank", how: "sum", of: "refund", by: "market", order: "desc" } as Ask;
    const its = check("As a share of its amount", { keep: true, want: "share", of: "amount" }, { last: refunds });
    expect(its.ok && its.doubts.join()).toContain('{"over":["refund","amount"]}');
    const month = check("Did refunds go up?", { want: "change", how: "sum", of: "refund", ...days, from: { from: "2026-10-01", to: "2026-10-31" }, to: { from: "2026-11-01", to: "2026-11-30" } });
    expect(month.ok && [month.ask.by, month.ask.grain]).toEqual([undefined, undefined]);
    const none = answer({ want: "change", how: "sum", of: "amount", by: "market", having: [{ on: "change", above: 1e9 }], from: { from: "2026-10-01", to: "2026-10-31" }, to: { from: "2026-11-01", to: "2026-11-30" } });
    expect(words(none)).toMatch(/^No market changed over €1,000,000,000\./);
    expect(words(answer({ want: "value", how: "max", of: "amount", called: "biggest single order" }))).toBe("Biggest single order: €199.");
    expect(words(answer({ want: "value", how: "median", of: "amount", called: "median order value" }))).toMatch(/^Median order value: /);
    expect(words(answer({ want: "rank", how: "distinct", of: "market", by: "market" }))).toBe("3 different markets.");
    expect(words(answer({ want: "trend", how: "sum", of: "amount", by: "placed_at", grain: "week", where: [{ field: "placed_at", during: { from: "2026-10-01", to: "2026-12-01" } }] }))).toMatch(/^Amount \(Oct 1 to Dec 1, 2026\) went from €[\d,]+ in the week of Oct 5, 2026 .* The week of Sep 28, 2026 counts only from Oct 1, 2026: /);
  });
});

describe("everyday questions about other things than orders", () => {
  const rows = [
    { ticket: "T-1", opened_on: "2026-10-01", closed_on: "2026-10-11", team: "A", minutes: 10, rating: 5, price: 7 }, { ticket: "T-2", opened_on: "2026-10-05", closed_on: null, team: "A", minutes: null, rating: null, price: 9 },
    { ticket: "T-3", opened_on: "2026-11-02", closed_on: "2026-11-22", team: "B", minutes: 40, rating: 2, price: 4 }, { ticket: "T-4", opened_on: "2026-11-09", closed_on: null, team: "B", minutes: 60, rating: null, price: 5 },
  ];
  const table = { name: "tickets", columns: { ticket: { is: "id" }, opened_on: { is: "date" }, closed_on: { is: "date" }, team: { is: "name" }, minutes: { is: "figure", unit: "min" }, rating: { is: "figure", adds: "rate" }, price: { is: "figure" } } } as const;
  const open = async () => {
    const db = new DatabaseSync(":memory:");
    db.exec("CREATE TABLE tickets (ticket TEXT, opened_on TEXT, closed_on TEXT, team TEXT, minutes REAL, rating REAL, price REAL)");
    const put = db.prepare("INSERT INTO tickets VALUES (?,?,?,?,?,?,?)");
    for (const r of rows) put.run(...Object.values(r));
    return openTable({ table, dialect: "sqlite", only: "all", today, query: (sql, params) => db.prepare(sql).all(...params) as Record<string, unknown>[] });
  };
  const answer = (ask: object) => createTalk({ tickets: rows }, { today, measures: { minutes: { unit: "min" } } }).follow("", { over: "/tickets", ...ask });
  const check = (q: string, ask: object) => checkAsk({ over: "/tickets", ...ask }, sheetsOf({ tickets: rows }), q, { today });
  it("an average is of those that have a figure, and says how many have none", async () => {
    const source = await open();
    for (const [ask, said] of [
      [{ want: "value", how: "avg", of: "rating" }, "Average rating: 3.5. 2 of the 4 tickets have no rating, and are not in this."],
      [{ want: "rank", how: "avg", of: "minutes", by: "team" }, "B is highest at 50 min, then A at 10 min. 1 of the 4 tickets has no minutes, and is not in this."],
      [{ want: "value", how: "max", of: "minutes" }, "Highest minutes: 60 min. 1 of the 4 tickets has no minutes, and is not in this."],
    ] as const) {
      expect(words(answer(ask))).toBe(said);
      const b = await source.answer("", { over: "/tickets", ...ask });
      expect("text" in b && b.text).toBe(said);
    }
    // A total is short of what is missing.
    expect(words(answer({ want: "value", how: "sum", of: "minutes" }))).toBe("Minutes is not known. T-2 has no figure, so the total is not known.");
    expect(words(answer({ want: "value", how: "avg", of: "rating", where: [{ field: "ticket", is: ["T-2"] }] }))).toContain("is not known");
  });
  it("from a day to a day is a number of days", () => {
    const t = answer({ want: "value", how: "avg", of: { minus: ["closed_on", "opened_on"] }, called: "time to close" });
    expect(words(t)).toMatch(/^Average time to close: 15 days\. 2 of the 4 tickets have no figure, and are not in this\./);
  });
  it("a date can be a limit", () => {
    const before = answer({ want: "value", how: "count", where: [{ field: "opened_on", below: "2026-11-02" }] });
    expect(words(before)).toBe("2 tickets (opened up to Nov 1, 2026).");
    expect(words(answer({ want: "value", how: "count", where: [{ field: "opened_on", atLeast: "2026-11-02" }] }))).toBe("2 tickets (opened since Nov 2, 2026).");
    expect(words(answer({ want: "value", how: "count", where: [{ field: "closed_on", is: [null] }] }))).toBe("2 tickets (no closed on).");
  });
  it("new ones are those that came in that time", () => {
    const c = check("How many new tickets in October?", { want: "value", how: "count", where: [{ field: "opened_on", during: { from: "2026-10-01", to: "2026-10-31" } }] });
    expect(c).toMatchObject({ ok: true, doubts: [] });
    const all = check("How many new tickets?", { want: "value", how: "count" });
    expect(all.ok && all.unused).toBeTruthy();
  });
  it("which one it is, and not only its figure", () => {
    const c = check("What is the most expensive ticket?", { want: "value", how: "max", of: "price" });
    expect(c.ok && c.doubts.join()).toContain('"by": "ticket", "order": "desc", "top": 1');
    expect(check("What is the highest price?", { want: "value", how: "max", of: "price" })).toMatchObject({ ok: true, doubts: [] });
  });
  it("what has no day has not come yet, and is in no month", async () => {
    const source = await open();
    const during = { from: "2026-10-01", to: "2026-10-31" };
    for (const [ask, said] of [
      [{ want: "value", how: "count", where: [{ field: "closed_on", during }] }, "1 ticket (closed Oct 2026). 2 others have no closed on, and are not in this."],
      [{ want: "value", of: { met: [{ field: "closed_on", during }] } }, "Share of tickets where closed on is in Oct 2026: 25%."],
      // Kept to those that were closed then, all of them would be.
      [{ want: "value", of: { met: [{ field: "closed_on", not: [null] }] }, where: [{ field: "closed_on", during }] }, "Share of tickets where closed on is in Oct 2026: 25%."],
    ] as const) {
      expect(words(answer(ask))).toBe(said);
      const b = await source.answer("", { over: "/tickets", ...ask });
      expect("text" in b && b.text).toBe(said);
    }
  });
  it("how long it took, and how long it has been open, over rows and over a database", async () => {
    const source = await open();
    const age = { minus: ["today", "opened_on"] };
    for (const [ask, said] of [
      [{ want: "value", how: "avg", of: { minus: ["closed_on", "opened_on"] } }, "Average closed on less opened on: 15 days. 2 of the 4 tickets have no figure, and are not in this."],
      [{ want: "value", how: "avg", of: age, where: [{ field: "closed_on", is: [null] }] }, "Average time since opened on (no closed on): 39.5 days."],
      [{ want: "value", how: "count", where: [{ field: "closed_on", is: [null] }, { field: age, above: 30 * 86_400 }] }, "1 ticket (no closed on, time since opened on over 30 days)."],
    ] as const) {
      expect(words(answer(ask))).toBe(said);
      const b = await source.answer("", { over: "/tickets", ...ask });
      expect("text" in b && b.text).toBe(said);
    }
    const q = "Which tickets have been open for more than a month, or 30 days?";
    expect(checkAsk({ over: "/tickets", want: "rows", where: [{ field: age, above: 2_592_000 }] }, sheetsOf({ tickets: rows }, { today }), q, { today }).ok).toBe(true);
    // Nobody said what day it is.
    expect(checkAsk({ over: "/tickets", want: "rows", where: [{ field: age, above: 2_592_000 }] }, sheetsOf({ tickets: rows }), q).ok).toBe(false);
  });
  it("an hour is 60 on a field in minutes", () => {
    const measures = { minutes: { unit: "min" } };
    const at = (q: string, above: number) => checkAsk({ over: "/tickets", want: "value", how: "count", where: [{ field: "minutes", above }] }, sheetsOf({ tickets: rows }, { measures }), q, { today });
    expect(at("How many tickets took more than an hour?", 60).ok).toBe(true);
    expect(at("How many tickets took more than half an hour?", 30).ok).toBe(true);
    const c = at("How many tickets took more than an hour?", 45);
    expect(!c.ok && c.problems.map(sayProblem).join()).toContain("What it says is 60 in that field, which is in min.");
  });
  it("how many ratings are the rows that have one", () => {
    const c = check("How many ratings are there?", { want: "value", how: "count", of: "rating" });
    expect(c.ok && c.ask.where).toEqual([{ field: "rating", not: [null] }]);
  });
  it("one month over time goes by its days", () => {
    const c = check("Show October over time", { want: "trend", how: "count", by: "opened_on", grain: "month", where: [{ field: "opened_on", during: { from: "2026-10-01", to: "2026-10-31" } }] });
    expect(c.ok && c.ask.grain).toBe("day");
  });
  it("monthly may be part of a name, and per seat is for one seat", () => {
    const plans = [{ id: 1, since: "2026-01-02", plan: "A", seats: 2, monthly_usd: 10 }, { id: 2, since: "2026-02-02", plan: "B", seats: 5, monthly_usd: 40 }];
    const doubts = (q: string, ask: object) => { const c = checkAsk({ over: "/plans", ...ask }, sheetsOf({ plans }), q, { today }); return c.ok ? c.doubts.join() : "refused"; };
    const trend = { want: "trend", how: "sum", of: "monthly_usd", by: "since", grain: "month", split: "plan" };
    expect(doubts("Monthly revenue by plan", trend)).toContain('"want": "rank", "by": "plan"');
    expect(doubts("Monthly revenue by plan over time", trend)).toBe("");
    expect(doubts("Revenue per seat", { want: "rank", how: "sum", of: "monthly_usd", by: "seats" })).toContain('{"over": ["monthly_usd", "seats"]}');
  });
  it("a share with nothing to share out is told how to ask for a percentage", () => {
    const c = check("What share of A's tickets took under 15 minutes?", { want: "share", how: "count", where: [{ field: "team", is: ["A"] }, { field: "minutes", atMost: 15 }] });
    expect(!c.ok && c.problems.map(sayProblem).join()).toContain('"of": {"met": [the conditions that make a row count]}');
  });
  it("a grain with no date in by is told how to go over time", () => {
    const c = check("Price per month by team", { want: "value", how: "sum", of: "price", by: "team", grain: "month" });
    expect(!c.ok && c.problems.map(sayProblem).join()).toContain('"want": "trend", "by": the date (such as "opened_on"), "grain": "month", "split": "team"');
  });
});

describe("what Astra traced on 26 December", () => {
  it("a button that compares keeps the date that was asked about", () => {
    const rows = [{ id: 1, placed: "2026-01-10", paid_on: "2026-02-10", paid: 100 }, { id: 2, placed: "2026-02-10", paid_on: "2026-03-10", paid: 10 }, { id: 3, placed: "2026-03-10", paid_on: "2026-03-12", paid: 20 }];
    const talk = createTalk({ orders: rows }, { today: "2026-04-01" });
    const t = talk.follow("How much was paid in March?", { over: "/orders", want: "value", how: "sum", of: "paid", where: [{ field: "paid_on", during: { from: "2026-03-01", to: "2026-03-31" } }] });
    const [sheet] = sheetsOf({ orders: rows }).sheets;
    const step = t.ok ? nextSteps(t.ask, sheet!).find((s) => s.text === "Compare with Feb 2026") : undefined;
    expect(words(talk.follow("", step!.ask as object))).toMatch(/^Paid \(by date paid\) is down 70 \(\u221270%\), from 100 to 30\./);
  });
  it("a market that was found does not say what overdue is", () => {
    const sheets = sheetsOf({ orders: [{ id: 1, market: "Poland", paid: 10 }, { id: 2, market: "Poland", paid: 30 }, { id: 3, market: "Spain", paid: 60 }] });
    const ask = (where: object[]) => ({ over: "/orders", want: "value", how: "count", called: "overdue orders", where });
    const c = checkAsk(ask([{ field: "market", is: ["Poland"] }]), sheets, "How many overdue orders in Poland?");
    expect(c.ok && c.unused?.[0]).toMatchObject({ stop: "unused", said: ["overdue"] });
    const big = checkAsk(ask([{ field: "market", is: ["Poland"] }, { field: "paid", above: 20 }]), sheets, "How many big orders over 20 in Poland?");
    expect(big.ok && big.unused).toBeFalsy();
  });
  it("a change from something to nothing known is not no change", () => {
    const talk = createTalk({ months: [{ date: "2026-01-01", sales: 100, refund: 10 }, { date: "2026-02-01", sales: 0, refund: 0 }] });
    const span = (from: string, to: string) => ({ from, to });
    expect(words(talk.follow("", { over: "/months", want: "change", how: "sum", of: { over: ["refund", "sales"] }, from: span("2026-01-01", "2026-01-31"), to: span("2026-02-01", "2026-02-28") }))).toMatch(/it is not known what changed\. It was 10% in Jan 2026, and there is no figure for Feb 2026\./);
  });
  it("another winner is not claimed when a figure is missing", () => {
    const rows = [{ id: 1, market: "Poland", paid: 20, refund: 0 }, { id: 2, market: "Spain", paid: 10, refund: 0 }, { id: 3, market: "Spain", paid: 100, refund: null }];
    const talk = createTalk({ orders: rows }, { terms: net });
    const t = talk.follow("", { over: "/orders", want: "rank", figure: "net sales", by: "market", order: "desc", top: 1, beside: "gross sales" });
    expect(words(t)).toContain("By net sales, of what is known, Poland is highest");
    expect(words(t)).not.toContain("instead");
    expect(words(t)).toContain("By gross sales, Spain is highest, at 110. Whether that is another one by both cannot be said, as Spain has no figure.");
  });
});

describe("a question that leans on an answer keeps its thread", () => {
  const sheets = sheetsOf({ sales: [
    { counter: "Grill", day: "2026-02-03", portions: 7 }, { counter: "Wok", day: "2026-02-03", portions: 9 }, { counter: "Deli", day: "2026-02-03", portions: 11 },
    { counter: "Grill", day: "2026-03-03", portions: 12 }, { counter: "Wok", day: "2026-03-03", portions: 6 }, { counter: "Deli", day: "2026-03-03", portions: 4 },
  ] });
  const march = { field: "day", during: { from: "2026-03-01", to: "2026-03-31" } } as const, feb = { field: "day", during: { from: "2026-02-01", to: "2026-02-28" } } as const;
  const list: Ask = { over: "/sales", want: "rank", how: "sum", of: "portions", by: "counter", order: "desc", where: [march] };
  const doubts = (q: string, said: object, last: Ask) => { const c = checkAsk(said, sheets, q, { last, earlier: ["Portions by counter in March"] }); if (!c.ok) throw new Error(JSON.stringify(c.problems)); return c.doubts.join(" "); };
  const alone: Ask = { ...list, where: [march, { field: "counter", not: ["Wok"] }] };

  it("what is dropped does not take along what is written in its place", () => {
    const c = checkAsk({ keep: true, drop: ["where", "tally"], where: [feb], tally: true }, sheets, "How many counters in total in February?", { last: alone });
    expect(c.ok && c.ask).toMatchObject({ where: [feb], tally: true });
  });
  it("bringing one thing back is not leaving out the month", () => {
    expect(doubts("Bring Wok back in", { keep: true, drop: ["where"] }, alone)).toContain('had them on "day" and "counter"');
    expect(doubts("Bring Wok back in", { keep: true, drop: ["counter"] }, alone)).toBe("");
    expect(doubts("And for all time?", { keep: true, drop: ["where"] }, alone)).toBe("");
  });
  it("those two are the ones that were listed", () => {
    const two: Ask = { ...list, top: 2 };
    expect(doubts("Those same two, in February?", { keep: true, where: [feb] }, two)).toContain('"Those" are the things');
    expect(doubts("Those same two, in February?", { keep: true, drop: ["top"], where: [feb] }, two)).toContain('"Those" are the things');
    expect(doubts("Those same two, in February?", { keep: true, drop: ["top"], where: [feb, { field: "counter", is: ["Grill", "Wok"] }] }, two)).toBe("");
    expect(doubts("And the top two in February?", { keep: true, where: [feb] }, two)).toBe("");
    expect(doubts("Show them the other way round", { keep: true, order: "asc" }, two)).toBe("");
  });
  it("what does not add up is known by its name, however the name is written", () => {
    const adds = (...keys: string[]) => { const sheets = sheetsOf({ rows: [1, 2, 3].map((i) => ({ id: `r${i}`, ...Object.fromEntries(keys.map((k, j) => [k, i * 7 + j])) })) }).sheets[0]!; return Object.fromEntries(sheets.columns.flatMap((c) => (c.role === "measure" ? [[c.key, c.adds]] : []))); };
    for (const k of ["score", "average_wait", "duration_avg", "temperature", "market_share", "roas", "churn_rate", "unit_price", "list_price", "marketShareSpain"]) expect([k, adds(k)[k]]).toEqual([k, "rate"]);
    for (const k of ["employees", "available", "available_seats", "active_users", "account_balance"]) expect([k, adds(k)[k]]).toEqual([k, "level"]);
    for (const k of ["price", "total_price", "shares", "postShares", "community_price", "interactive_sessions", "active_minutes", "amount", "open_tickets"]) expect([k, adds(k)[k]]).toEqual([k, "sum"]);
    expect(adds("price", "quantity", "total_price")).toMatchObject({ price: "rate", total_price: "sum" });
  });
  it("back in is with the others", () => {
    for (const where of [[{ field: "counter", is: ["Wok"] }], [feb]]) expect(doubts("Bring Wok back in", { keep: true, where }, alone)).toContain('"drop": ["counter"]');
    expect(doubts("Bring Wok back in, February", { keep: true, drop: ["counter"], where: [feb] }, alone)).toBe("");
  });
  it("over 526.76 is not that many cents", () => {
    const bills = sheetsOf({ currency: "USD", bills: [{ site: "A", invoice_cents: 68428 }, { site: "B", invoice_cents: 39386 }] });
    const over = (q: string, above: number) => checkAsk({ over: "/bills", want: "rank", how: "sum", of: "invoice_cents", by: "site", having: [{ on: "value", above }] }, bills, q);
    const c = over("Invoices by site, just those over 526.76", 526.76);
    expect(c.ok ? "" : c.problems.map(sayProblem).join()).toContain("52676 in that field");
    expect(over("Invoices by site, just those over 526.76", 52676)).toMatchObject({ ok: true, doubts: [] });
    const whole = over("Invoices by site, just those over 500", 500);
    expect(whole.ok && whole.doubts.join()).toContain("50000");
    expect(over("Invoices by site, just those over 500 cents", 500)).toMatchObject({ ok: true, doubts: [] });
  });
  it("over 5 is about the figures on the page", () => {
    expect(doubts("Just those over 5", { keep: true, where: [{ field: "portions", above: 5 }] }, list)).toContain('"having"');
    expect(doubts("Just those over 5", { keep: true, having: [{ on: "value", above: 5 }] }, list)).toBe("");
  });
  it("the same answer again is asked about, and a condition on nothing is none", () => {
    expect(doubts("And for the month before?", { keep: true }, (checkAsk(list, sheets, "Portions by counter in March") as { ask: Ask }).ask)).toContain("once more");
    expect(checkAsk({ keep: true, where: [{ field: "counter", is: [] }] }, sheets, "Just those", { last: list })).toMatchObject({ ok: false, problems: [{ code: "shape" }] });
  });
});

it("clicks add up whatever was paid for them", () => {
  const rows = [{ site: "A", clicks: 10, currency: "EUR", net: 5 }, { site: "B", clicks: 20, currency: "USD", net: 6 }];
  const get = (of: unknown) => createTalk({ ads: rows }).follow("", { over: "/ads", want: "value", how: "sum", of });
  expect(words(get("clicks"))).toBe("Clicks: 30.");
  expect(get("net").ok).toBe(false);
  expect(get({ over: ["net", "clicks"] }).ok).toBe(false);
});
