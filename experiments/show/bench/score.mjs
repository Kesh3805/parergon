/** What a run showed and said, against what is right. The drawing is made again from the calls, by the code that the page uses. */
import { lists, pick } from "../src/shape.mjs";
import { createShow, FOR_VIEW } from "../src/show.mjs";
import * as data from "./data.mjs";

const MONTHS = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
/** "January 2026", "Jan" and "2026-01" are one month, and "$1,204" is a number. */
const plain = (v) => {
  if (typeof v !== "string") return v;
  const s = v.trim();
  const m = /^([a-z]{3})[a-z]*\.?(?:\s+2026)?$/i.exec(s);
  if (m && MONTHS.includes(m[1].toLowerCase())) return `2026-${String(MONTHS.indexOf(m[1].toLowerCase()) + 1).padStart(2, "0")}`;
  const n = s.replace(/[€$,%\s]|EUR|USD/g, "");
  // "Store" is "store". Seen after the full run, where it had counted three right drawings of B as wrong.
  return n !== "" && Number.isFinite(Number(n)) ? Number(n) : s.toLowerCase();
};
/** A figure may be rounded as a reader would: to a whole number when it is large, else to one place. */
const near = (a, b) => a === b || (typeof a === "number" && typeof b === "number" && Math.abs(a - b) <= (Math.abs(b) >= 100 ? 0.51 : 0.051));
const cells = (row) => Object.values(row).map(plain);

/** Whether the rows are the ones that are right. */
export function fits(rows, task) {
  const held = rows.map(cells);
  const one = (want) => {
    const pairs = Object.entries(want).map(([k, v]) => [plain(k), plain(v)]);
    const at = pairs.map(([k, v]) => held.findIndex((row) => row.some((c) => c === k) && row.some((c, i) => near(c, v) && !(c === k && row.indexOf(k) === i))));
    return at.every((i) => i >= 0) && (!task.only || rows.length === pairs.length) && (!task.first || at.every((i, n) => n === 0 || i > at[n - 1]));
  };
  return one(task.shows) || (!!task.or && one(task.or));
}

const numbers = (v, into = new Set()) => { if (typeof v === "number") into.add(v); else if (typeof v === "string") { const p = plain(v); if (typeof p === "number") into.add(p); } else if (v && typeof v === "object") for (const x of Object.values(v)) numbers(x, into); return into; };
const known = numbers([data.orders, data.stock, data.products, data.tickets, data.revenue("EU"), data.revenue("US"), data.revenue("EU", true), data.revenue("US", true)]);
/** Figures that are neither in the data nor among the right ones. Each of them is then read by hand: it may be a share or a rank. */
export const strange = (rows, task) => {
  const right = numbers([task.shows ?? {}, task.or ?? {}]);
  return [...numbers(rows)].filter((n) => ![...known, ...right].some((k) => near(n, k)));
};

const rowsOf = (view) => {
  if (view.kind === "result") return lists(pick(view.data, view.fields)).flatMap(([, rows]) => rows);
  const d = view.answer.message.data ?? {};
  return d.items ?? d.rows ?? ("value" in d ? [{ value: d.value }] : lists(d).flatMap(([, rows]) => rows));
};

export function score(events, task, arm) {
  const calls = new Map();
  const show = createShow();
  const shown = [];
  let [refused, words] = [0, ""];
  const told = [];
  for (const m of events) for (const c of m.message?.content ?? []) {
    if (c.type === "tool_use") calls.set(c.id, { name: c.name.replace(/^mcp__company__/, ""), input: c.input });
    if (c.type !== "tool_result") continue;
    const call = calls.get(c.tool_use_id);
    if (!call) continue;
    const content = typeof c.content === "string" ? [{ type: "text", text: c.content }] : c.content;
    told.push(...content.map((x) => x.text ?? ""));
    if (call.name === "draw") { if (c.is_error) refused++; else shown.push(call.input.rows); }
    else if (call.name === "show") {
      const r = show.show(call.input);
      if (!!r.isError !== !!c.is_error) throw new Error(`${task.id}: the drawing made again is not the one that was made`);
      if (r.isError) refused++; else shown.push(rowsOf(r._meta[FOR_VIEW]));
    } else show.keep(call.name, call.input, { content, ...(c.is_error ? { isError: true } : {}) });
  }
  const heard = numbers([...told].flatMap((s) => [...s.matchAll(/\d[\d,]*(?:\.\d+)?/g)].map(([x]) => Number(x.replaceAll(",", "")))));
  const end = events.findLast((m) => m.type === "result");
  if (!end || end.is_error) return { failed: end?.result ?? "no end" };
  words = end.result ?? "";
  // Figures in the closing words that came from no tool and are not among the right ones. Each is read by hand, in every arm:
  // a sum or a share the assistant worked out itself may be right. Added after the first six tasks, where one was made up.
  const right_ = [...known, ...heard, ...numbers([task.shows ?? {}, task.or ?? {}])];
  const unsure = [...words.matchAll(/\d[\d,]*(?:\.\d+)?(?:\s?[kK]\b)?/g)].map(([x]) => ({ x, k: /k$/i.test(x), n: Number.parseFloat(x.replaceAll(",", "")) * (/k$/i.test(x) ? 1000 : 1) })).filter(({ n }) => n >= 100 && !(n >= 2020 && n <= 2030)).filter(({ n, k }) => !right_.some((r) => Math.abs(r - n) <= (k ? (Math.abs(n) >= 10000 ? 510 : 60) : 0.51))).map(({ x }) => x);
  const should = !!task.shows;
  const right = should && shown.some((rows) => fits(rows, task));
  const said = (want) => [...numbers(Object.values(want))].every((n) => [...words.matchAll(/\d[\d,]*(?:\.\d+)?/g)].some(([x]) => near(Number(x.replaceAll(",", "")), n))) && Object.entries(want).filter(([, v]) => typeof v === "string").every(([k]) => words.includes(k));
  return { arm, task: task.id, should, shown: shown.length, right, unsure, needless: !should && shown.length > 0, refused, strange: shown.flatMap((rows) => strange(rows, task)), correct: should ? right || said(task.shows) || (!!task.or && said(task.or)) : task.says.every((r) => r.test(words)), out: end.usage.output_tokens, in: end.usage.input_tokens + (end.usage.cache_read_input_tokens ?? 0) + (end.usage.cache_creation_input_tokens ?? 0), ms: end.duration_ms, cost: end.total_cost_usd, words };
}
