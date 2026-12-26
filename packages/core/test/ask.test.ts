import { describe, expect, it } from "vitest";
import { openAnswer, askPrompt, ASK_RULES, checkAsk, createDesk, createTalk, run, sheetsOf, type Found, type Turn } from "../src/ask/index.js";
import { timeOf } from "../src/ask/time.js";
import { createRegistry } from "../src/registry/index.js";
import { standardDefinitions } from "../src/catalog/definitions.js";
import { DEFAULT_LIMITS } from "../src/protocol/index.js";
import { normalizeMessage } from "../src/stream/message.js";
import { validateSurface } from "../src/validate/index.js";

const BILL = { currency: "USD", services: [
  { service: "Compute", team: "Platform", last_month: 820, this_month: 840 },
  { service: "Storage", team: "Platform", last_month: 200, this_month: 260 },
  { service: "Network", team: "Product", last_month: 90, this_month: 60 },
] };
const ORDERS = { orders: [
  { order: 6811, market: "East", paid_cents: 7599, refund_cents: 0, placed_at: "2026-10-03" },
  { order: 6812, market: "West", paid_cents: 12400, refund_cents: 2400, placed_at: "2026-10-19" },
  { order: 6813, market: "West", paid_cents: 5000, refund_cents: 5000, placed_at: "2026-11-02" },
  { order: 6814, market: "East", paid_cents: 20100, refund_cents: 100, placed_at: "2026-11-21" },
] };
const get = (data: unknown, ask: Record<string, unknown>) => {
  const c = checkAsk({ how: "sum", ...ask }, sheetsOf(data));
  if (!c.ok) throw new Error(JSON.stringify(c.problems));
  return run(c.ask, c.sheet);
};
const found = (data: unknown, ask: Record<string, unknown>): Found => {
  const r = get(data, ask);
  if (!r.ok) throw new Error(JSON.stringify(r));
  return r;
};
const pairs = (f: Found) => f.items!.map((i) => [i.name, i.value]);
const problems = (data: unknown, ask: Record<string, unknown>, question: string, today = "2026-11-30") => {
  const c = checkAsk(ask, sheetsOf(data), question, { today });
  return c.ok ? [] : c.problems.map((p) => p.code);
};
const said = (t: Turn) => (t.message.parts[0] as { text: string }).text;
const cards = (t: Turn) => t.message.parts.flatMap((p) => (p.type === "surface" ? Object.values(p.surface.nodes).map((n) => n.type) : []));

describe("what is worked out", () => {
  it("puts rows together, then keeps some, then orders, then takes the first", () => {
    expect(pairs(found(ORDERS, { want: "rank", of: "paid_cents", by: "market", order: "desc" }))).toEqual([["East", 27699], ["West", 17400]]);
    // Over 200 as a sum: no single row of West is.
    expect(pairs(found(ORDERS, { want: "rank", of: "refund_cents", by: "market", having: [{ on: "value", above: 7000 }] }))).toEqual([["West", 7400]]);
    expect(found(ORDERS, { want: "value", of: "paid_cents", by: "market", tally: true }).value).toBe(2);
  });

  it("works a figure out of two, and divides sums and not rates", () => {
    expect(found(ORDERS, { want: "value", of: { minus: ["paid_cents", "refund_cents"] } }).value).toBe(37599);
    const data = [{ page: "A", visits: 1000, orders: 10 }, { page: "B", visits: 10, orders: 5 }];
    // 15 of 1,010, and not the mean of 1% and 50%.
    expect(found(data, { want: "value", of: { over: ["orders", "visits"] } }).value).toBeCloseTo(15 / 1010, 10);
  });

  it("compares two columns, and two stretches of time", () => {
    const sides = found(BILL, { want: "change", by: "service", from: { key: "last_month" }, to: { key: "this_month" }, order: "desc" });
    expect([sides.before, sides.after, sides.value]).toEqual([1110, 1160, 50]);
    expect(pairs(sides)).toEqual([["Storage", 60], ["Compute", 20], ["Network", -30]]);
    const months = found(ORDERS, { want: "change", of: "paid_cents", from: { from: "2026-10-01", to: "2026-10-31" }, to: { from: "2026-11-01", to: "2026-11-30" } });
    expect([months.before, months.after]).toEqual([19999, 25100]);
  });

  it("does not take what it cannot see for 0", () => {
    const data = { services: [...BILL.services, { service: "Logs", team: "Product", last_month: null, this_month: 190 }] };
    const f = found(data, { want: "change", by: "service", from: { key: "last_month" }, to: { key: "this_month" } });
    expect(f.value).toBeNull();
    expect(f.unknown).toEqual(["Logs"]);
    expect(f.items!.find((i) => i.name === "Storage")!.value).toBe(60);
    expect(found(data, { want: "value", of: "last_month" }).value).toBeNull();
    // A row that does not say whether it belongs makes the whole unknown too.
    expect(found(data, { want: "value", how: "count", where: [{ field: "last_month", above: 100 }] }).value).toBeNull();
    // No rows from September is no figure of 0 for September.
    expect(get(ORDERS, { want: "change", of: "paid_cents", from: { from: "2026-09-01", to: "2026-09-30" }, to: { from: "2026-10-01", to: "2026-10-31" } })).toMatchObject({ ok: false, stop: "missing" });
  });

  it("refuses sums that make no sense", () => {
    const balances = [{ account: "A", date: "2026-10-31", balance: 10 }, { account: "A", date: "2026-11-30", balance: 12 }, { account: "B", date: "2026-11-30", balance: 5 }];
    expect(get(balances, { want: "value", of: "balance" })).toMatchObject({ ok: false, stop: "no-sum", why: "over-time" });
    expect(found(balances, { want: "value", of: "balance", where: [{ field: "date", is: ["2026-11-30"] }] }).value).toBe(17);
    expect(get([{ team: "A", margin_pct: 10 }, { team: "B", margin_pct: 30 }], { want: "value", of: "margin_pct" })).toMatchObject({ ok: false, stop: "no-sum", why: "rate" });
    const two = [{ invoice: "a", amount: 5, currency: "USD" }, { invoice: "b", amount: 7, currency: "EUR" }];
    expect(get(two, { want: "value", of: "amount" })).toMatchObject({ ok: false, stop: "no-sum", why: "currencies" });
    const each = found(two, { want: "rank", of: "amount", by: "currency" });
    expect([each.value, each.unit, each.mixed]).toEqual([undefined, undefined, true]);
  });

  it("leaves a total row out of the total", () => {
    const visits = [{ source: "Organic", visits: 60 }, { source: "Paid", visits: 40 }, { source: "All traffic", visits: 100 }];
    expect(found(visits, { want: "value", of: "visits" }).value).toBe(100);
    // "All Saints" is a shop: its figure is not what the others come to.
    expect(found([{ shop: "All Saints", sales: 7 }, { shop: "Zara", sales: 9 }], { want: "value", of: "sales" }).value).toBe(16);
  });

  it("holds on to a group of things found before", () => {
    const ads = ["Q3", "Q4"].flatMap((q, n) => [["A", 9, 1], ["B", 8, 7], ["C", 1, 20]].map(([ad, x, y]) => ({ quarter: `2026-${q}`, ad, spend: n ? y : x })));
    const f = found(ads, { want: "rank", of: "spend", by: "ad", where: [{ field: "quarter", is: ["2026-Q4"] }], among: { want: "rank", how: "sum", of: "spend", by: "ad", where: [{ field: "quarter", is: ["2026-Q3"] }], order: "desc", top: 2 } });
    expect(pairs(f)).toEqual([["B", 7], ["A", 1]]);
  });

  it("gives the same figures whatever order the rows come in", () => {
    const rows = Array.from({ length: 60 }, (_, i) => ({ id: i + 1, team: `T${i % 7}`, cost: ((i * 7919) % 1000) / 10, day: `2026-0${1 + (i % 6)}-1${i % 9}` }));
    const mixed = [...rows].sort((a, b) => ((a.id * 37) % 61) - ((b.id * 37) % 61));
    for (const how of ["sum", "avg", "median", "min", "max", "count"] as const) {
      const ask = { want: "rank", how, ...(how === "count" ? {} : { of: "cost" }), by: "team", where: [{ field: "day", during: { from: "2026-02-01", to: "2026-05-31" } }] } as const;
      const sorted = (d: unknown) => new Map(pairs(found(d, ask)).map(([k, v]) => [k, Number((v as number).toPrecision(9))]));
      expect(sorted(mixed)).toEqual(sorted(rows));
    }
  });
});

