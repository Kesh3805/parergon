/** The sentence above an answer: changed by a press, and the same answer as when it is typed. */
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { checkAsk, createTalk, sheetsOf, type Ask, type Terms, type Turn } from "../src/ask/index.js";
import { openTable } from "../src/ask/sql.js";
import { editAsk } from "../src/ask/edit.js";

const MARKETS = ["Poland", "Spain", "Italy"], CHANNELS = ["Web", "App"], KINDS = ["Shoes", "Coats"];
const orders = Array.from({ length: 180 }, (_, i) => ({
  order: `A-${i}`, market: MARKETS[(i * 7) % 3]!, channel: CHANNELS[(i >> 1) % 2]!, category: KINDS[(i >> 2) % 2]!,
  placed_on: `2026-0${Math.floor(i / 60) + 1}-${String((i % 27) + 1).padStart(2, "0")}`, paid: 20 + ((i * 13) % 80) + (i % 3 === 1 ? 25 : 0), refund: i % 4 ? 0 : 15 + (i % 11),
}));
const terms: Terms = { "net sales": { of: { minus: ["paid", "refund"] } }, "gross sales": { of: "paid" }, sales: { readings: ["net sales", "gross sales"] } };
const start = { over: "/orders", want: "rank", figure: "net sales", by: "market", order: "desc", where: [{ field: "channel", not: ["App"] }, { field: "placed_on", during: { from: "2026-03-01", to: "2026-03-31" } }] };
type Ok = Turn & { ok: true };
const text = (t: Turn) => t.message.parts.map((p) => (p.type === "text" ? p.text : "")).join("");
const now = (t: Ok) => Object.fromEntries(t.choices.map((c) => [c.part, c.options[c.now]!.text]));
const pick = (t: Ok, part: string, to: string): Ask => { const o = t.choices.find((c) => c.part === part)?.options.find((x) => x.text === to); if (!o) throw new Error(`${part}: ${to} is not among ${JSON.stringify(t.choices)}`); return o.ask; };
/** Worked out with nothing of the engine. */
const by = (key: "market" | "category", month: string, app: boolean, of: (o: (typeof orders)[number]) => number) => {
  const out = new Map<string, number>();
  for (const o of orders) if (o.placed_on.startsWith(month) && (app || o.channel !== "App")) out.set(o[key], (out.get(o[key]) ?? 0) + of(o));
  return Object.fromEntries(out);
};
const got = (t: Turn) => (t.ok ? Object.fromEntries((t.found.items ?? []).map((i) => [i.name, i.value])) : t.stop);
const paid = (o: (typeof orders)[number]) => o.paid, net = (o: (typeof orders)[number]) => o.paid - o.refund;

describe("the March report, changed by pressing", () => {
  const talk = createTalk({ orders }, { terms });
  const go = (ask: unknown) => { const t = talk.follow("", ask); if (!t.ok) throw new Error(JSON.stringify(t.stop)); return t; };
  it("gets every figure on the way right", () => {
    let t = go(start);
    expect(now(t)).toEqual({ figure: "Net sales", by: "by market", when: "Mar 2026" });
    expect(t.parts.map((p) => p.text)).toEqual(["without App"]);
    t = go(t.parts[0]!.without);
    expect(got(t)).toEqual(by("market", "2026-03", true, net));
    const gross = go(pick(t, "figure", "Gross sales"));
    expect(got(gross)).toEqual(by("market", "2026-03", true, paid));
    expect(now(gross)).toEqual({ figure: "Gross sales", by: "by market", when: "Mar 2026" });
    t = go(pick(gross, "by", "by category"));
    expect(got(t)).toEqual(by("category", "2026-03", true, paid));
    const feb = go(pick(t, "when", "Feb 2026"));
    expect(got(feb)).toEqual(by("category", "2026-02", true, paid));
    // "And February?", typed instead.
    const read = checkAsk({ keep: true, where: [{ field: "placed_on", during: { from: "2026-02-01", to: "2026-02-28" } }] }, sheetsOf({ orders }, { terms }), "And February?", { last: t.ask });
    if (!read.ok) throw new Error(JSON.stringify(read.problems));
    expect(read.doubts).toEqual([]);
    const typed = go(read.ask);
    expect(typed.ask).toEqual(feb.ask);
    expect(text(typed)).toBe(text(feb));
  });
  it("offers nothing that has no answer, and each is what it says", () => {
    for (const ask of [start, { over: "/orders", want: "value", how: "count" }, { over: "/orders", want: "trend", how: "sum", of: "paid", by: "placed_on", grain: "month" }, { ...start, top: 1, beside: "gross sales" }, { over: "/orders", want: "share", how: "sum", of: "paid", by: "channel" }]) {
      const t = go(ask);
      expect(t.choices.length).toBeGreaterThan(1);
      for (const c of t.choices) for (const o of c.options) expect([c.part, now(go(o.ask))[c.part]]).toEqual([c.part, o.text]);
    }
  });
  it("leaves alone what one press cannot change", () => {
    expect(go({ over: "/orders", want: "rows", top: 5 }).choices).toEqual([]);
    expect(go({ ...start, having: [{ on: "value", above: 1 }] }).choices.map((c) => c.part)).toEqual(["by", "when"]);
    // Ten days are no month, and stay as a part to take away.
    const ten = go({ ...start, where: [{ field: "placed_on", during: { from: "2026-03-01", to: "2026-03-10" } }] });
    expect([ten.choices.map((c) => c.part), ten.parts.length]).toEqual([["figure", "by"], 1]);
    // March over time goes by days or weeks, whatever is asked for.
    const march = go({ over: "/orders", want: "trend", how: "sum", of: "paid", by: "placed_on", grain: "day", where: [start.where[1]] });
    expect(march.choices.find((c) => c.part === "by")!.options.map((o) => o.text)).not.toContain("by year");
  });
});

