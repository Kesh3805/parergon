/** What a table in a database may be asked, by whom, and what is said when it may not. */
import { DatabaseSync } from "node:sqlite";
import { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";
import { createDesk, openAnswer, type DeskAnswer } from "../src/ask/index.js";
import { compile, openTable, type SourceOptions, type Table } from "../src/ask/sql.js";

const TABLE: Table = { name: "orders", columns: {
  id: { is: "id" }, placed_on: { is: "date" }, market: { is: "name" }, customer: { is: "name" }, paid_cents: { is: "figure", unit: "EUR/100", label: "Paid" }, refund_cents: { is: "figure", unit: "EUR/100", label: "Refund" },
} };
const ROWS = [
  [1, 42, "2026-10-03", "Germany", "Ada", 7599, 0], [2, 42, "2026-10-19", "Spain", "Bo", 12400, 2400], [3, 42, "2026-11-02", "Spain", "Ada", 5000, 5000], [4, 42, "2026-11-21", "Germany", "Cy", 20100, 100],
  [5, 7, "2026-11-21", "Secretland", "Mallory", 99999999, 0], [6, 7, "2020-01-01", "Germany", "Mallory", 1, 0],
];
const setup = (rows: readonly (readonly (string | number | null)[])[] = ROWS) => {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE orders (id INTEGER, tenant_id INTEGER, placed_on TEXT, market TEXT, customer TEXT, paid_cents INTEGER, refund_cents INTEGER)");
  const put = db.prepare("INSERT INTO orders VALUES (?,?,?,?,?,?,?)");
  db.exec("BEGIN"); for (const r of rows) put.run(...r); db.exec("COMMIT");
  const seen: { sql: string; params: readonly unknown[] }[] = [];
  const open = (more: Partial<SourceOptions> = {}) => openTable({ table: TABLE, dialect: "sqlite", only: { tenant_id: 42 }, today: "2026-12-01", query: (sql, params) => { seen.push({ sql, params }); return db.prepare(sql).all(...params) as Record<string, unknown>[]; }, ...more });
  return { db, seen, open };
};
const nodes = (a: DeskAnswer) => ("message" in a ? a.message.parts.flatMap((p) => (p.type === "surface" ? Object.values(p.surface.nodes) : [])) : []);
const text = (a: DeskAnswer) => ("text" in a ? a.text : a.problems.join(" "));

describe("a table in a database", () => {
  it("answers in the words and the interface that rows get", async () => {
    const source = await setup().open();
    const a = await source.answer("Net sales by market?", { over: "/orders", want: "rank", how: "sum", of: { minus: ["paid_cents", "refund_cents"] }, called: "net sales", by: "market", order: "desc" });
    expect(text(a)).toBe("Germany is highest at €275.99, then Spain at €100. All together: €375.99. Net sales: paid less refund.");
    expect(nodes(a).map((n) => n.type)).toEqual(["Ranking"]);
    const change = await source.answer("October to November?", { over: "/orders", want: "change", how: "sum", of: "paid_cents", by: "market", from: { from: "2026-10-01", to: "2026-10-31" }, to: { from: "2026-11-01", to: "2026-11-30" } });
    expect(text(change)).toContain("Paid is up €51.01 (+25.5%), from €199.99 to €251.");
  });

  it("the first of a ranking stands among the rest", async () => {
    const a = await (await setup().open()).answer("Best market?", { over: "/orders", want: "rank", how: "sum", of: "paid_cents", by: "market", order: "desc", top: 1 });
    expect(text(a)).toContain("Germany is highest");
    expect("message" in a && (a.message.data as { items: unknown[] }).items).toHaveLength(2);
  });

  it("shows nothing of rows that are not this person's, not even that they are there", async () => {
    const { open, seen } = setup();
    const source = await open();
    const desk = createDesk({ questions: ["Paid by market?"], tables: [source], today: "2026-12-01" });
    const a = await desk.tool.execute({ over: "/orders", want: "rank", how: "sum", of: "paid_cents", by: "market" });
    const all = JSON.stringify([source.sheets, desk.about, a]);
    expect(all).not.toMatch(/Secretland|Mallory|999999|2020/);
    expect(desk.about).toContain("4 rows");
    expect(seen.every((s) => s.sql.includes("`tenant_id` IN (CAST(? AS INTEGER))") && s.params.includes(42))).toBe(true);
    // An ask names no column that was not declared, the one it is kept to least of all.
    for (const where of [[{ field: "tenant_id", is: [7] }], [{ field: "market", is: ["Secretland"] }]]) expect(await source.answer("?", { over: "/orders", want: "value", how: "count", where })).toMatchObject({ ok: false });
  });

  it("never opens without saying whose rows, or with nobody", async () => {
    const { open } = setup();
    await expect(open({ only: undefined as never })).rejects.toThrow('"all"');
    await expect(open({ only: { tenant_id: undefined as never } })).rejects.toThrow("no value");
    expect((await open({ only: { tenant_id: [] } })).sheets.sheets[0]!.held).toBe(0);
    expect((await open({ only: "all" })).sheets.sheets[0]!.held).toBe(6);
  });

  it("puts what was said into parameters, and nowhere else", async () => {
    const evil = "x'); DROP TABLE orders; --";
    const { open, seen, db } = setup([...ROWS, [8, 42, "2026-11-22", evil, "\" OR 1=1", 100, 0]]);
    const a = await (await open()).answer("?", { over: "/orders", want: "value", how: "sum", of: "paid_cents", where: [{ field: "market", is: [evil] }, { field: "paid_cents", above: 1.5 }] });
    expect(text(a)).toContain("€1");
    expect(seen.map((s) => s.sql).join("\n")).not.toMatch(/DROP|1\.5/);
    expect(db.prepare("SELECT COUNT(*) n FROM orders").get()).toEqual({ n: 7 });
  });

  it("says there is no such column, where SQLite would take its name for text", async () => {
    await expect(setup().open({ table: { name: "orders", columns: { markt: { is: "name" } } } })).rejects.toThrow(/markt/);
  });

  it("refuses what it cannot add up where the data is", async () => {
    const source = await setup().open();
    for (const [ask, why] of [[{ want: "rows" }, "single rows"], [{ want: "value", how: "median", of: "paid_cents" }, "a median"], [{ want: "trend", how: "distinct", of: "customer", by: "placed_on", grain: "week" }, "in a week"]] as const) expect(text(await source.answer("?", { over: "/orders", ...ask }))).toContain(why);
  });

  it("finds the highest among more groups than it brings back, and compares no more than that", async () => {
    const rows = Array.from({ length: 6000 }, (_, i) => [i, 42, "2026-11-01", "Spain", `c${i}`, i, 0]);
    const source = await setup(rows).open();
    const best = await source.answer("?", { over: "/orders", want: "rank", how: "sum", of: "paid_cents", by: "customer", order: "desc", top: 2 });
    expect(best).toMatchObject({ ok: true, message: { data: { items: [{ name: "c5999" }, { name: "c5998" }] } } });
    const share = await source.answer("?", { over: "/orders", want: "share", how: "sum", of: "paid_cents", by: "customer", order: "desc" });
    expect(text(share)).toContain("The first 100 are shown.");
    expect(text(await source.answer("?", { over: "/orders", want: "rank", how: "sum", of: "paid_cents", by: "customer", having: [{ on: "value", above: 5 }] }))).toContain("more than 5,000");
  });

  it("asks which day a moment is, and takes the one it is told", async () => {
    const pg = await PGlite.create();
    await pg.exec("CREATE TABLE orders (placed_at TIMESTAMPTZ, paid INT); INSERT INTO orders VALUES ('2026-10-31T23:30:00Z', 5), ('2026-11-15T12:00:00Z', 7)");
    const open = (sql: string) => openTable({ table: { name: "orders", columns: { placed: { is: "date", sql }, paid: { is: "figure" } } }, dialect: "postgres", only: "all", query: async (q, params) => (await pg.query(q, [...params])).rows as Record<string, unknown>[] });
    await expect(open("placed_at")).rejects.toThrow("at time zone");
    const by = async (zone: string) => text(await (await open(`(placed_at at time zone '${zone}')::date`)).answer("?", { over: "/orders", want: "rank", how: "sum", of: "paid", by: "placed", grain: "month", order: "desc" }));
    expect(await by("UTC")).toContain("Nov 2026 is highest at 7, then Oct 2026 at 5");
    expect(await by("Europe/Berlin")).toContain("12");
    await pg.close();
  }, 60_000);

  it("is changed by a press that goes back to the server", async () => {
    const source = await setup().open();
    const a = await source.answer("Paid by market in Spain?", { over: "/orders", want: "value", how: "sum", of: "paid_cents", where: [{ field: "market", is: ["Spain"] }] });
    const kept = JSON.parse(JSON.stringify(a)) as DeskAnswer;
    expect(openAnswer(kept, undefined)!.turn).toMatchObject({ parts: [], next: [] });
    const first = openAnswer(kept, undefined, {}, (q, ask) => source.answer(q, ask))!;
    if (!first.turn.ok) throw new Error();
    const all = await first.go(first.turn.parts[0]!);
    expect(all.turn.message.parts[0]).toMatchObject({ text: "Paid: €450.99." });
    expect(all.back?.turn).toEqual(first.turn);
    for (const step of first.turn.next) expect((await first.go(step)).turn.ok, step.text).toBe(true);
  });

  it("takes a follow-up in a chat as a change to the last answer", async () => {
    const source = await setup().open();
    const desk = createDesk({ questions: ["Paid by market?", "Only Spain"], tables: [source] });
    const a = await source.answer("Paid by market?", { over: "/orders", want: "rank", how: "sum", of: "paid_cents", by: "market" });
    expect(desk.tool.toModelOutput({ output: a }).value).toContain('"over":"/orders"');
    expect(await desk.tool.execute({ keep: true, where: [{ field: "market", is: ["Spain"] }] })).toMatchObject({ ok: true, ask: { by: "market", where: [{ is: ["Spain"] }] } });
  });

  it("writes one statement for all groups and none for a row", async () => {
    const source = await setup().open();
    const made = compile({ over: "/orders", want: "rank", how: "sum", of: "paid_cents", by: "market" }, source.sheets.sheets[0]!, TABLE, "postgres", { tenant_id: 42 });
    if ("stop" in made) throw new Error();
    // One, so that the whole and its parts are of one moment.
    expect(made.statement.sql.match(/"tenant_id" IN \(\$\d+\)/g)).toHaveLength(2);
    expect(made.statement.params.filter((p) => p === "42")).toHaveLength(2);
  });
});

/** A small table of any shape, for what goes wrong with ordinary ones. */
const small = async (create: string, insert: string, columns: Table["columns"], only: SourceOptions["only"] = "all") => {
  const db = new DatabaseSync(":memory:");
  db.exec(`CREATE TABLE t ${create}; INSERT INTO t VALUES ${insert}`);
  return openTable({ table: { name: "t", columns }, dialect: "sqlite", only, query: (sql, params) => db.prepare(sql).all(...params) as Record<string, unknown>[] });
};
const F = { is: "figure", adds: "sum" } as const;
const total = { over: "/t", want: "value", how: "sum", of: "x" };

describe("whose rows these are", () => {
  it("an empty list is no rows, in a table with a column called false", async () => {
    const s = await small('(tenant_id INTEGER, x INTEGER, "false" INTEGER, "true" INTEGER)', "(7, 900, 1, 0)", { x: F }, { tenant_id: [] });
    expect(s.sheets.sheets[0]).toMatchObject({ held: 0 });
    expect(JSON.stringify([s.sheets, await s.answer("?", total)])).not.toContain("900");
  });
  it("a number is itself to a column of text, and not its decimal", async () => {
    const make = (only: SourceOptions["only"]) => small("(tenant_id TEXT, x INTEGER)", "('42', 10), ('42.0', 900)", { x: F }, only);
    for (const id of [42, 42n, "42"]) expect(text(await (await make({ tenant_id: id })).answer("?", total))).toContain("X: 10.");
    await expect(make({ tenant_id: 2 ** 60 })).rejects.toThrow("not exact");
    // In SQLite 0.00001 would look for "1.0e-05".
    for (const id of [Number.NaN, 0.00001]) await expect(make({ tenant_id: id })).rejects.toThrow("not exact");
    // A restriction on a column that is not there is an error, whatever we call things inside.
    await expect(make({ prg_0: 10 })).rejects.toThrow("prg_0");
  });
  it("nothing said is not everything", async () => {
    const make = (only: unknown) => small("(tenant_id INTEGER, x INTEGER)", "(42, 10)", { x: F }, only as never);
    await expect(make({})).rejects.toThrow("empty");
    // What cannot be listed would be left out without a word.
    const hidden = Object.defineProperty({ x: 10 }, "tenant_id", { value: 42 });
    class Scope { x = 10; get tenant_id() { return 42; } }
    for (const only of [[], new Map([["tenant_id", 1]]), "42", hidden, new Scope()]) await expect(make(only)).rejects.toThrow("plain object");
  });
  it("stays as it was when the table was opened", async () => {
    const only: Record<string, number> = { tenant_id: 42 };
    const s = await small("(tenant_id INTEGER, x INTEGER)", "(42, 10), (7, 900)", { x: F }, only);
    only["tenant_id"] = 7;
    expect(text(await s.answer("?", total))).toContain("X: 10.");
  });
});

describe("ordinary tables", () => {
  it("nothing but a number is a limit", async () => {
    const s = await small("(x INTEGER)", "(1), (3)", { x: F });
    const ask = { over: "/t", want: "value", how: "count", where: [{ field: "x", above: { text: ["1 + 1"], values: [] } }] };
    expect(await s.answer("?", ask)).toMatchObject({ ok: false });
    expect(() => compile(ask as never, s.sheets.sheets[0]!, { name: "t", columns: { x: F } }, "sqlite", "all")).toThrow("A limit is a number");
  });
  it("a column may have any name, ours too", async () => {
    const s = await small("(prg_m INTEGER, prg_0 INTEGER, prg_1 INTEGER)", "(0, 1, 5), (10, 1, 5)", { prg_m: F, prg_1: F });
    expect(text(await s.answer("?", { over: "/t", want: "value", how: "count", where: [{ field: "prg_m", below: 0 }] }))).not.toMatch(/\b[12]\b/);
    expect(text(await s.answer("?", { over: "/t", want: "value", how: "sum", of: "prg_m" }))).toContain("10");
  });
  it("a name is the same with room round it, and nobody is lost for that", async () => {
    const s = await small("(g TEXT, customer TEXT)", "('A', 'Eva'), (' A', 'Moe')", { g: { is: "name" }, customer: { is: "name" } });
    expect(await s.answer("?", { over: "/t", want: "rank", how: "distinct", of: "customer", by: "g", order: "desc" })).toMatchObject({ message: { data: { items: [{ name: "A", value: 2 }] } } });
    expect(await s.answer("?", { over: "/t", want: "value", how: "count", where: [{ field: "g", is: ["A"] }] })).toMatchObject({ text: expect.stringContaining("2") });
  });
  it("0.1 and 0.2 are not above 0.3", async () => {
    const s = await small("(x REAL, y REAL)", "(0.1, 0.2), (0.2, 0.2)", { x: F, y: F });
    expect(text(await s.answer("?", { over: "/t", want: "value", how: "count", where: [{ field: { plus: ["x", "y"] }, above: 0.3 }] }))).toMatch(/\b1\b/);
  });
  it("a loss among more groups than are brought back is still known of", async () => {
    const s = await small("(g TEXT, x INTEGER)", [...Array.from({ length: 5001 }, (_, i) => `('G${i}', 2)`), "('Loss', -10001)"].join(","), { g: { is: "name" }, x: F });
    expect(text(await s.answer("?", { over: "/t", want: "share", how: "sum", of: "x", by: "g", order: "desc" }))).toContain("There are no shares: some figures are below zero.");
    const blank = await small("(g TEXT, x INTEGER)", [...Array.from({ length: 5100 }, (_, i) => `('G${i}', ${i})`), "('None', NULL)"].join(","), { g: { is: "name" }, x: F });
    expect(text(await blank.answer("?", { over: "/t", want: "rank", how: "sum", of: "x", by: "g", order: "desc", top: 1 }))).toContain("1 more has no figure");
  });
  it("opens with ids and figures of Postgres's own kinds", async () => {
    const pg = await PGlite.create();
    await pg.exec("CREATE TABLE t (id UUID PRIMARY KEY, store INT, price MONEY, x NUMERIC(12,2)); INSERT INTO t VALUES ('00000000-0000-0000-0000-000000000001', 7, 12.5, 10), ('00000000-0000-0000-0000-000000000002', 8, 1, 3)");
    const s = await openTable({ table: { name: "t", columns: { id: { is: "id" }, store: { is: "name" }, price: { is: "figure", unit: "USD", adds: "sum" }, x: F } }, dialect: "postgres", only: { store: [7, 8] }, query: async (q, params) => (await pg.query(q, [...params])).rows as Record<string, unknown>[] });
    expect(text(await s.answer("?", total))).toContain("13");
    expect(text(await s.answer("?", { over: "/t", want: "value", how: "sum", of: "price", where: [{ field: "store", is: [7] }] }))).toContain("$12.50");
    await pg.close();
  }, 60_000);
});