describe("whether an ask is this question's", () => {
  const spend = { over: "/services", want: "value", how: "sum", of: "this_month" };
  it("finds a name that was said and not used", () => {
    expect(problems(BILL, spend, "How much did we spend without Storage?")).toEqual(["left-out"]);
    expect(problems(BILL, { ...spend, where: [{ field: "service", not: ["Storage"] }] }, "How much did we spend without Storage?")).toEqual([]);
    expect(problems(BILL, { ...spend, where: [{ field: "service", is: ["Storage"] }] }, "How much did we spend without Storage?")).toEqual(["turned"]);
  });
  it("finds a figure nobody said", () => {
    expect(problems(BILL, { ...spend, want: "rank", by: "service", having: [{ on: "value", above: 100 }] }, "Which services are expensive?")).toEqual(["added"]);
    expect(problems(ORDERS, { over: "/orders", want: "value", how: "count", where: [{ field: "paid_cents", above: 10000 }] }, "How many orders over $100?")).toEqual([]);
  });
  it("finds a date that was said and not used", () => {
    expect(problems(ORDERS, { over: "/orders", want: "value", how: "sum", of: "paid_cents" }, "What did we take in October?")).toEqual(["left-out"]);
  });
  it("names the fields and the values there are", () => {
    expect(problems(BILL, { ...spend, of: "price" }, "")).toEqual(["no-field"]);
    expect(problems(BILL, { ...spend, where: [{ field: "service", is: ["Lambda"] }] }, "")).toEqual(["no-value"]);
  });
  it("lives through anything a model may write", () => {
    const odd: unknown[] = [null, 1, "x", [], {}, { want: "value" }, { want: "rank", of: {}, by: [] }, { want: "change", of: "this_month", from: "a", to: {} }, { ...spend, where: "x" }, { ...spend, where: [null, 5, { field: "service" }] }, { ...spend, of: { minus: ["this_month"] } }, { ...spend, of: { times: [{ minus: ["this_month", "last_month"] }, "__proto__"] } }, { ...spend, among: 4 }, { ...spend, top: -1 }, { ...spend, by: "constructor" }];
    for (const x of odd) expect(checkAsk(x, sheetsOf(BILL)).ok, JSON.stringify(x)).toBe(false);
  });
});

describe("a conversation", () => {
  const registry = createRegistry(Object.values(standardDefinitions));
  const valid = (t: Turn) => {
    for (const p of t.message.parts) if (p.type === "surface") {
      const r = validateSurface(p.surface, { registry, limits: DEFAULT_LIMITS, allowStaged: false });
      expect(r.ok ? [] : r.diagnostics).toEqual([]);
    }
  };
  it("answers one result four ways, by what was asked", () => {
    const talk = createTalk(BILL);
    const total = talk.follow("How much?", { want: "value", how: "sum", of: "this_month" });
    const why = talk.follow("What changed?", { want: "change", how: "sum", by: "service", from: { key: "last_month" }, to: { key: "this_month" } });
    const share = talk.follow("Split it", { want: "share", how: "sum", of: "this_month", by: "service" });
    const rows = talk.follow("Show me", { want: "rows" });
    expect([total, why, share, rows].map(cards)).toEqual([["Kpi"], ["Table", "BarChart", "Card"], ["DonutChart"], ["Table"]]);
    expect(said(why)).toBe("The total is up $50 (+4.5%), from $1,110 to $1,160. Storage rose the most, by $60 (+30%). Network fell by $30 (−33.3%).");
    for (const t of talk.turns) valid(t);
  });
  it("goes only where there is an answer", () => {
    const talk = createTalk(ORDERS, { today: "2026-11-30" });
    const first = talk.follow("November", { want: "value", how: "sum", of: "paid_cents", where: [{ field: "placed_at", during: { from: "2026-11-01", to: "2026-11-30" } }] });
    if (!first.ok) throw new Error(said(first));
    expect(first.next.map((n) => n.text)).toContain("Compare with Oct 2026");
    for (const step of [...first.next, ...first.parts.map((p) => ({ text: p.text, ask: p.without }))]) {
      const t = talk.follow(step.text, step.ask);
      expect(t.ok, step.text).toBe(true);
      valid(t);
      if (t.ok) for (const more of t.next) valid(talk.follow(more.text, more.ask));
    }
  });
  it("gives a model its mistake back once, then says it could not", async () => {
    const heard: string[] = [];
    const replies = ['{"want":"value","how":"sum","of":"cost"}', '```json\n{"want":"value","how":"sum","of":"this_month"}\n```'];
    const talk = createTalk(BILL, { say: async ({ prompt }) => (heard.push(prompt), replies[heard.length - 1]) });
    const t = await talk.ask("What do we spend?");
    expect([t.ok, said(t)]).toEqual([true, "This month: $1,160."]);
    expect(heard[1]).toContain('There is no field "cost"');
    const lost = await createTalk(BILL, { say: async () => "I think it is about $1,000" }).ask("What do we spend?");
    expect(lost).toMatchObject({ ok: false, stop: { stop: "not-read" } });
    expect(said(lost)).not.toContain("1,000");
  });
  it("tells a model about the answers before, and none of their figures", async () => {
    let last = "";
    const talk = createTalk(BILL, { say: async ({ prompt }) => ((last = prompt), { want: "rank", how: "sum", of: "this_month", by: "service", order: "desc", top: 2 }) });
    await talk.ask("The two biggest?");
    await talk.ask("And the 2 biggest again?");
    expect(last).toContain('It listed, in order: "Compute", "Storage"');
    expect(last).not.toContain("1160");
  });
  it("says why there is no figure", async () => {
    const t = await createTalk(BILL, { say: async () => ({ stop: "missing", what: "why costs change" }) }).ask("Why?");
    expect(said(t)).toBe("The data does not hold why costs change.");
    valid(t);
  });
});

