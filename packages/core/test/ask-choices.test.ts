/** The sentence above an answer: changed by a press, and the same answer as when it is typed. */
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { checkAsk, createTalk, sheetsOf, type Ask, type Terms, type Turn } from "../src/ask/index.js";
import { openTable } from "../src/ask/sql.js";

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
