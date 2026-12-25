/** A team's own words: used when they are said, never picked for the person, and shown for what they are. */
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { askPrompt, checkAsk, createDesk, createTalk, openAnswer, sheetsOf, type Ask, type DeskAnswer, type Terms, type Turn } from "../src/ask/index.js";
import { openTable } from "../src/ask/sql.js";

const today = "2026-12-01";
const ORDERS = { orders: [
  { id: 1, placed_on: "2026-10-03", market: "Germany", customer: "Ada", status: "Paid", paid_cents: 7599, refund_cents: 0 },
  { id: 2, placed_on: "2026-10-19", market: "Spain", customer: "Bo", status: "Paid", paid_cents: 12400, refund_cents: 2400 },
  { id: 3, placed_on: "2026-11-02", market: "Spain", customer: "Ada", status: "Test", paid_cents: 5000, refund_cents: 5000 },
  { id: 4, placed_on: "2026-11-21", market: "Germany", customer: "Cy", status: "Paid", paid_cents: 20100, refund_cents: 100 },
] };
const terms: Terms = {
  "net sales": { of: { minus: ["paid_cents", "refund_cents"] }, where: [{ field: "status", not: ["Test"] }], also: ["net revenue"], about: "What we report" },
  "gross sales": { of: "paid_cents" },
  sales: { readings: ["net sales", "gross sales"] },
  "active customers": { of: "customer", how: "distinct", where: [{ field: "placed_on", last: 30 }] },
  recent: { where: [{ field: "placed_on", last: 30 }] },
  "large order": { where: [{ field: "paid_cents", atLeast: 10000 }] },
  margin: { of: { minus: ["paid_cents", "cost_cents"] } },
};
const sheets = sheetsOf(ORDERS, { terms, today });
const check = (question: string, ask: unknown, last?: Ask) => checkAsk(ask, sheets, question, { today, ...(last ? { last } : {}) });
const codes = (question: string, ask: unknown) => { const c = check(question, ask); return c.ok ? [] : c.problems.map((p) => p.code); };
const good = (question: string, ask: unknown, last?: Ask) => { const c = check(question, ask, last); if (!c.ok) throw new Error(JSON.stringify(c.problems)); return c; };
const words = (t: Turn | DeskAnswer) => ("message" in t ? t.message.parts.map((p) => (p.type === "text" ? p.text : "")).join("") : t.problems.join(" "));
const talk = (...said: unknown[]) => { let n = 0; return createTalk(ORDERS, { terms, today, say: async () => said[Math.min(n++, said.length - 1)] }); };