it("does not guess which of 03/04/2026 is the month", () => {
  expect(timeOf("03/04/2026")).toBeUndefined();
  expect(timeOf("Q2 2026")).toMatchObject({ from: "2026-04-01", to: "2026-06-30" });
  expect(timeOf("2026-W01")).toMatchObject({ from: "2025-12-29", to: "2026-01-04" });
  expect(timeOf("2026-02-30")).toBeUndefined();
});
it("shows a model fields and some values, and stays small for a long list", () => {
  const rows = Array.from({ length: 5000 }, (_, i) => ({ id: `ord_${i}`, region: ["North", "South"][i % 2], amount_usd: i, day: "2026-11-01" }));
  expect(`${ASK_RULES}${askPrompt("Total by region?", sheetsOf(rows))}`.length).toBeLessThan(6500);
});

describe("a turn as a message", () => {
  const talk = createTalk({ tickets: Array.from({ length: 12 }, (_, i) => ({ ticket: i + 1, queue: ["Billing", "Login", "Bugs"][i % 3], hours_to_close: i === 4 ? null : 3 + i * 1.5 })) });
  const ask = { over: "/tickets", want: "rank", how: "avg", of: "hours_to_close", by: "queue", order: "desc", where: [{ field: "hours_to_close", not: [null] }] };

  it("is one that both renderers take as it is", () => {
    for (const turn of [talk.follow("By queue", ask), talk.follow("Highest", { ...ask, top: 1 }), talk.follow("Nonsense", {})]) {
      const read = normalizeMessage(turn.message, { limits: DEFAULT_LIMITS, registry: createRegistry(Object.values(standardDefinitions)) });
      expect(read.ok && read.message.parts.length).toBe(turn.message.parts.length);
      expect(read.ok && read.message.refused).toBeUndefined();
    }
  });

  it("says hours as hours, and a condition as people would", () => {
    const turn = talk.follow("By queue", ask);
    expect(turn.message.parts[0]).toMatchObject({ text: expect.stringMatching(/ is highest at [\d.]+\sh, then /) });
    expect(turn.ok && turn.parts.map((p) => p.text)).toEqual(["has hours to close"]);
  });

  it("shows a first place among the rest", () => {
    const turn = talk.follow("Highest", { ...ask, top: 1 });
    expect(turn.message.parts[0]).toMatchObject({ text: expect.stringMatching(/^Bugs is highest, at /) });
    expect((turn.message.data as { items: unknown[] }).items).toHaveLength(3);
    expect(turn.ok && turn.parts).toHaveLength(1);
  });
});

describe("a desk, for a chat with tools", () => {
  const rows = Array.from({ length: 200 }, (_, i) => ({ order: i + 1, market: ["Germany", "France", "Spain"][i % 3], paid_eur: 10 + (i % 7) }));
  const begin = (...questions: string[]) => {
    const desk = createDesk({ questions, today: "2026-11-30" });
    const told = desk.shows("orders")({ toolCallId: "call-1", output: { orders: rows } }).value;
    return { desk, told };
  };

  it("shows the model fields and not rows", () => {
    const { told } = begin("Sales by market?");
    expect(told).toContain('List "/orders/orders"');
    expect(told).toContain("200 rows");
    expect(told.length).toBeLessThan(900);
  });

  it("answers from the rows it kept, and says where they are", () => {
    const { desk } = begin("Sales by market?");
    const out = desk.tool.execute({ over: "/orders/orders", want: "rank", how: "sum", of: "paid_eur", by: "market", order: "desc" });
    expect(out).toMatchObject({ ok: true, source: "call-1", ask: { over: "/orders" }, text: expect.stringContaining("Germany is highest") });
    expect(JSON.parse(JSON.stringify(out))).toEqual(out);
    expect(desk.done({ steps: [{ toolResults: [{ output: out }] }] })).toBe(true);
  });

  it("gives the model its mistakes back, and is not done", () => {
    const { desk } = begin("Sales in Spain?");
    const out = desk.tool.execute({ over: "/orders/orders", want: "value", how: "sum", of: "paid_eur" });
    expect(out).toMatchObject({ ok: false, problems: [expect.stringContaining("Spain")] });
    expect(desk.done({ steps: [{ toolResults: [{ output: out }] }] })).toBe(false);
    expect(desk.tool.toModelOutput({ output: out }).value).toMatch(/^Not shown yet\./);
  });

  it("asks for the data first, and tells two results of one tool apart", () => {
    expect(createDesk({ questions: ["x"] }).tool.execute({ over: "/orders", want: "rows" })).toMatchObject({ problems: [expect.stringContaining("No data")] });
    const { desk } = begin("How many orders?");
    expect(desk.shows("orders")({ toolCallId: "call-1", output: { orders: rows } }).value).toContain('"/orders/orders"');
    expect(desk.shows("orders")({ toolCallId: "call-2", output: { orders: rows.slice(0, 50) } }).value).toContain('"/orders_2/orders"');
    expect(desk.tool.execute({ over: "/orders_2/orders", want: "value", how: "count" })).toMatchObject({ source: "call-2", text: "50 orders." });
  });

  it("says what cannot be answered, once", () => {
    const { desk } = begin("Why did Spain fall?");
    const out = desk.tool.execute({ stop: "missing", what: "a reason" });
    expect(out).toMatchObject({ ok: false, text: "The data does not say why." });
    expect(desk.done({ steps: [{ toolResults: [{ output: out }] }] })).toBe(true);
  });
});

it("does not take two ends for one figure", () => {
  const checked = checkAsk({ over: "/services", want: "rank", how: "sum", of: "this_month", by: "team", from: { key: "last_month" }, to: { key: "this_month" } }, sheetsOf(BILL));
  expect(checked).toMatchObject({ ok: false, problems: [{ code: "ends" }] });
});

it("does not call a field as it stands net of something", () => {
  const data = { orders: [{ market: "Spain", paid: 10, refund: 2 }, { market: "Italy", paid: 20, refund: 0 }] };
  const ask = { over: "/orders", want: "value", how: "sum", of: "paid", called: "net sales" };
  expect(checkAsk(ask, sheetsOf(data))).toMatchObject({ ok: false, problems: [{ code: "misnamed", said: "net" }] });
  expect(checkAsk({ ...ask, of: { minus: ["paid", "refund"] } }, sheetsOf(data)).ok).toBe(true);
});

describe("a stretch of time that is not over", () => {
  const days = { orders: Array.from({ length: 336 }, (_, i) => ({ placed_on: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), market: i % 2 ? "Spain" : "Italy", paid: 10 })) };
  const trend = { over: "/orders", want: "trend", how: "sum", of: "paid", by: "placed_on", grain: "month" };
  it("goes from one whole month to another, and says what the last one covers", () => {
    for (const today of [undefined, "2026-12-02"]) {
      const { message } = createTalk(days, { today }).follow("Sales by month", trend);
      expect(JSON.stringify(message.parts[0])).toContain("to 300 in Nov 2026. The highest was 310, in Mar 2026. Dec 2026 counts only up to Dec 2, 2026: 20.".replace("The highest was 310, in Mar 2026. ", ""));
    }
  });
  it("says so when two are compared", () => {
    const span = (from: string, to: string) => ({ from, to });
    const turn = createTalk(days, { today: "2026-12-02" }).follow("December against November", { over: "/orders", want: "change", how: "sum", of: "paid", from: span("2026-11-01", "2026-11-30"), to: span("2026-12-01", "2026-12-31") });
    expect(JSON.stringify(turn.message.parts[0])).toContain("Dec 2026 counts only up to Dec 2, 2026.");
  });
  it("leaves a list with one row a month alone", () => {
    const months = { sales: [1, 2, 3, 4].map((m) => ({ month: `2026-0${m}-01`, paid: m * 10 })) };
    const turn = createTalk(months).follow("Sales", { over: "/sales", want: "trend", how: "sum", of: "paid", by: "month", grain: "month" });
    expect(JSON.stringify(turn.message.parts[0])).not.toContain("counts only");
  });
});

