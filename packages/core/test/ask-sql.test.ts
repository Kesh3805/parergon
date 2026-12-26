/** The same asks over a table in a database: held to what the rows themselves give, thousands of times. */
import { DatabaseSync } from "node:sqlite";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, describe, expect, it } from "vitest";
import { run, type Ask, type Result } from "../src/ask/index.js";
import { compile, openTable, type SourceOptions, type Table } from "../src/ask/sql.js";

const random = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
interface Sale { id: number; tenant: number; day: string | null; shut: string | null; team: string | null; kind: string; paid: number | null; fee: number; stock: number; done: boolean }
const TABLE: Table = { name: "sales", columns: {
  id: { is: "id" }, day: { is: "date" }, shut: { is: "date" }, team: { is: "name" }, kind: { is: "name" }, paid: { is: "figure", unit: "USD" }, fee: { is: "figure", unit: "USD" }, stock: { is: "figure", adds: "level" }, done: { is: "flag" },
} };
const TEAMS = ["North", "South", "East & \"West\"", "Ünal", " Ünal\u00a0", "", "N/A", "O'Neil", "x' OR 1=1 --", "NA"];
function salesOf(r: () => number, clock = false): Sale[] {
  const pick = <T,>(l: readonly T[]) => l[Math.floor(r() * l.length)]!;
  const said = (at: number) => new Date(at).toISOString().slice(0, clock ? 19 : 10);
  return Array.from({ length: 1 + Math.floor(r() * 60) }, (_, i) => ({ i, at: Date.UTC(2025, 9 + Math.floor(r() * 12), 1 + Math.floor(r() * 28), Math.floor(r() * 24)) })).map(({ i, at }) => ({
    id: i + 1, tenant: r() < 0.8 ? 1 : 2,
    day: r() < 0.02 ? null : said(at), shut: r() < 0.4 ? null : said(at + Math.floor(r() * 5e6) * 1000),
    team: r() < 0.05 ? null : pick(TEAMS), kind: pick(["a", "b"]),
    paid: r() < 0.03 ? null : pick([0, -12.5, 0.1, 0.2, 99.99, 1e6, 1_000_000_000_001, Math.floor(r() * 500)]),
    fee: Math.round(r() * 1000) / 100, stock: Math.floor(r() * 90), done: r() < 0.5,
  }));
}
function askOf(r: () => number): Ask {
  const pick = <T,>(l: readonly T[]) => l[Math.floor(r() * l.length)]!;
  const want = pick(["value", "rank", "share", "trend", "change"] as const);
  const on = pick([{}, { on: "day" }, { on: "shut" }]);
  const span = (m: number) => ({ ...on, span: { from: `2026-0${m}-01`, to: `2026-0${m}-28` }, said: `month ${m}` });
  const limit = () => ({ [pick(["above", "below", "atLeast", "atMost"])]: pick([0, 5, 99.99]) });
  const where = [
    ...(r() < 0.25 ? [{ field: "team", [pick(["is", "not"])]: pick([["North"], ["South", "O'Neil"], [null], ["x' OR 1=1 --", null]]) }] : []),
    ...(r() < 0.2 ? [{ field: "done", is: [r() < 0.5] }] : []),
    ...(r() < 0.3 ? [{ field: pick(["paid", "fee", { minus: ["paid", "fee"] }]), ...limit() }] : []),
    ...(r() < 0.15 ? [{ field: "paid", than: { field: "fee", is: pick(["more", "less", "same"]) } }] : []),
    ...(r() < 0.2 ? [{ field: pick(["day", "shut"]), [pick(["during", "during", "outside"])]: { from: "2026-01-05", to: "2026-05-14" } }] : []),
  ];
  if (r() < 0.15) where.push({ field: pick([{ minus: ["shut", "day"] }, { minus: ["today", "day"] }]), [pick(["above", "below"])]: pick([0, 604_800, 2_592_000]) } as never);
  const how = pick(["sum", "sum", "avg", "min", "max", "count", "distinct"] as const);
  const average = want === "value" && (how === "sum" || how === "count" || how === "distinct") && r() < 0.5;
  const by = want === "trend" ? "day" : average ? pick(["team", "kind", "done"]) : want === "value" ? undefined : want !== "change" || r() < 0.7 ? pick(["team", "kind", "done"]) : undefined;
  return {
    over: "/sales", want, how,
    ...(how === "count" ? {} : { of: how === "distinct" ? pick(["team", "kind"]) : pick(["paid", "fee", "stock", { minus: ["paid", "fee"] }, { over: ["fee", "paid"] }, { plus: ["paid", "fee"] }, { times: ["fee", "stock"] }, { over: [{ minus: ["paid", "fee"] }, "paid"] }, { minus: ["shut", "day"] }, { minus: ["today", "day"] }, { met: [{ field: "shut", during: { from: "2026-01-05", to: "2026-05-14" } }] }, { met: [{ field: { minus: ["shut", "day"] }, above: 1_209_600 }] }]) }),
    ...(by ? { by } : {}),
    ...(average ? { tally: "average" } : {}),
    ...(want === "trend" ? { grain: how === "distinct" ? pick(["month", "year"]) : pick(["day", "week", "month", "quarter", "year"]) } : {}),
    ...(want === "change" ? { from: span(1 + Math.floor(r() * 4)), to: span(5 + Math.floor(r() * 3)) } : {}),
    ...(where.length ? { where } : {}),
    ...(by && want !== "trend" && r() < 0.4 ? { top: 1 + Math.floor(r() * 4) } : {}),
    ...(by && want !== "trend" ? { order: pick(["asc", "desc"]) } : {}),
    ...(by && r() < 0.2 ? { having: [{ on: pick(["value", "count"]), ...limit() }] } : {}),
    ...(want === "change" && r() < 0.3 ? { rankBy: "percent" } : {}),
  } as unknown as Ask;
}
/** What both must agree on. Rows have places and names here, and are only counted there. */
const told = (r: Result) => {
  if (!r.ok) return { stop: r.stop, why: "why" in r ? r.why : undefined, what: "what" in r ? r.what : undefined };
  const round = (n: number | null | undefined) => (typeof n === "number" ? Number(n.toPrecision(11)) : n);
  const items = r.items?.map((i) => ({ name: String(i.name), value: round(i.value), before: round(i.before), after: round(i.after), share: round(i.share) }));
  return { value: round(r.value), before: round(r.before), after: round(r.after), items, of: r.of, unknown: r.unknown.length > 0, nameless: r.nameless, baseless: r.baseless && [...r.baseless].sort(), unplaced: r.unplaced, undated: r.undated, without: r.without, short: r.short, unit: r.unit };
};
/** Those with the same figure may stand in any order, and the last place may go to any of them. */
const loose = (t: ReturnType<typeof told>, ask: Ask) => {
  if (!("items" in t) || !t.items) return t;
  const by = (i: { value?: number | null | undefined; before?: number | null | undefined }) => (ask.rankBy === "percent" ? Number(((i.value ?? 0) / (i.before || 1)).toPrecision(9)) : (i.value ?? null));
  const last = t.items.at(-1);
  return { ...t, items: t.items.map((i) => (ask.top !== undefined && last && by(i) === by(last) ? { tied: by(i) } : i)).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))) };
};

