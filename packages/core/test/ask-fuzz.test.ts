/**
 * Any ask over any data: no crash, a surface the renderer takes, and no figure but the one that a second, plainer
 * calculation gets. What is not known may never come out as a figure.
 */
import { expect, it } from "vitest";
import { createTalk, type Ask, type Turn } from "../src/ask/index.js";
import { createRegistry, DEFAULT_LIMITS, validateSurface } from "../src/index.js";
import { standardDefinitions } from "../src/catalog/definitions.js";

const registry = createRegistry(Object.values(standardDefinitions));
const random = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
type Row = { id: number; day: string; team: string | null; kind: string; paid: number | null; fee: number };

function data(r: () => number): { rows: Row[] } {
  const pick = <T,>(l: readonly T[]) => l[Math.floor(r() * l.length)]!;
  const rows = Array.from({ length: 1 + Math.floor(r() * 40) }, (_, i): Row => ({
    id: i + 1,
    day: new Date(Date.UTC(2026, Math.floor(r() * 12), 1 + Math.floor(r() * 28))).toISOString().slice(0, 10),
    team: r() < 0.04 ? null : pick(["North", "South", "East & \"West\"", "Ünal", "0", "total loss"]),
    kind: pick(["a", "b"]),
    paid: r() < 0.03 ? null : pick([0, -12.5, 0.1, 0.2, 99.99, 1e6, Math.floor(r() * 500)]),
    fee: Math.round(r() * 1000) / 100,
  }));
  return { rows };
}
function asked(r: () => number): Ask {
  const pick = <T,>(l: readonly T[]) => l[Math.floor(r() * l.length)]!;
  const want = pick(["value", "rank", "share", "trend", "change", "rows"] as const);
  const span = (m: number) => ({ from: `2026-0${m}-01`, to: `2026-0${m}-28` });
  const where = [
    ...(r() < 0.3 ? [{ field: "kind", [pick(["is", "not"])]: [pick(["a", "b"])] }] : []),
    ...(r() < 0.3 ? [{ field: pick(["paid", "fee"]), [pick(["above", "below", "atLeast", "atMost"])]: pick([0, 5, 99.99]) }] : []),
    ...(r() < 0.2 ? [{ field: "day", during: { from: "2026-02-01", to: "2026-09-30" } }] : []),
  ];
  return {
    over: "/rows", want, how: pick(["sum", "sum", "avg", "min", "max", "median", "count"]),
    of: pick(["paid", "fee", { minus: ["paid", "fee"] }, { over: ["fee", "paid"] }, { plus: ["paid", "fee"] }]),
    ...(want === "trend" ? { by: "day", grain: pick(["month", "quarter", "year"]) } : want === "value" ? {} : want !== "change" || r() < 0.7 ? { by: pick(["team", "kind"]) } : {}),
    ...(want === "change" ? { from: span(1 + Math.floor(r() * 4)), to: span(5 + Math.floor(r() * 4)) } : {}),
    ...(where.length ? { where } : {}),
    ...(want === "rank" && r() < 0.4 ? { top: 1 + Math.floor(r() * 4), order: pick(["asc", "desc"]) } : {}),
  } as unknown as Ask;
}

/** The figure of some rows, written as plainly as it can be: `undefined` when a row it needs has none. */
function plainly(ask: Ask, rows: readonly Row[]): number | undefined {
  if (ask.how === "count") return rows.length;
  const pair = typeof ask.of === "object" ? (Object.entries(ask.of)[0] as [string, ["paid" | "fee", "paid" | "fee"]]) : undefined;
  const has = (x: Row) => (pair ? pair[1] : [ask.of as "paid" | "fee"]).every((k) => x[k] !== null);
  // An average, a middle, a highest and a lowest are of the rows that have a figure. A total is of all of them.
  if (["avg", "median", "min", "max"].includes(ask.how) && !(pair?.[0] === "over" && ask.how === "avg")) rows = rows.filter((x) => has(x) && !(pair?.[0] === "over" && x[pair[1][1]] === 0));
  if (rows.some((x) => !has(x))) return undefined;
  const add = (l: number[]) => l.reduce((a, b) => a + b, 0);
  const col = (k: "paid" | "fee") => rows.map((x) => x[k]!);
  if (pair?.[0] === "over" && (ask.how === "sum" || ask.how === "avg")) return add(col(pair[1][1])) === 0 ? undefined : add(col(pair[1][0])) / add(col(pair[1][1]));
  const v = pair ? rows.map((x) => { const [a, b] = [x[pair[1][0]]!, x[pair[1][1]]!]; return pair[0] === "minus" ? a - b : pair[0] === "plus" ? a + b : a / b; }) : col(ask.of as "paid" | "fee");
  if (v.some((x) => !Number.isFinite(x))) return undefined;
  if (!v.length) return ask.how === "sum" ? 0 : undefined;
  const s = [...v].sort((a, b) => a - b);
  return ask.how === "sum" ? add(v) : ask.how === "avg" ? add(v) / v.length : ask.how === "min" ? s[0] : ask.how === "max" ? s.at(-1) : (s[(s.length - 1) >> 1]! + s[s.length >> 1]!) / 2;
}
/** Rows that match, and whether some could not be told. */
function matching(ask: Ask, rows: readonly Row[]): { rows: Row[]; unsure: boolean } {
  let unsure = false;
  const kept = rows.filter((x) => {
    const said = (ask.where ?? []).map((c) => {
      const v = x[c.field as keyof Row];
      if (c.is) return c.is.includes(v);
      if (c.not) return !c.not.includes(v);
      if (c.during) return (v as string) >= c.during.from && (v as string) <= c.during.to;
      if (v === null) return undefined;
      const n = v as number;
      return c.above !== undefined ? n > c.above : c.below !== undefined ? n < c.below : c.atLeast !== undefined ? n >= c.atLeast : n <= c.atMost!;
    });
    if (said.includes(false)) return false;
    if (said.includes(undefined)) unsure = true;
    return !said.includes(undefined);
  });
  return { rows: kept, unsure };
}
const near = (a: number, b: number) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));