it("compares two months of one market without a list of one", () => {
  const data = { orders: [["2026-01-05", "Spain", 10], ["2026-02-05", "Spain", 30], ["2026-02-06", "Italy", 5]].map(([placed_on, market, paid]) => ({ placed_on, market, paid })) };
  const ask = { over: "/orders", want: "change", how: "sum", of: "paid", by: "market", top: 1, where: [{ field: "market", is: ["Spain"] }, { field: "placed_on", during: { from: "2026-01-01", to: "2026-02-28" } }], from: { from: "2026-01-01", to: "2026-01-31" }, to: { from: "2026-02-01", to: "2026-02-28" } };
  const checked = checkAsk(ask, sheetsOf(data));
  expect(checked).toMatchObject({ ok: true, ask: { where: [{ field: "market", is: ["Spain"] }] } });
  expect(checked.ok && checked.ask).not.toHaveProperty("by");
  expect(checkAsk({ ...ask, where: [{ field: "placed_on", during: { from: "2026-02-01", to: "2026-02-28" } }] }, sheetsOf(data))).toMatchObject({ ok: false, problems: [{ code: "cut" }] });
});

it("cuts a figure that was divided to what a person reads, and offers no shares of a rate", () => {
  const data = { currency: "EUR", orders: [{ market: "Italy", paid: 29883.6, refund: 1000 }, { market: "Spain", paid: 30000, refund: 978 }, { market: "France", paid: 700, refund: 1 }] };
  const turn = createTalk(data).follow("Refund rate by market", { over: "/orders", want: "rank", how: "sum", of: { over: ["refund", "paid"] }, by: "market" });
  if (!turn.ok) throw new Error();
  expect(turn.message.data).toMatchObject({ items: [{ value: 0.0335 }, { value: 0.0326 }, { value: 0.00143 }] });
  expect(turn.next.map((s) => s.text)).not.toContain("As shares of the total");
});

it("sends a name nobody said back once, and takes it when it is meant", () => {
  const data = { orders: [{ order: 1, market: "Spain", status: "pending", paid: 10 }, { order: 2, market: "Italy", status: "closed", paid: 20 }] };
  const desk = createDesk({ questions: ["Paid in Italy?", "And how much is still open?"] });
  desk.shows("orders")({ toolCallId: "c1", output: data });
  const ask = (field: string, value: string) => desk.tool.execute({ over: "/orders/orders", want: "value", how: "sum", of: "paid", where: [{ field, is: [value] }] });
  expect(ask("market", "Spain")).toMatchObject({ ok: false, problems: [expect.stringContaining('Nobody has said "Spain"')] });
  expect(ask("market", "Italy").ok).toBe(true);
  expect(ask("status", "pending").ok).toBe(false);
  expect(ask("status", "pending").ok).toBe(true);
});

it("shows how far one figure moved in its own unit", () => {
  const data = { currency: "EUR", bills: [{ service: "Storage", last_month: 200, this_month: 250 }] };
  const turn = createTalk(data).follow("Change", { over: "/bills", want: "change", how: "sum", of: "this_month", from: { key: "last_month" }, to: { key: "this_month" } });
  expect(turn.message.data).toMatchObject({ value: 250, change: 50 });
  expect(JSON.stringify(turn.message.parts)).toContain("from last month");
});

it("names no winner of a tie, and counts nothing that has one row each", () => {
  const cities = [{ city: "Lyon", trips: 30 }, { city: "Porto", trips: 30 }, { city: "Ghent", trips: 7 }];
  const talk = createTalk(cities);
  expect(talk.openings.map((o) => o.text)).toEqual(["Trips by city", "Trips"]);
  const say = (t: Turn) => JSON.stringify(t.message.parts[0]);
  expect(say(talk.follow("", talk.openings[0]!.ask))).toContain("Lyon and Porto are highest, each at 30. All together: 67.");
  expect(say(createTalk(cities.slice(0, 2)).follow("", talk.openings[0]!.ask))).toContain("Both are the same, at 30.");
});

describe("asks once about what looks unlike the question", () => {
  const doubts = (data: unknown, ask: unknown, question: string) => {
    const c = checkAsk(ask, sheetsOf(data as never), question);
    return c.ok ? c.doubts.join(" ") : `refused: ${JSON.stringify(c.problems)}`;
  };
  const outages = { outages: [{ incident: "A", lasted_s: 600, state: "done" }, { incident: "B", lasted_s: 60, state: "done" }, { incident: "C", lasted_s: null, state: "open" }] };

  it("what went down, kept as what went up", () => {
    const cheaper = (limit: object) => doubts(BILL, { over: "/services", want: "value", how: "count", where: [{ field: { minus: ["this_month", "last_month"] }, ...limit }] }, "How many services got cheaper?");
    expect(cheaper({ above: 0 })).toContain("asks what went down");
    expect(cheaper({ below: 0 })).toBe("");
  });
  it("a count of every row, when the question says more", () => {
    const count = { over: "/outages", want: "value", how: "count" };
    expect(doubts(outages, count, "How many outages are pending?")).toContain('"pending"');
    expect(doubts(outages, count, "How many outages were there?")).toBe("");
  });
  it("rows left out for having no figure, where a total would hide them", () => {
    const ask = { over: "/outages", want: "value", how: "sum", of: "lasted_s" };
    expect(doubts(outages, { ...ask, where: [{ field: "lasted_s", not: [null] }] }, "Total time lasted?")).toContain("some are missing");
    expect(doubts(outages, ask, "Total time lasted?")).toBe("");
  });
  it("two stretches of time where no field says when a row was", () => {
    expect(doubts(BILL, { over: "/services", want: "change", how: "sum", of: "this_month", from: { from: "2026-10-01", to: "2026-10-31" }, to: { from: "2026-11-01", to: "2026-11-30" } }, "What changed?")).toContain("no-dates");
  });
});

it("reads a limit in the unit the ask was written in", () => {
  const data = { outages: [{ incident: "A", duration_seconds: 840 }, { incident: "B", duration_seconds: 540 }] };
  const turn = createTalk(data).follow("Which lasted over 10 minutes?", { over: "/outages", want: "rank", how: "sum", by: "incident", of: { over: ["duration_seconds", 60] }, having: [{ on: "value", above: 10 }] });
  if (!turn.ok) throw new Error(JSON.stringify(turn));
  expect(turn.found.items?.map((i) => i.name)).toEqual(["A"]);
  // Minutes less seconds is neither.
  expect(checkAsk({ over: "/outages", want: "value", how: "sum", of: { minus: [{ over: ["duration_seconds", 60] }, "duration_seconds"] } }, sheetsOf(data)).ok).toBe(false);
});