export async function agree(open: (rows: readonly Sale[]) => Promise<Pick<SourceOptions, "query" | "dialect"> & { table?: Table; clock?: boolean }>, seeds: number, asks: number, first = 1) {
  let answers = 0;
  for (let seed = first; seed < first + seeds; seed++) {
    const r = random(seed);
    const rows = salesOf(r, seed % 2 === 0);
    const db = await open(rows);
    const today = r() < 0.5 ? { today: "2026-06-15" } : {};
    const source = await openTable({ table: TABLE, only: { tenant: 1 }, ...today, ...db });
    // The rows somebody may see, with the columns said as the table says them.
    const mine = rows.filter((x) => x.tenant === 1).map(({ tenant: _, day, ...x }) => ({ ...x, day }));
    if (!mine.length) continue;
    const here = { ...source.sheets.sheets[0]!, rows: mine, at: mine.map((_, i) => i) };
    const ran = async (ask: Ask): Promise<Result> => {
      const made = compile(ask, source.sheets.sheets[0]!, TABLE, db.dialect, { tenant: 1 });
      return "stop" in made ? { ok: false, ...made } : made.answer(await db.query(made.statement.sql, made.statement.params));
    };
    for (let n = 0; n < asks; n++) {
      const made = askOf(r);
      // A part of the rows is an average, as the check writes it.
      const { tally: _, ...part } = made;
      const ask: Ask = typeof made.of === "object" && "met" in made.of ? { ...part, how: "avg", ...(made.tally ? { want: "rank" as const } : made.want === "share" ? { want: "rank" as const } : {}) } : made;
      const [a, b] = [loose(told(run(ask, here)), ask), loose(told(await ran(ask)), ask)];
      expect(b, `#${seed}.${n} ${JSON.stringify(ask)}`).toEqual(a);
      if (!("stop" in a)) answers++;
    }
  }
  return answers;
}
export const sqlite = (rows: readonly Sale[]) => {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE sales (id INTEGER, tenant INTEGER, day TEXT, shut TEXT, team TEXT, kind TEXT, paid REAL, fee REAL, stock INTEGER, done INTEGER)");
  const put = db.prepare("INSERT INTO sales VALUES (?,?,?,?,?,?,?,?,?,?)");
  for (const x of rows) put.run(x.id, x.tenant, x.day, x.shut, x.team, x.kind, x.paid, x.fee, x.stock, Number(x.done));
  return { db, dialect: "sqlite" as const, query: (sql: string, params: readonly (string | number | null)[]) => db.prepare(sql).all(...params) as Record<string, unknown>[] };
};