describe("words a team has defined", () => {
  it("are told to the model by name, and what is made of missing fields is not", () => {
    const prompt = askPrompt("Net sales?", sheets, { today });
    expect(prompt).toContain('"net sales" ("net revenue"): a figure. What we report');
    expect(prompt).toContain('"sales": can mean "net sales" or "gross sales"');
    expect(prompt).not.toContain('"margin"');
  });

  it("stand for what the app says, whatever a model puts beside them", () => {
    const { ask } = good("Net sales by market?", { want: "rank", figure: "net sales", of: "paid_cents", how: "avg", called: "x", by: "market", where: [{ field: "market", is: ["Spain"], term: "net sales" }] });
    expect(ask).toMatchObject({ how: "sum", of: { minus: ["paid_cents", "refund_cents"] }, called: "net sales", figure: "net sales", where: [{ field: "status", not: ["Test"], term: "net sales" }] });
    expect(ask.where).toHaveLength(1);
  });

  it("a question that has one is not answered without it", () => {
    expect(codes("Net sales by market?", { want: "rank", how: "sum", of: "paid_cents", by: "market" })).toEqual(["term"]);
    expect(codes("What is our net revenue?", { want: "value", how: "sum", of: { minus: ["paid_cents", "refund_cents"] } })).toEqual(["term"]);
    expect(codes("How many large orders?", { want: "value", how: "count" })).toEqual(["term"]);
    expect(codes("Paid by market?", { want: "rank", how: "sum", of: "paid_cents", by: "market", called: "net sales" })).toEqual(["term"]);
    expect(codes("How many big ones?", { want: "value", how: "count", terms: ["huge order"] })).toEqual(["no-term"]);
    expect(codes("Margin by market?", { want: "rank", how: "sum", of: "paid_cents", by: "market" })).toEqual(["lacks"]);
  });

  it("a name that was not defined cannot be claimed", () => {
    const c = checkAsk({ want: "value", figure: "net sales", how: "sum", of: "paid_cents" }, sheetsOf(ORDERS), "How much?");
    expect(!c.ok && c.problems[0]!.code).toBe("no-term");
    const slipped = checkAsk({ want: "value", how: "count", where: [{ field: "market", is: ["Spain"], term: "large order" }] }, sheetsOf(ORDERS), "How many?");
    expect(slipped.ok && slipped.ask.where).toBeFalsy();
  });

  it("the answer says what they stand for, from what was worked out", async () => {
    const t = await talk({ want: "rank", figure: "net sales", by: "market", order: "desc" }).ask("Net sales by market?");
    expect(words(t)).toBe("Germany is highest at 275.99, then Spain at 100. All together: 375.99. Net sales: paid less refund, without Test.");
    const n = await talk({ want: "value", figure: "active customers" }).ask("How many active customers do we have?");
    expect(words(n)).toContain("2");
    expect(words(n)).toContain("Active customers: different customer, placed on Nov 2, 2026 to Dec 1, 2026.");
  });

  it("one that says which rows count is one part to take away", async () => {
    const t = await talk({ want: "value", how: "count", terms: ["large order", "recent"], where: [{ field: "market", is: ["Germany"] }] }).ask("How many recent large orders in Germany?");
    if (!t.ok) throw new Error(words(t));
    expect(t.found.value).toBe(1);
    expect(t.parts.map((p) => p.text)).toEqual(["large order", "recent", "Germany only"]);
    expect(t.parts[0]!.without).toMatchObject({ terms: ["recent"] });
    expect(t.parts[0]!.without.where).toHaveLength(2);
  });

  it("the model does not choose between two meanings: the person does", async () => {
    const it = talk({ want: "rank", figure: "net sales", by: "market" });
    const t = await it.ask("Sales by market?");
    expect(t.ok).toBe(false);
    expect(words(t)).toBe("\u201csales\u201d can be read in more than one way: net sales, or gross sales.");
    expect(t.next!.map((s) => s.text)).toEqual(["Net sales", "Gross sales"]);
    expect(t.next!.map((s) => { const a = it.follow("Sales by market?", s.ask); return a.ok && a.found.items!.map((i) => i.value); })).toEqual([[27599, 10000], [27699, 17400]]);
    // Once chosen, it is what "sales" means in the next question.
    expect(good("And sales in Spain?", { keep: true, where: [{ field: "market", is: ["Spain"] }] }, t.next![1]!.ask).ask.figure).toBe("gross sales");
    // Whatever the model writes, and after a question about something else.
    expect(good("And sales in Spain?", { want: "value", figure: "net sales", where: [{ field: "market", is: ["Spain"] }] }, t.next![1]!.ask).ask).toMatchObject({ figure: "gross sales", of: "paid_cents" });
    const later = talk({ want: "value", how: "count" }, { want: "rank", figure: "net sales", by: "status" });
    later.follow("Gross sales", t.next![1]!.ask);
    await later.ask("How many orders?");
    const then = await later.ask("Sales by status?");
    expect(then.ok && then.ask.figure).toBe("gross sales");
    // Said in full, there is nothing to choose.
    expect(good("Net sales, not total sales?", { want: "value", figure: "net sales" }).ask.figure).toBe("net sales");
  });

  it("follow a change to the answer, and go when they are dropped", () => {
    const last = good("Net sales by market for large orders", { want: "rank", figure: "net sales", by: "market", terms: ["large order"] }).ask;
    const more = good("Only Spain", { keep: true, where: [{ field: "market", is: ["Spain"] }] }, last).ask;
    expect([more.figure, more.terms, more.where!.length]).toEqual(["net sales", ["large order"], 3]);
    const all = good("All sizes", { keep: true, drop: ["large order"] }, last).ask;
    expect([all.figure, all.terms, all.where!.length]).toEqual(["net sales", undefined, 1]);
    const other = good("Refunds instead", { keep: true, of: "refund_cents" }, last).ask;
    expect([other.figure, other.called, other.of, other.where!.map((c) => c.term)]).toEqual([undefined, undefined, "refund_cents", ["large order"]]);
    const gross = good("Gross sales instead", { keep: true, figure: "gross sales" }, last).ask;
    expect([gross.of, gross.called]).toEqual(["paid_cents", "gross sales"]);
  });

  it("say when the setup is wrong, before anyone asks", () => {
    const open = (t: Terms) => () => sheetsOf(ORDERS, { terms: t });
    expect(open({ a: { readings: ["b", "c"] } })).toThrow('"a" can be read as "b"');
    expect(open({ a: {} })).toThrow("says nothing");
    expect(open({ a: { where: [{ field: "placed_on", last: 30 }] } })).toThrow('needs "today"');
  });
});