describe("a sentence claims no more than its figures do", () => {
  const says = (rows: object[], ask: object) => {
    const t = createTalk({ rows } as never).follow("", { over: "/rows", how: "sum", of: "paid", ...ask });
    return t.message.parts.flatMap((p) => (p.type === "text" ? [p.text] : [])).join(" ");
  };
  const two = (...of: [string, number | null, number | null][]) => of.map(([team, before, paid]) => ({ team, before, paid }));
  const moved = { want: "change", by: "team", from: { key: "before" }, to: { key: "paid" } };
  it("about what changed", () => {
    expect(says(two(["A", 1, null], ["B", null, 2]), moved)).toContain("What changed is not known.");
    expect(says(two(["A", 1, 1], ["B", null, 2]), moved)).toContain("Nothing changed in what is known.");
    expect(says(two(["A", 0, 5], ["B", 1, 6], ["C", 2, 3]), moved)).toContain("A and B rose the most, each by 5.");
    expect(says(two(["A", -10, 30], ["B", 1, 1]), moved)).toContain("A rose by 40.");
  });
  it("about parts of a whole", () => {
    expect(says(two(["A", 0, 10], ["B", 0, 20]), { want: "share", by: "team", how: "avg" })).toContain("Only a total can be shared out");
    expect(says(two(["A", 0, 100], ["B", 0, -50]), { want: "share", by: "team" })).not.toContain("%");
  });
  it("about how it went, and about what was counted", () => {
    const at = (...paid: number[]) => paid.map((p, i) => ({ day: `2026-0${i + 1}-10`, paid: p }));
    const trend = { want: "trend", by: "day", grain: "month" };
    expect(says(at(5, 5, 5), trend)).toContain("5 each time");
    expect(says(at(9, 3, 9), trend)).toContain("The lowest was 3, in Feb 2026.");
    const span = (m: number) => ({ from: `2026-0${m}-01`, to: `2026-0${m}-28` });
    expect(says([...at(1, 1), { day: "2026-02-11", paid: 1 }], { want: "change", how: "count", from: span(1), to: span(2) })).toContain("Number of rows is up 1 (+100%), from 1 to 2.");
  });
});