describe("asks over a table", () => {
  it("SQLite gets what the rows get", async () => {
    const seeds = Number(process.env["SEEDS"] ?? 60);
    const answers = await agree(async (rows) => sqlite(rows), seeds, 25);
    expect(answers).toBeGreaterThan(seeds * 12);
  }, 300_000);

  let pg: PGlite | undefined;
  afterAll(() => pg?.close());
  it("Postgres gets what the rows get", async () => {
    pg = await PGlite.create();
    // A session in another zone, and a column of its own type for each: none of it may move a figure.
    await pg.exec("SET TIME ZONE 'Pacific/Auckland'; CREATE TYPE kinds AS ENUM ('b', 'a'); CREATE TABLE sales (id BIGINT, tenant INT, day TIMESTAMP, shut TIMESTAMP, team TEXT, kind kinds, paid NUMERIC(20,2), fee DOUBLE PRECISION, stock INT, done BOOLEAN)");
    const seeds = Math.ceil(Number(process.env["SEEDS"] ?? 60) / 3);
    const answers = await agree(async (rows) => {
      await pg!.exec("TRUNCATE sales");
      for (const x of rows) await pg!.query("INSERT INTO sales VALUES ($1,$2,$3::text::timestamp,$4::text::timestamp,$5,$6,$7::text::numeric,$8,$9,$10)", [x.id, x.tenant, x.day, x.shut, x.team, x.kind, x.paid === null ? null : String(x.paid), x.fee, x.stock, x.done]);
      return { dialect: "postgres", query: async (sql, params) => (await pg!.query(sql, [...params])).rows as Record<string, unknown>[] };
    }, seeds, 25, 1001);
    expect(answers).toBeGreaterThan(seeds * 12);
  }, 300_000);
});