function check(turn: Turn, given: Ask, rows: readonly Row[], seed: string) {
  const at = `${seed} ${JSON.stringify(given)}`;
  for (const p of turn.message.parts) {
    if (p.type === "surface") expect(validateSurface(p.surface, { registry, limits: DEFAULT_LIMITS, allowStaged: false }), at).toMatchObject({ ok: true });
    if (p.type === "text") expect(p.text, at).not.toMatch(/undefined|NaN|Infinity|\[object|null/);
  }
  if (!turn.ok) return;
  // Against the ask as it was settled, which may have dropped what says nothing.
  const { ask, found } = turn;
  const { rows: kept, unsure } = matching(ask, rows);
  const during = (e: Ask["from"]) => kept.filter((x) => e && "span" in e && x.day >= e.span.from && x.day <= e.span.to);
  const figure = (of: readonly Row[]) => {
    if (ask.want !== "change") return plainly(ask, of);
    const [a, b] = [ask.from, ask.to].map((e) => plainly(ask, during(e).filter((x) => of.includes(x))));
    return a === undefined || b === undefined ? undefined : b - a;
  };
  // What the sentence claims is true of the figures under it.
  const text = turn.message.parts.flatMap((p) => (p.type === "text" ? [p.text] : [])).join(" ");
  const values = (found.items ?? []).flatMap((i) => (i.value === null ? [] : [i.value]));
  const named = (claim: RegExp) => { const said = claim.exec(text)?.[1]; return said === undefined ? undefined : (found.items ?? []).filter((i) => i.value !== null && said.includes(String(i.name))).map((i) => i.value!); };
  if (ask.want === "change" && ask.by) {
    const most = named(/(?:^|\. )([^.]*?) rose the most/); const least = named(/(?:^|\. )([^.]*?) fell the most/);
    if (most?.length) expect(Math.max(...most), at).toBe(Math.max(...values));
    if (least?.length) expect(Math.min(...least), at).toBe(Math.min(...values));
    if (/Nothing changed/.test(text)) expect(values.length > 0 && values.every((v) => v === 0), `${at} ${text}`).toBe(true);
    if (!/^What changed is not known/.test(text) && !found.unknown.length && values.some((v) => v !== 0)) expect(text, at).toMatch(/rose|fell/);
  }
  if (ask.want === "share") for (const i of found.items ?? []) if (i.share !== null && i.share !== undefined) expect(i.share >= 0 && i.share <= 1 + 1e-9, at).toBe(true);
  if (ask.want === "rows") return void expect(found.rows.length, at).toBe(kept.length);
  if (!ask.by && found.value !== undefined && found.value !== null) {
    expect(unsure, at).toBe(false);
    expect(near(found.value, figure(kept) ?? NaN), `${at} got ${found.value}, not ${figure(kept)}`).toBe(true);
  }
  for (const i of found.items ?? []) {
    const group = kept.filter((x) => (ask.want === "trend" ? (!ask.grain ? x.day : ask.grain === "year" ? x.day.slice(0, 4) : ask.grain === "month" ? x.day.slice(0, 7) : `2026-Q${Math.ceil(Number(x.day.slice(5, 7)) / 3)}`) : String(x[ask.by as "team"])) === String(i.name));
    if (i.value === null) continue;
    expect(near(i.value, figure(group) ?? NaN), `${at} ${i.name} got ${i.value}, not ${figure(group)}`).toBe(true);
  }
}

it("gets what a plainer calculation gets, and draws what the renderer takes", () => {
  for (let seed = 1; seed <= Number(process.env["SEEDS"] ?? 600); seed++) {
    const r = random(seed);
    const given = data(r);
    const talk = createTalk(given, r() < 0.5 ? { today: "2026-08-15" } : {});
    const ask = asked(r);
    const turn = talk.follow("", ask);
    check(turn, ask, given.rows, `#${seed}`);
    if (seed % 5 === 0 && turn.ok) for (const s of [...turn.next, ...turn.parts.map((p) => ({ ask: p.without }))]) check(talk.follow("", s.ask), s.ask, given.rows, `#${seed} next`);
  }
}, 300_000);