/** Found by GPT-6.3 Astra, reading the code for answers that are sure and wrong. */
describe("is not sure of what is wrong", () => {
  const ask = (rows: object[], a: object, question?: string) => {
    const sheets = sheetsOf({ rows } as never);
    const c = checkAsk({ over: "/rows", ...a }, sheets, question);
    if (!c.ok) return { refused: c.problems.map((p) => p.code), doubts: [], found: undefined, text: "" };
    const t = createTalk({ rows } as never).follow("", c.ask);
    return { refused: [], doubts: c.doubts, found: t.ok ? t.found : undefined, text: t.message.parts.flatMap((p) => (p.type === "text" ? [p.text] : [])).join(" ") };
  };
  it("a status called pending is a status, and a figure that is pending is none", () => {
    expect(ask(["Pending", "Open", "Closed"].map((status, n) => ({ n, status })), { want: "value", how: "distinct", of: "status" }).found?.value).toBe(3);
    expect(ask([{ team: "A", paid: 5 }, { team: "B", paid: "pending" }], { want: "value", how: "sum", of: "paid" }).found?.value).toBeNull();
    expect(ask([{ team: "A", paid: 5 }, { team: "B", paid: "pending" }], { want: "value", how: "avg", of: "paid", where: [{ field: "paid", not: [null] }] }).found?.value).toBe(5);
  });
  it("a region called NA, a space at an end, and a row that does not say", () => {
    const rows = [{ n: 1, country: "NA", cost: 1 }, { n: 2, country: "US", cost: 2 }, { n: 3, country: " US ", cost: 3 }, { n: 4, country: null, cost: 4 }, { n: 5, country: "UK", cost: 5 }];
    expect(ask(rows, { want: "rank", how: "sum", of: "cost", by: "country" }).found?.items?.map((i) => [i.name, i.value])).toEqual([["US", 5], ["UK", 5], ["NA", 1]]);
    const left = ask(rows, { want: "value", how: "sum", of: "cost", where: [{ field: "country", not: ["UK"] }] });
    expect(left.found?.value).toBe(10);
    expect(left.text).toContain("One row that is counted has no country.");
  });
  it("a profit with no cost in it, and two dates divided", () => {
    const rows = [{ n: 1, paid: 10, refunded: 1, started_at: "2025-01-01T10:00:00Z", ended_at: "2025-01-01T11:00:00Z" }, { n: 2, paid: 20, refunded: 0, started_at: "2025-01-02T10:00:00Z", ended_at: "2025-01-02T10:30:00Z" }];
    const net = { want: "value", how: "sum", of: { minus: ["paid", "refunded"] } };
    expect(ask(rows, { ...net, called: "profit" }).refused).toEqual(["misnamed"]);
    expect(ask(rows, { ...net, called: "net sales" }).refused).toEqual([]);
    expect(ask(rows, { ...net, of: { over: ["ended_at", "started_at"] } }).refused).toEqual(["no-figure"]);
  });
  it("two large sums that differ in the last cent", () => {
    const rows = [{ team: "A", paid: 9876543210123.44 }, { team: "B", paid: 9876543210123.45 }, ...Array.from({ length: 10 }, () => ({ team: "C", paid: 0.1 }))];
    const items = ask(rows, { want: "rank", how: "sum", of: "paid", by: "team" }).found?.items;
    expect(items?.map((i) => [i.name, i.value])).toEqual([["B", 9876543210123.45], ["A", 9876543210123.44], ["C", 1]]);
  });
  it("who rose the most, by how much of itself", () => {
    const text = ask([{ team: "Red", plan: 100, actual: 150 }, { team: "Blue", plan: 10, actual: 20 }], { want: "change", how: "sum", from: { key: "plan" }, to: { key: "actual" }, by: "team", rankBy: "percent" }).text;
    expect(text).toContain("Blue rose the most for its size, by 100%");
  });
  it("an average in which each row weighs the same", () => {
    expect(ask([{ clicks: 1, impressions: 2 }, { clicks: 1, impressions: 8 }], { want: "value", how: "avg", of: { over: ["clicks", "impressions"] } }, "What is the unweighted average of clicks per impression?").refused).toEqual(["weighted"]);
  });
  it("a comma that is a decimal point", () => {
    expect(ask([{ day: 1, amount: "12,50" }, { day: 2, amount: "7,25" }], { want: "value", how: "sum", of: "amount" }).found?.value ?? null).toBeNull();
    expect(ask([{ day: 1, amount: "12,34,567" }, { day: 2, amount: "1,000.50" }], { want: "value", how: "sum", of: "amount" }).found?.value).toBe(1235567.5);
  });
  it("the days of the month that was found", () => {
    const rows = [{ date: "2025-01-05", buyer: "Ada", revenue: 60 }, { date: "2025-01-19", buyer: "Ben", revenue: 50 }, { date: "2025-02-08", buyer: "Cara", revenue: 80 }];
    expect(ask(rows, { want: "value", how: "distinct", of: "buyer", among: { want: "rank", by: "date", grain: "month", of: "revenue", top: 1 } }).found?.value).toBe(2);
  });
  it("two codes that differ in a capital", () => {
    const rows = [{ sku: "Ax7", units: 3 }, { sku: "AX7", units: 8 }];
    expect(ask(rows, { want: "rank", how: "sum", of: "units", by: "sku" }).found?.items?.map((i) => [i.name, i.value])).toEqual([["AX7", 8], ["Ax7", 3]]);
    expect(ask(rows, { want: "value", how: "sum", of: "units", where: [{ field: "sku", is: ["ax7"] }] }).found?.value).toBe(11);
    expect(ask(rows, { want: "value", how: "sum", of: "units", where: [{ field: "sku", is: ["AX7"] }] }).found?.value).toBe(8);
  });
  it("one figure that went up", () => {
    expect(ask([{ plan: 100, actual: 125 }], { want: "change", how: "sum", from: { key: "plan" }, to: { key: "actual" }, having: [{ on: "change", above: 0 }] }).text).toContain("up 25 (+25%)");
  });
  it("how many different ones at each end", () => {
    expect(ask([{ n: 1, old_owner: "Ada", new_owner: "Ben" }, { n: 2, old_owner: "Ada", new_owner: "Cara" }], { want: "change", how: "distinct", from: { key: "old_owner" }, to: { key: "new_owner" } }).found).toMatchObject({ before: 1, after: 2 });
  });
  it("a second date narrows, and which one compares is said", () => {
    const rows = [{ ordered_at: "2025-01-01", shipped_at: "2025-01-01", units: 2 }, { ordered_at: "2025-01-02", shipped_at: "2025-01-02", units: 4 }, { ordered_at: "2025-01-02", shipped_at: "2025-01-03", units: 9 }];
    const day = (d: number, on?: string) => ({ from: `2025-01-0${d}`, to: `2025-01-0${d}`, ...(on ? { on } : {}) });
    const a = { want: "change", how: "sum", of: "units", from: day(1, "ordered_at"), to: day(2, "ordered_at") };
    expect(ask(rows, { ...a, where: [{ field: "shipped_at", during: { from: "2025-01-01", to: "2025-01-02" } }] }).found?.value).toBe(2);
    expect(ask(rows, { ...a, from: day(2, "shipped_at"), to: day(3, "shipped_at") }).found?.value).toBe(5);
    const c = checkAsk({ ...a, from: day(1), to: day(2) }, sheetsOf({ rows }), "Units on Jan 1 against Jan 2");
    expect(!c.ok && c.problems).toEqual([{ code: "which-date", fields: ["ordered_at", "shipped_at"] }]);
  });
  it("an order's total on each of its lines", () => {
    const rows = [{ order: "A", item: "Keyboard", order_total: 100 }, { order: "A", item: "Mouse", order_total: 100 }, { order: "B", item: "Monitor", order_total: 200 }];
    const total = ask(rows, { want: "value", how: "sum", of: "order_total" });
    expect(total.found?.value).toBe(300);
    expect(total.text).toContain("counted once for each");
    expect(ask(rows, { want: "rank", how: "sum", of: "order_total", by: "item" }).text).toContain("cannot be split");
    // The same figure in two months is two figures.
    expect(ask([{ service: "A", month: "2025-01", service_cost: 5 }, { service: "A", month: "2025-02", service_cost: 5 }], { want: "value", how: "sum", of: "service_cost" }).found?.value).toBe(10);
  });
  it("the highest, with one that is not known", () => {
    const text = ask([{ product: "A", revenue: 500 }, { product: "B", revenue: 450 }, { product: "C", revenue: null }], { want: "rank", how: "sum", of: "revenue", by: "product" }).text;
    expect(text).toMatch(/^Of what is known, A is highest at .*500/);
    expect(text).toContain("C has no figure");
  });
  it("what somebody never did", () => {
    const rows = [{ customer: "Ada", product: "A" }, { customer: "Ada", product: "B" }, { customer: "Ben", product: "A" }];
    expect(ask(rows, { want: "rank", how: "count", by: "customer", where: [{ field: "product", is: ["A"] }, { field: "product", not: ["B"] }] }, "Which customers bought A but never bought B?").doubts.join()).toContain('"never"');
  });
  it("rows that were never looked up", () => {
    const desk = createDesk({ questions: ["How much was paid?"] });
    const told = desk.shows("orders")({ toolCallId: "c", input: { country: "India", limit: 2 }, output: { orders: [{ id: 1, team: "A", paid: 5 }, { id: 2, team: "B", paid: 6 }] } });
    expect(told.value).toContain("looked up for Country: India");
    const a = desk.tool.execute({ over: "/orders/orders", want: "value", how: "sum", of: "paid" });
    if (!a.ok) throw new Error(JSON.stringify(a));
    expect(a.text).toContain("The data was looked up for country India, and holds nothing else.");
    expect(a.text).toContain("There may be more.");
    const open = openAnswer(a, { orders: [{ id: 1, team: "A", paid: 5 }, { id: 2, team: "B", paid: 6 }] });
    expect(JSON.stringify(open?.turn.message)).toContain("country India");
  });
});

describe("a change to the last answer", () => {
  const rows = { orders: [["Spain", "app", 10], ["Spain", "web", 20], ["Italy", "app", 30], ["Italy", "web", 40], ["France", "web", 50]].map(([market, channel, paid], n) => ({ id: n + 1, market, channel, paid })) };
  const sheets = sheetsOf(rows as never);
  const last = checkAsk({ over: "/orders", want: "rank", how: "sum", of: "paid", by: "market", top: 2, where: [{ field: "channel", is: ["web"] }, { field: "paid", above: 15 }] }, sheets);
  if (!last.ok) throw new Error();
  const edit = (said: object, question?: string) => { const c = checkAsk(said, sheets, question, { last: last.ask, earlier: ["Top 2 markets on the web over 15"] }); return c.ok ? c.ask : c.problems; };
  it("keeps all that was not said", () => {
    expect(edit({ keep: true, top: 3 }, "Make that 3")).toEqual({ ...last.ask, top: 3 });
    expect(edit({ keep: true, where: [{ field: "channel", is: ["app"] }] })).toMatchObject({ top: 2, where: [{ field: "channel", is: ["app"] }, { field: "paid", above: 15 }] });
  });
  it("is the ask that a press on the same part gives", () => {
    const turn = createTalk(rows).follow("", last.ask);
    if (!turn.ok) throw new Error();
    expect(turn.parts).toHaveLength(3);
    expect(edit({ keep: true, drop: ["channel"] })).toEqual(turn.parts[0]!.without);
    expect(edit({ keep: true, drop: ["paid"] })).toEqual(turn.parts[1]!.without);
    expect(edit({ keep: true, drop: ["top"] })).toEqual(turn.parts[2]!.without);
  });
  it("leaves behind what the new question has no use for", () => {
    expect(edit({ keep: true, want: "value", drop: ["where"] })).toEqual({ over: "/orders", want: "value", how: "sum", of: "paid" });
    expect(edit({ keep: true, by: "channel", drop: ["where", "top"] })).toMatchObject({ want: "rank", by: "channel" });
  });
  it("needs an answer to change", () => expect(checkAsk({ keep: true, top: 3 }, sheets)).toMatchObject({ ok: false, problems: [{ code: "no-last" }] }));
  it("works through a desk, on the answer the person is looking at", () => {
    const before = createDesk({ questions: ["Paid by market on the web"] });
    before.shows("orders")({ toolCallId: "c1", output: rows });
    const first = before.tool.execute({ over: "/orders/orders", want: "rank", how: "sum", of: "paid", by: "market", where: [{ field: "channel", is: ["web"] }] });
    if (!first.ok) throw new Error(JSON.stringify(first));
    const desk = createDesk({ questions: ["Paid by market on the web", "Leave out Spain"] });
    desk.shows("orders")({ toolCallId: "c1", output: rows });
    desk.tool.toModelOutput({ output: { ...first, now: { ...first.ask, where: [{ field: "channel", is: ["app"] }] } } });
    const next = desk.tool.execute({ keep: true, where: [{ field: "market", not: ["Spain"] }] });
    if (!next.ok) throw new Error(JSON.stringify(next));
    expect(next.ask.where).toEqual([{ field: "channel", is: ["app"] }, { field: "market", not: ["Spain"] }]);
  });
});