describe("a doubt that is left", () => {
  it("is told to the person when the model stands by what it wrote", async () => {
    const same = { want: "value", figure: "net sales" };
    const t = await talk(same, same).ask("Net sales and gross sales?");
    expect(words(t)).toMatch(/This does not say anything about \u201cgross sales\u201d\.$/);
    const all = { want: "value", how: "count" };
    expect(words(await talk(all, all).ask("How many overdue ones are there?"))).toContain("\u201coverdue\u201d in the question changed nothing.");
  });

  it("is not told when there was none", async () => {
    const t = await talk({ want: "value", figure: "gross sales" }).ask("Gross sales?");
    expect(t.ok && t.notes).toBeUndefined();
  });

  it("stays with the answer in a chat, and goes with the next one", () => {
    const desk = createDesk({ questions: ["Net sales and gross sales?"], terms, today });
    desk.shows("orders")({ toolCallId: "c1", output: ORDERS });
    const ask = { over: "/orders/orders", want: "value", figure: "net sales" };
    expect(desk.tool.execute(ask)).toHaveProperty("problems");
    const a = desk.tool.execute(ask);
    expect(a.ok && a.notes).toHaveLength(1);
    const open = openAnswer(a, ORDERS)!;
    const text = (o: typeof open) => (o.turn.message.parts[0] as { text: string }).text;
    expect(text(open)).toBe(words(a));
    if (!open.turn.ok) throw new Error("no answer");
    expect(text(open.go(open.turn.next[0]!) as typeof open)).not.toContain("does not say anything");
  });
});

describe("a choice in a chat", () => {
  it("is a press, on rows and on a page that has no definitions", () => {
    const desk = createDesk({ questions: ["Sales by market?"], terms, today });
    desk.shows("orders")({ toolCallId: "c1", output: ORDERS });
    const a = desk.tool.execute({ over: "/orders/orders", want: "rank", figure: "net sales", by: "market" });
    expect(a).toMatchObject({ ok: false, source: "c1", next: [{ text: "Net sales" }, { text: "Gross sales" }] });
    expect(desk.done({ steps: [{ toolResults: [{ output: a }] }] })).toBe(true);
    const open = openAnswer(JSON.parse(JSON.stringify(a)) as DeskAnswer, ORDERS)!;
    const then = open.go(open.turn.next![1]!) as typeof open;
    expect(then.turn.ok && (then.turn.message.parts[0] as { text: string }).text).toContain("Gross sales: paid.");
    expect(then.back).toBe(open);
    // What was pressed is what the next question leans on.
    const now = then.turn.ok ? then.turn.ask : undefined;
    expect(desk.tool.toModelOutput({ output: { ...a, now } as DeskAnswer }).value).toContain('"figure":"gross sales"');
  });

  it("goes back to the database, which has the same words", async () => {
    const db = new DatabaseSync(":memory:");
    db.exec("CREATE TABLE orders (id INTEGER, placed_on TEXT, market TEXT, customer TEXT, status TEXT, paid_cents INTEGER, refund_cents INTEGER)");
    for (const o of ORDERS.orders) db.prepare("INSERT INTO orders VALUES (?,?,?,?,?,?,?)").run(o.id, o.placed_on, o.market, o.customer, o.status, o.paid_cents, o.refund_cents);
    const { margin: _, ...own } = terms;
    const columns = { id: { is: "id" }, placed_on: { is: "date" }, market: { is: "name" }, customer: { is: "name" }, status: { is: "name" }, paid_cents: { is: "figure", label: "Paid" }, refund_cents: { is: "figure", label: "Refund" } } as const;
    const query = (sql: string, params: readonly unknown[]) => db.prepare(sql).all(...(params as string[])) as Record<string, unknown>[];
    await expect(openTable({ table: { name: "orders", columns, terms }, dialect: "sqlite", only: "all", today, query })).rejects.toThrow('"margin" is made of "cost_cents"');
    const source = await openTable({ table: { name: "orders", columns, terms: own }, dialect: "sqlite", only: "all", today, query });
    const desk = createDesk({ questions: ["Sales by market?"], tables: [source], today });
    expect(desk.about).toContain('"net sales"');
    const a = await desk.tool.execute({ over: "/orders", want: "rank", figure: "net sales", by: "market" });
    expect(a).toMatchObject({ ok: false, held: true });
    const open = openAnswer(a, undefined, {}, (q, ask) => source.answer(q, ask))!;
    const then = await open.go(open.turn.next![0]!);
    const said = (then.turn.message.parts[0] as { text: string }).text;
    expect(said).toContain("Net sales: paid less refund, without Test.");
    // The browser sends the ask: it cannot make a word mean something else.
    const forged = await source.answer("?", { over: "/orders", want: "value", figure: "net sales", of: "paid_cents", how: "sum" });
    expect(forged.ok && forged.ask.of).toEqual({ minus: ["paid_cents", "refund_cents"] });
    const active = await source.answer("Active customers?", { over: "/orders", want: "value", figure: "active customers" });
    expect(words(active)).toContain("2");
  });
});