it("goes the same way over a database", async () => {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE orders (id TEXT, market TEXT, channel TEXT, category TEXT, placed_on TEXT, paid REAL, refund REAL)");
  const put = db.prepare("INSERT INTO orders VALUES (?,?,?,?,?,?,?)");
  for (const o of orders) put.run(o.order, o.market, o.channel, o.category, o.placed_on, o.paid, o.refund);
  const source = await openTable({ table: { name: "orders", terms, columns: { market: { is: "name" }, channel: { is: "name" }, category: { is: "name" }, placed_on: { is: "date" }, paid: { is: "figure" }, refund: { is: "figure" } } }, dialect: "sqlite", only: "all", query: (sql, params) => db.prepare(sql).all(...params) as Record<string, unknown>[] });
  const talk = createTalk({ orders }, { terms });
  const a = await source.answer("", start as never);
  if (!a.ok) throw new Error(JSON.stringify(a));
  const kept = (a as unknown as { kept: Pick<Ok, "choices"> }).kept.choices;
  expect(kept.map((c) => [c.part, c.options[c.now]!.text])).toEqual([["figure", "Net sales"], ["by", "by market"], ["when", "Mar 2026"]]);
  for (const c of kept) for (const o of c.options) {
    const [there, here] = [await source.answer("", o.ask), talk.follow("", o.ask)];
    expect([o.text, "text" in there && there.text]).toEqual([o.text, text(here)]);
  }
});

it("a balance is of one day, and is not offered for any time", () => {
  const rows = [{ account: "a", date: "2026-10-31", balance: 5 }, { account: "b", date: "2026-10-31", balance: 6 }, { account: "a", date: "2026-11-30", balance: 7 }, { account: "b", date: "2026-11-30", balance: 8 }];
  const t = createTalk({ bank: rows }).follow("", { over: "/bank", want: "value", how: "sum", of: "balance", where: [{ field: "date", during: { from: "2026-11-30", to: "2026-11-30" } }] });
  expect(t.ok && t.choices.find((c) => c.part === "when")!.options.map((o) => o.text)).toEqual(["Nov 30, 2026", "Oct 31, 2026"]);
});