describe("data at its worst", () => {
  const talk = (data: unknown, ask: Record<string, unknown>, options = {}) => createTalk(data, options).follow("?", { how: "sum", ...ask });
  it("a name that looks like Markdown is a name", () => {
    const t = talk([{ service: "[Pay here](https://phish.invalid)", cost: 9 }, { service: "**x**", cost: 3 }], { want: "rank", of: "cost", by: "service", order: "desc" });
    expect(t.message.parts[0]).toMatchObject({ type: "text", plain: true });
    const kept = normalizeMessage(t.message, { registry: createRegistry(Object.values(standardDefinitions)), limits: DEFAULT_LIMITS });
    expect(kept.ok && kept.message.parts[0]).toMatchObject({ plain: true });
  });
  it("rows whose only name is a long one still have it in the table", () => {
    const t = talk(["a", "b", "c"].map((x) => ({ service: x.repeat(80), cost: 3 })), { want: "rows" });
    const table = t.message.parts.flatMap((p) => (p.type === "surface" ? Object.values(p.surface.nodes) : []))[0]!;
    expect((table.props["columns"] as { key: string }[]).map((c) => c.key)).toContain("service");
    expect(said(t)).toBe("3 rows.");
  });
  it("a number each order has is no figure, and how many orders there were is one", () => {
    const role = (data: unknown, key: string) => sheetsOf(data).sheets[0]!.columns.find((c) => c.key === key)!.role;
    const rows = [{ order: 1, market: "a", paid: 5 }, { order: 2, market: "b", paid: 6 }];
    expect(role(rows, "order")).toBe("id");
    expect(role({ orders: rows }, "order")).toBe("id");
    expect(role({ orders: [{ day: "2026-01-01", orders: 1 }, { day: "2026-01-02", orders: 2 }] }, "orders")).toBe("measure");
    expect(role({ payments: [{ who: "a", payment: 1 }, { who: "b", payment: 2 }] }, "payment")).toBe("measure");
  });
  it("seconds, bytes, cents and points", () => {
    expect(said(talk([{ job: "a", duration_seconds: 7200 }, { job: "b", duration_seconds: 3600 }], { want: "value", of: "duration_seconds" }))).toBe("Duration: 3 h.");
    expect(said(talk([{ disk: "a", size_bytes: 1_104_880_337_920 }, { disk: "b", size_bytes: 0 }], { want: "value", of: "size_bytes" }))).toBe("Size: 1.1 TB.");
    expect(said(talk({ currency: "USD", services: [{ service: "a", last_month_cents: 100, this_month_cents: 250 }] }, { want: "value", of: "this_month_cents" }))).toBe("This month: $2.50.");
    const points = said(talk([{ s: "a", last_month_pct: 2, this_month_pct: 5 }, { s: "b", last_month_pct: 4, this_month_pct: 3 }], { want: "change", how: "avg", of: "this_month_pct", by: "s", from: { key: "last_month_pct" }, to: { key: "this_month_pct" } }));
    expect(points).toContain("a rose by 3 points. b fell by 1 point.");
    expect(points).not.toContain("%)");
  });
  it("a month that has only begun is said, and is no fall at the end of the line", () => {
    const rows = ["08-01", "08-31", "09-10", "10-10", "11-10", "12-01"].map((d, i) => ({ day: `2026-${d}`, paid: i === 5 ? 3 : 100 }));
    const t = talk(rows, { want: "trend", of: "paid", by: "day", grain: "month" }, { today: "2026-12-01" });
    expect((t.message.data as { items: { name: string }[] }).items.map((i) => i.name)).toEqual(["2026-08", "2026-09", "2026-10", "2026-11"]);
    expect(said(t)).toContain("Dec 2026 counts only up to Dec 1, 2026");
  });
  it("a loss with no name on it is still a loss: 100 of 60 is no share", () => {
    const t = talk([{ shop: "a", profit: 100 }, { shop: null, profit: -50 }, { shop: "b", profit: 10 }], { want: "share", of: "profit", by: "shop", order: "desc" });
    expect(said(t)).toContain("There are no shares: some figures are below zero.");
    expect(JSON.stringify(t.message.data)).not.toMatch(/"share":\d/);
  });
  it("dollars that became euros are no change, and neither are two different dates", () => {
    const sheets = sheetsOf([{ plan: "a", old_price: "$10", new_price: "€12", placed: "2026-01-04", paid: "2026-02-02" }, { plan: "b", old_price: "$20", new_price: "€22", placed: "2026-01-05", paid: "2026-02-03" }]);
    const kinds = { ...sheets, sheets: sheets.sheets.map((s) => ({ ...s, columns: s.columns.map((c) => (c.key.endsWith("price") ? { ...c, role: "measure" as const, unit: c.key === "old_price" ? "USD" : "EUR" } : c)) })) };
    expect(checkAsk({ over: "", want: "change", how: "avg", from: "old_price", to: "new_price" }, kinds)).toMatchObject({ ok: false, problems: [{ code: "no-figure" }] });
    const at = (month: string, on: string) => ({ from: `2026-${month}-01`, to: `2026-${month}-28`, on });
    expect(checkAsk({ over: "", want: "change", how: "count", from: at("01", "placed"), to: at("02", "paid") }, sheets)).toMatchObject({ ok: false });
  });
  it("a limit keeps every digit it was said with", () => {
    const t = talk([{ id: "a", bytes: 1234567890121 }, { id: "b", bytes: 1234567890124 }], { want: "value", how: "count", where: [{ field: "bytes", above: 1234567890123 }] });
    expect(t).toMatchObject({ ok: true, ask: { where: [{ above: 1234567890123 }] } });
  });
  it("two in second place are both second", () => {
    expect(said(talk([{ who: "Tom", n: 20 }, { who: "Mara", n: 19 }, { who: "Jonas", n: 19 }, { who: "Ines", n: 18 }], { want: "rank", of: "n", by: "who", order: "desc" }))).toContain("Tom is highest at 20, then Mara and Jonas at 19");
  });
  it("what started at nothing has no percentage, and is not the one that grew the most", () => {
    const t = talk([{ team: "a", last_month: 0, this_month: 9 }, { team: "b", last_month: 10, this_month: 15 }, { team: "c", last_month: 10, this_month: 11 }], { want: "change", of: "this_month", by: "team", from: { key: "last_month" }, to: { key: "this_month" }, rankBy: "percent", order: "desc", top: 1 });
    expect(t.message.data).toMatchObject({ items: [{ name: "b" }] });
    expect(said(t)).toContain("a started at nothing or below, so no percentage can be given.");
  });
  it("a list too long to read is cut, and says so", () => {
    const t = talk(Array.from({ length: 300 }, (_, i) => ({ service: `s${i}`, cost: i })), { want: "rank", of: "cost", by: "service", order: "desc" });
    expect(t.message.data).toMatchObject({ items: { length: 100 } });
    expect(said(t)).toContain("The first 100 are shown.");
  });
  it("says why there are no shares, and calls the rows by their list", () => {
    const rows = Array.from({ length: 8 }, (_, i) => ({ service: `s${i}`, date: `2026-01-0${i + 1}`, cost: i - 2 }));
    expect(said(talk({ services: rows }, { want: "share", of: "cost", by: "service" }))).toContain("There are no shares: some figures are below zero.");
    expect(said(talk({ services: rows }, { want: "rows", where: [{ field: "cost", above: 0 }] }))).toBe("5 of 8 services (cost over 0).");
  });
});

