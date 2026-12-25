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
const check = (question: string, ask: unknown, last?: Ask, picked?: readonly string[]) => checkAsk(ask, sheets, question, { today, ...(last ? { last } : {}), ...(picked ? { picked } : {}) });
const codes = (question: string, ask: unknown) => { const c = check(question, ask); return c.ok ? [] : c.problems.map((p) => p.code); };
const good = (question: string, ask: unknown, last?: Ask, picked?: readonly string[]) => { const c = check(question, ask, last, picked); if (!c.ok) throw new Error(JSON.stringify(c.problems)); return c; };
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
    expect(words(n)).toContain("Active customers: number of different customers, placed on Nov 2 to Dec 1, 2026.");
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
    expect(words(t)).toBe("\u201csales\u201d can be read in more than one way: net sales, or gross sales. Either way, Germany is highest.");
    expect(t.next!.map((s) => s.text)).toEqual(["Net sales", "Gross sales", "Show both"]);
    expect(t.next!.map((s) => { const a = it.follow("Sales by market?", s.ask); return a.ok && a.found.items!.map((i) => i.value); })).toEqual([[27599, 10000], [27699, 17400], [27599, 10000]]);
    // Once picked it holds, whatever the model writes.
    expect(good("And sales in Spain?", { keep: true, where: [{ field: "market", is: ["Spain"] }] }, t.next![1]!.ask, ["gross sales"]).ask.figure).toBe("gross sales");
    expect(good("And sales in Spain?", { want: "value", figure: "net sales", where: [{ field: "market", is: ["Spain"] }] }, undefined, ["gross sales"]).ask).toMatchObject({ figure: "gross sales", of: "paid_cents" });
    // Said in full, there is nothing to choose.
    expect(good("Net sales, not total sales?", { want: "value", figure: "net sales" }).ask.figure).toBe("net sales");
  });

  it("asking for the other one once does not change what was picked", async () => {
    const spain = { want: "rank", by: "market", order: "desc" };
    const net = { ...spain, figure: "net sales" };
    const it = talk(net, { ...spain, figure: "gross sales" }, net, { want: "value", how: "count" }, { ...spain, figure: "gross sales" });
    const first = await it.ask("Sales by market?");
    it.follow("Net sales", first.next![0]!.ask);
    const figure = async (q: string) => { const t = await it.ask(q); return t.ok ? t.ask.figure : words(t); };
    expect(await figure("For this question only, gross sales by market")).toBe("gross sales");
    expect(await figure("Which market had the highest sales?")).toBe("net sales");
    expect(await figure("How many orders?")).toBeUndefined();
    expect(await figure("Sales by market")).toBe("net sales");
    // Nobody picked anything here.
    expect(codes("And sales?", net)).toEqual(["choose"]);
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

  it("one about now is not worked out for another time", () => {
    const october = { field: "placed_on", during: { from: "2026-10-01", to: "2026-10-31" } };
    expect(codes("Active customers in October?", { want: "value", figure: "active customers", where: [october] })).toEqual(["now"]);
    expect(codes("Active customers by month?", { want: "trend", figure: "active customers", by: "placed_on", grain: "month" })).toEqual(["now"]);
    expect(codes("Recent orders by market?", { want: "rank", how: "count", terms: ["recent"], by: "market" })).toEqual([]);
  });

  it("a name in the data is not taken for one", () => {
    const team = { costs: [{ team: "Sales", spent: 5 }, { team: "Support", spent: 7 }] };
    const c = checkAsk({ want: "value", how: "sum", of: "spent", where: [{ field: "team", is: ["Sales"] }] }, sheetsOf(team, { terms: { net: { of: "spent" }, gross: { how: "count" }, sales: { readings: ["net", "gross"] } } }), "What did Sales spend?");
    expect(c.ok).toBe(true);
  });

  it("say when the setup is wrong, before anyone asks", () => {
    const open = (t: Terms) => () => sheetsOf(ORDERS, { terms: t });
    expect(open({ a: { readings: ["b", "c"] } })).toThrow('"a" can be read as "b"');
    expect(open({ a: {} })).toThrow("says nothing");
    expect(open({ a: { where: [{ field: "placed_on", last: 30 }] } })).toThrow('needs "today"');
  });
});

describe("a model that stops at a defined word", () => {
  const stopped = { stop: "ambiguous", about: "sales", readings: ["net sales", "gross sales"] };
  const whole = { want: "rank", figure: "net sales", by: "market", order: "desc" };
  it("is told to go on, so there is something to press", async () => {
    const t = await talk(stopped, whole).ask("Sales by market?");
    expect(!t.ok && t.next?.map((s) => s.text)).toEqual(["Net sales", "Gross sales", "Show both"]);
    const desk = createDesk({ questions: ["Sales by market?"], today, terms });
    desk.shows("orders")({ toolCallId: "c1", input: {}, output: ORDERS });
    expect(words(desk.tool.execute(stopped) as DeskAnswer)).toContain("Write the whole object with \"net sales\"");
    // Once. If it stops again, the person is told.
    expect(words(desk.tool.execute(stopped) as DeskAnswer)).toContain("more than one way");
  });
  it("may stop at any other word", async () => {
    expect(words(await talk({ stop: "ambiguous", about: "best", readings: ["a", "b"] }).ask("The best market?"))).toContain("best");
  });
});