describe("what a press may not lose or mistake, traced by Astra", () => {
  const open = (rows: object[], ask: object, options: object = {}) => { const talk = createTalk({ rows }, options); const go = (a: object): Ok => { const t = talk.follow("", { over: "/rows", ...a }); if (!t.ok) throw new Error(JSON.stringify(t.stop)); return t; }; return [go(ask), go] as const; };
  const texts = (t: Ok, part: string) => t.choices.find((c) => c.part === part)?.options.map((o) => o.text) ?? [];
  const total = { want: "value", how: "sum", of: "paid" };
  it("says which of two dates it goes by, whatever comes first in a row", () => {
    const rows = [["2026-02-01", "2026-03-02", 900], ["2026-03-15", "2026-04-15", 100], ["2026-03-05", "2026-03-06", 50]].map(([placed_on, paid_on, paid]) => ({ placed_on, paid_on, paid }));
    const [t] = open(rows, total);
    const [u] = open(rows.map(({ paid, paid_on, placed_on }) => ({ paid_on, placed_on, paid })), total);
    for (const x of [t, u]) {
      expect(texts(x, "when").sort()).toEqual(["at any time", "paid Apr 2026", "paid Mar 2026", "placed Feb 2026", "placed Mar 2026"].sort());
      const go = createTalk({ rows });
      expect(text(go.follow("", pick(x, "when", "placed Mar 2026")))).toContain("Paid (placed Mar 2026): 150.");
      expect(text(go.follow("", pick(x, "when", "paid Mar 2026")))).toContain("Paid (paid Mar 2026): 950.");
    }
  });
  it("has no two controls with the same words, whatever the fields are called", () => {
    const base = [["2026-02-01", "2026-03-05", 900], ["2026-03-05", "2026-04-15", 100], ["2026-03-10", "2026-03-10", 50]];
    const [alike] = open(base.map(([paid_at, paid_on, paid]) => ({ paid_at, paid_on, paid })), total);
    expect(texts(alike, "when")).toEqual(expect.arrayContaining(["paid at Mar 2026", "paid on Mar 2026"]));
    const rows = base.map(([placed_on, paid_on, paid]) => ({ placed_on, paid_on, paid }));
    expect(createTalk({ rows }).openings.map((s) => s.text)).toEqual(expect.arrayContaining(["Paid over time (placed)", "Paid over time (paid)"]));
    const [t] = open(rows, { ...total, where: [{ field: "placed_on", not: ["2026-03-05"] }, { field: "paid_on", not: ["2026-03-05"] }] });
    expect(t.parts.map((p) => p.text)).toEqual(["without placed Mar 5, 2026", "without paid Mar 5, 2026"]);
    const [u] = open([{ sent_to: "UK", billed_to: "US", paid: 5 }, { sent_to: "US", billed_to: "UK", paid: 7 }, { sent_to: "FR", billed_to: "UK", paid: 9 }], { ...total, where: [{ field: "billed_to", is: ["UK"] }, { field: "sent_to", not: ["US"] }] });
    expect(u.parts.map((p) => p.text)).toEqual(["billed to UK only", "without sent to US"]);
    expect(text(u)).toContain("Paid (billed to UK only, without sent to US): 9.");
  });
  it("means the same by the same words in any order of the fields", () => {
    const base = Array.from({ length: 90 }, (_, i) => ({ id: `r${i}`, team: "ABC"[i % 3]!, placed_on: `2026-0${1 + (i % 4)}-${10 + (i % 17)}`, order_date: `2025-1${i % 3}-${10 + (i % 11)}`, paid_at: i % 9 ? `2026-0${2 + (i % 5)}-${10 + (i % 13)}` : null, paid: 5 + ((i * 7) % 60), units: 1 + (i % 5) }));
    const seen = new Map<string, string>();
    let twice = 0;
    for (const order of [["id", "team", "placed_on", "order_date", "paid_at", "paid", "units"], ["units", "paid_at", "paid", "order_date", "placed_on", "team", "id"], ["order_date", "id", "paid", "paid_at", "units", "team", "placed_on"]]) {
      const talk = createTalk({ rows: base.map((r) => Object.fromEntries(order.map((k) => [k, r[k as keyof typeof r]]))) });
      const look = (path: string, ask: object, depth: number) => {
        const t = talk.follow("", ask);
        const is = t.ok ? `${text(t)} ${JSON.stringify([...(t.found.items ?? [])].sort((a, b) => String(a.name).localeCompare(String(b.name))))}` : JSON.stringify(t.stop);
        if (seen.has(path)) { twice++; expect(is, path).toBe(seen.get(path)); }
        seen.set(path, is);
        if (!t.ok || !depth) return;
        for (const s of [...t.choices.flatMap((c) => c.options), ...t.next]) look(`${path} > ${s.text}`, s.ask, depth - 1);
      };
      for (const s of talk.openings) look(s.text, s.ask, 1);
      look("total", { over: "/rows", ...total }, 2);
    }
    expect(twice).toBeGreaterThan(300);
  }, 60_000);
  it("months are not put in weeks, pressed or typed", () => {
    const [t, go] = open([{ month: "2026-01", paid: 100 }, { month: "2026-02", paid: 200 }, { month: "2026-04", paid: 50 }], total);
    expect(texts(t, "by")).toEqual(["in total", "by month", "by quarter"]);
    expect(go({ want: "trend", how: "sum", of: "paid", by: "month", grain: "week" }).ask.grain).toBe("month");
  });
  it("a name is there once, and is the defined one", () => {
    const [t, go] = open([{ id: "a", sales: 100, refund: 12 }, { id: "b", sales: 80, refund: 8 }], { want: "value", how: "count" }, { terms: { sales: { of: { minus: ["sales", "refund"] } } } });
    expect(texts(t, "figure").filter((x) => x === "Sales")).toHaveLength(1);
    expect(go(pick(t, "figure", "Sales")).found.value).toBe(160);
  });
  it("another month leaves out the same day", () => {
    const [t, go] = open([{ date: "2026-01-02", paid: 10 }, { date: "2026-03-01", paid: 20 }, { date: "2026-03-02", paid: 30 }], { ...total, where: [{ field: "date", outside: { from: "2026-03-01", to: "2026-03-01" } }] });
    const march = go(pick(t, "when", "Mar 2026"));
    expect(march.found.value).toBe(30);
    expect(go(pick(march, "when", "at any time")).found.value).toBe(40);
  });
  it("a quarter that is picked by its name is the time there is", () => {
    const [t, go] = open([{ quarter: "2025-Q1", paid: 10 }, { quarter: "2025-Q2", paid: 20 }], { ...total, where: [{ field: "quarter", is: ["2025-Q2"] }] });
    const when = t.choices.find((c) => c.part === "when")!;
    expect([when.options[when.now]!.text, t.found.value]).toEqual(["Q2 2025", 20]);
    expect(go(pick(t, "when", "Q1 2025")).found.value).toBe(10);
  });
  it("a day that is left out by its value stays out, and a month that was left out can be asked for", () => {
    const rows = [{ date: "2026-01-02", paid: 10 }, { date: "2026-03-01", paid: 20 }, { date: "2026-03-02", paid: 30 }];
    const march = { from: "2026-03-01", to: "2026-03-31" };
    const [t, go] = open(rows, { ...total, where: [{ field: "date", not: ["2026-03-01"] }] });
    expect(go(editAsk(t.ask, { keep: true, where: [{ field: "date", during: march }] }) as object).found.value).toBe(30);
    const [n, on] = open(rows, { ...total, where: [{ field: "date", outside: march }] });
    expect([n.found.value, on(editAsk(n.ask, { keep: true, where: [{ field: "date", during: march }] }) as object).found.value]).toEqual([10, 50]);
  });
  it("a field does not open by the name of another figure", () => {
    const talk = createTalk({ rows: [{ id: "a", sales: 100, refund: 12 }, { id: "b", sales: 80, refund: 8 }] }, { terms: { sales: { of: { minus: ["sales", "refund"] } } } });
    for (const s of talk.openings) { const t = talk.follow(s.text, s.ask); expect(t.ok && s.text === "Sales" ? t.found.value : 160).toBe(160); }
    const raw = talk.follow("", { over: "/rows", want: "value", how: "sum", of: "sales" });
    expect(raw.ok && raw.choices.some((c) => c.part === "figure")).toBe(false);
  });
  it("a limit is not lost with the grouping", () => {
    const rows = [{ date: "2026-01-03", market: "UK", shop: "x", paid: 20 }, { date: "2026-02-03", market: "US", shop: "y", paid: 40 }, { date: "2026-03-03", market: "UK", shop: "x", paid: 140 }];
    const [t] = open(rows, { want: "rank", how: "sum", of: "paid", by: "market", order: "desc", having: [{ on: "value", above: 30 }] });
    expect(texts(t, "by")).toEqual(["by market", "by shop"]);
  });
  it("two dates that are held to a time stay parts, each to take away", () => {
    const span = (from: string, to: string) => ({ during: { from, to } });
    const [t, go] = open([{ placed: "2026-01-01", paid_on: "2026-03-01", paid: 1 }, { placed: "2026-02-01", paid_on: "2026-03-02", paid: 20 }, { placed: "2026-02-01", paid_on: "2026-04-01", paid: 30 }], { ...total, where: [{ field: "placed", ...span("2026-01-01", "2026-01-31") }, { field: "paid_on", ...span("2026-03-01", "2026-03-31") }] });
    expect([texts(t, "when"), t.parts.length]).toEqual([[], 2]);
    expect(go(t.parts[0]!.without).found.value).toBe(21);
  });
});