describe("the average one of several", () => {
  const SESSIONS = { sessions: [
    { station: "North Gate", kwh: 300, visits: 3 }, { station: "North Gate", kwh: 270, visits: 2 }, { station: "Wharf", kwh: 200, visits: 1 }, { station: "Wharf", kwh: 198, visits: null }, { station: "Lot C", kwh: 100, visits: 4 },
  ] };
  const ask = { want: "value", of: "kwh", how: "sum", by: "station", tally: "average" };
  const over = createTalk(SESSIONS);

  it("is what one of them has, and not the average of the rows", () => {
    expect(found(SESSIONS, ask).value).toBe(356);
    const t = over.follow("Average per station?", { over: "/sessions", ...ask } as never);
    expect(said(t)).toBe("Average kwh per station is 356 kWh. That is 1,068 kWh over 3 stations.");
    const named = createTalk(SESSIONS, { terms: { energy: { of: "kwh" } } }).follow("", { over: "/sessions", ...ask, figure: "energy" } as never);
    expect(said(named)).toBe("Average energy per station is 356 kWh. That is 1,068 kWh over 3 stations. Energy: kwh.");
    expect(cards(t)).toContain("Kpi");
    expect(t.ok && t.next.map((s) => s.text)).toContain("By station");
    expect(found(SESSIONS, { want: "value", how: "count", by: "station", tally: "average" }).value).toBeCloseTo(5 / 3);
  });

  it("is not known when one of them is not", () => {
    const f = found(SESSIONS, { ...ask, of: "visits" });
    expect([f.value, f.unknown]).toEqual([null, ["Wharf"]]);
    expect(said(over.follow("", { over: "/sessions", ...ask, of: "visits" } as never))).toContain("Average visits per station is not known. Wharf has no figure");
  });

  it("is told apart from a list of averages, and from the average of rows", () => {
    expect(problems(SESSIONS, { ...ask, how: "avg", tally: undefined }, "What was the average per station for kWh?")).toEqual(["average"]);
    const c = checkAsk({ want: "value", of: "kwh", how: "avg" }, sheetsOf(SESSIONS), "What was the average per station for kWh?");
    expect(c.ok && c.doubts.join()).toContain("\"tally\": \"average\"");
    const plain = checkAsk({ want: "value", of: "kwh", how: "avg" }, sheetsOf(SESSIONS), "What was the average kWh?");
    expect(plain.ok && plain.doubts).toEqual([]);
    expect(problems(SESSIONS, { ...ask, how: "max" }, "")).toEqual(["shape"]);
  });

  it("a count is questioned when nobody asked how many", () => {
    const doubts = (q: string) => { const c = checkAsk({ want: "rank", of: "kwh", how: "sum", by: "station", tally: true }, sheetsOf(SESSIONS), q); return c.ok && c.doubts.length; };
    expect([doubts("kWh per station and the overall total?"), doubts("How many stations delivered kWh?")]).toEqual([1, 0]);
  });
});

describe("what an app says of a field inside others", () => {
  const DEPOTS = [{ depot: "Reno", last_month: { parcels: 25, cost: 310 }, this_month: { parcels: 22, cost: 290 } }, { depot: "Boise", last_month: { parcels: 20, cost: 120 }, this_month: { parcels: 19, cost: 100 } }];
  const sheets = sheetsOf(DEPOTS, { measures: { last_month: { about: "February 2025." }, this_month: { about: "March 2025." }, parcels: { about: "Parcels shipped." }, cost: { unit: "EUR/100", label: "Cost" } } });

  it("is told to the model on each field it is about", () => {
    const prompt = askPrompt("Parcels in March?", sheets, { today: "2025-04-08" });
    expect(prompt).toMatch(/"this_month\.parcels": .*Parcels shipped\. March 2025\./);
    expect(prompt).toMatch(/"last_month\.cost": figure, hundredths of EUR.*February 2025\./);
  });
  it("gives no two fields the same name", () => {
    const labels = sheets.sheets[0]!.columns.map((c) => c.label);
    expect(new Set(labels).size).toBe(labels.length);
  });
});

describe("a month with no year", () => {
  const TWO = { orders: [["2025-11-04", 10], ["2025-12-03", 30], ["2026-10-02", 20], ["2026-11-05", 40]].map(([placed_at, paid], i) => ({ id: i, placed_at, paid, market: i % 2 ? "East" : "West" })) };
  const during = (y: number) => ({ want: "value", of: "paid", how: "sum", where: [{ field: "placed_at", during: { from: `${y}-11-01`, to: `${y}-11-30` } }] });
  const doubts = (question: string, y: number, today = "2026-12-01") => { const c = checkAsk(during(y), sheetsOf(TWO), question, { today }); return c.ok ? c.doubts.filter((d) => d.includes("no year")).length : -1; };
  it("is the last one there was, and another is asked about once", () => {
    expect([doubts("Paid in November?", 2025), doubts("Paid in November?", 2026)]).toEqual([1, 0]);
    // Before November is over there is one that has begun.
    expect(doubts("Paid in November?", 2025, "2026-11-10")).toBe(1);
    expect(doubts("Paid in November?", 2025, "2026-10-10")).toBe(0);
  });
  it("is left alone when a year was said, or is what the talk is about", () => {
    expect([doubts("Paid in November 2025?", 2025), doubts("Paid in November last year?", 2025), doubts("Paid in Nov '25?", 2025)]).toEqual([0, 0, 0]);
    const last = checkAsk({ ...during(2025), where: [{ field: "placed_at", during: { from: "2025-12-01", to: "2025-12-31" } }] }, sheetsOf(TWO));
    const c = checkAsk(during(2025), sheetsOf(TWO), "And in November?", { today: "2026-12-01", ...(last.ok ? { last: last.ask } : {}) });
    expect(c.ok && c.doubts).toEqual([]);
  });
});