describe("a doubt that is left", () => {
  it("is told to the person when the model stands by what it wrote", async () => {
    const same = { want: "value", figure: "net sales" };
    const t = await talk(same, same).ask("Net sales and gross sales?");
    expect(words(t)).toMatch(/This does not say anything about \u201cgross sales\u201d\.$/);
  });

  it("a count of everything is not given for a count of some", async () => {
    const all = { want: "value", how: "count", called: "overdue orders" };
    const it = talk(all, all);
    const t = await it.ask("How many overdue ones are there?");
    expect([t.ok, words(t)]).toEqual([false, "I could not tell what \u201coverdue\u201d means in this data, so there is no count of those."]);
    expect(t.next!.map((s) => s.text)).toEqual([`Count all ${ORDERS.orders.length} orders`]);
    // Then it goes by its own name.
    expect(words(it.follow(t.next![0]!.text, t.next![0]!.ask))).toBe(`${ORDERS.orders.length} orders.`);
  });

  it("the same in a chat", async () => {
    const all = { want: "value", how: "count" };
    const desk = createDesk({ questions: ["How many overdue orders are there?"], today });
    desk.shows("orders")({ toolCallId: "c1", input: {}, output: ORDERS });
    const said = { ...all, over: "/orders/orders" };
    const first = desk.tool.execute(said) as DeskAnswer;
    expect("problems" in first && first.problems.join()).toContain("overdue");
    const second = desk.tool.execute(said) as DeskAnswer;
    expect(second.ok === false && "next" in second && second.next?.map((s) => s.text)).toEqual([`Count all ${ORDERS.orders.length} orders`]);
    const open = openAnswer(second, ORDERS)!;
    expect(((await open.go(open.turn.next![0]!)).turn.message.parts[0] as { text: string }).text).toBe(`${ORDERS.orders.length} orders.`);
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

describe("two meanings next to each other", () => {
  const REGIONS = { orders: [{ region: "East", kind: "Web", paid: 1000, refund: 400 }, { region: "West", kind: "Web", paid: 800, refund: 0 }, { region: "North", kind: "Shop", paid: 100, refund: 0 }] };
  const two: Terms = { "net sales": { of: { minus: ["paid", "refund"] } }, "gross sales": { of: "paid" }, sales: { readings: ["net sales", "gross sales"] } };
  const over = createTalk(REGIONS, { terms: two });
  const say = (ask: object) => over.follow("", { over: "/orders", how: "sum", ...ask } as Ask);
  const items = (t: Turn) => (t.message.data as { items?: unknown }).items;

  it("says that it matters before anyone picks", async () => {
    const t = await createTalk(REGIONS, { terms: two, say: async () => ({ want: "rank", figure: "net sales", by: "region", order: "desc" }) }).ask("Which region has the highest sales?");
    expect(words(t)).toContain("It changes the answer: West is highest by net sales, and East is highest by gross sales.");
    const v = await createTalk(REGIONS, { terms: two, say: async () => ({ want: "value", figure: "net sales" }) }).ask("What are our sales?");
    expect(words(v)).toContain("By net sales it is 1,500, and by gross sales it is 1,900.");
  });

  it("says nothing of it when a figure is missing", async () => {
    const t = await createTalk({ orders: [...REGIONS.orders, { region: "South", kind: "Web", paid: 9000, refund: null }] }, { terms: two, say: async () => ({ want: "rank", figure: "net sales", by: "region" }) }).ask("Sales by region?");
    expect(words(t)).toMatch(/or gross sales\.$/);
  });

  it("shows both, says who comes first by each, and changes both", () => {
    const t = say({ want: "rank", figure: "net sales", by: "region", order: "desc", beside: "gross sales" });
    expect(words(t)).toBe("By net sales, West is highest at 800, then East at 600. All together: 1,500. By gross sales, it is East instead, at 1,000. Net sales: paid less refund. Gross sales: paid.");
    expect(items(t)).toEqual([{ name: "West", value: 800, other: 800 }, { name: "East", value: 600, other: 1000 }, { name: "North", value: 100, other: 100 }]);
    if (!t.ok) return;
    expect(t.parts.map((p) => p.text)).toEqual(["beside gross sales"]);
    const only = over.follow("", { ...t.ask, where: [{ field: "kind", is: ["Shop"] }] });
    expect(words(only)).toContain("By gross sales, North is highest too, at 100.");
    const byKind = over.follow("", t.choices.find((c) => c.part === "by")!.options.find((s) => s.text === "by kind")!.ask);
    expect(items(byKind)).toEqual([{ name: "Web", value: 1400, other: 1800 }, { name: "Shop", value: 100, other: 100 }]);
    const total = say({ want: "value", figure: "net sales", beside: "gross sales" });
    expect(words(total)).toContain("By gross sales, it is 1,900: 400 more.");
  });

  it("the first by the other meaning is there, though it is not among those asked for", () => {
    const t = say({ want: "rank", figure: "net sales", by: "region", order: "desc", top: 1, where: [{ field: "region", not: ["North"] }], beside: "gross sales" });
    expect(items(t)).toEqual([{ name: "West", value: 800, other: 800 }, { name: "East", value: 600, other: 1000 }]);
  });

  it("is offered on an answer, asked for in words, and taken away", () => {
    const t = say({ want: "rank", figure: "net sales", by: "region" });
    expect(t.ok && t.next[0]!.text).toBe("Compare with gross sales");
    const c = checkAsk({ want: "rank", figure: "net sales", beside: "gross sales", by: "region" }, sheetsOf(REGIONS, { terms: two }), "Net and gross sales by region?");
    expect(c.ok && [c.doubts, c.ask.beside?.name]).toEqual([[], "gross sales"]);
    const without = checkAsk({ keep: true, drop: ["gross sales"] }, sheetsOf(REGIONS, { terms: two }), "Only net", { last: c.ok ? c.ask : undefined! });
    expect(without.ok && without.ask.beside).toBeUndefined();
  });

  it("goes for words that say which rows count", () => {
    const rows: Terms = { "web order": { where: [{ field: "kind", is: ["Web"] }] }, "large order": { where: [{ field: "paid", atLeast: 900 }] }, "key order": { readings: ["web order", "large order"] } };
    const t = createTalk(REGIONS, { terms: rows }).follow("", { over: "/orders", want: "value", how: "count", terms: ["web order"], beside: "large order" } as never);
    expect(words(t)).toBe("2 orders (web order). By large order, it is 1: 1 less. Web order: Web only. Large order: paid at least 900.");
  });

  it("cannot be given another meaning by a page or a model", () => {
    const t = say({ want: "value", figure: "net sales", beside: { name: "gross sales", instead: "net sales", how: "sum", of: "refund" } });
    expect(t.ok && t.ask.beside).toEqual({ name: "gross sales", instead: "net sales", of: "paid", how: "sum", where: [] });
    // Without definitions it is read as strictly as any ask.
    const page = createTalk(REGIONS).follow("", { over: "/orders", want: "value", how: "sum", of: "paid", figure: "x", beside: { name: "y", instead: "x", how: "sum", of: "no_such" } } as never);
    expect(page.ok && page.ask.beside).toBeUndefined();
  });
});

describe("a choice in a chat", () => {
  it("is a press, on rows and on a page that has no definitions", () => {
    const desk = createDesk({ questions: ["Sales by market?"], terms, today });
    desk.shows("orders")({ toolCallId: "c1", output: ORDERS });
    const a = desk.tool.execute({ over: "/orders/orders", want: "rank", figure: "net sales", by: "market" });
    expect(a).toMatchObject({ ok: false, source: "c1", next: [{ text: "Net sales" }, { text: "Gross sales" }, { text: "Show both" }] });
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
    const counting = createDesk({ questions: ["How many overdue orders are there?"], tables: [source], today });
    const all = { over: "/orders", want: "value", how: "count" };
    await counting.tool.execute(all);
    const held = await counting.tool.execute(all);
    expect(held.ok === false && "next" in held && held.next?.[0]?.text).toBe(`Count all ${ORDERS.orders.length} orders`);
    const opened = openAnswer(held, undefined, {}, (q, ask) => source.answer(q, ask))!;
    expect(((await opened.go(opened.turn.next![0]!)).turn.message.parts[0] as { text: string }).text).toBe(`${ORDERS.orders.length} orders.`);
    const desk = createDesk({ questions: ["Sales by market?"], tables: [source], today });
    expect(desk.about).toContain('"net sales"');
    const a = await desk.tool.execute({ over: "/orders", want: "rank", figure: "net sales", by: "market" });
    expect(a).toMatchObject({ ok: false, held: true });
    const open = openAnswer(a, undefined, {}, (q, ask) => source.answer(q, ask))!;
    const then = await open.go(open.turn.next![0]!);
    const said = (then.turn.message.parts[0] as { text: string }).text;
    expect(said).toContain("Net sales: paid less refund, without Test.");
    expect(words(a)).toContain("Either way, Germany is highest.");
    const both = await open.go(open.turn.next![2]!);
    expect((both.turn.message.parts[0] as { text: string }).text).toContain("By gross sales, Germany is highest too, at 27,699.");
    // The browser sends the ask: it cannot make a word mean something else.
    const forged = await source.answer("?", { over: "/orders", want: "value", figure: "net sales", of: "paid_cents", how: "sum" });
    expect(forged.ok && forged.ask.of).toEqual({ minus: ["paid_cents", "refund_cents"] });
    const active = await source.answer("Active customers?", { over: "/orders", want: "value", figure: "active customers" });
    expect(words(active)).toContain("2");
  });
});
