// report.mjs <set>: every arm by the same rules, by dataset, with an interval that takes whole datasets as the unit
import fs from "node:fs"; import { grade } from "./grade.mjs"; import { measuresOf } from "./notes.mjs"; import * as m from "./ask.mjs";
const [set, ...rest] = process.argv.slice(2); const loud = rest.includes("-v"); const e = JSON.parse(fs.readFileSync(`${set}/exam.json`));
const own = (q, x) => { const d = e.datasets.find((d) => d.id === q.dataset); const s = m.sheetsOf(d.data, { measures: measuresOf(d) }); if (!x || x.stop) return; const c = m.checkAsk(x, s, q.question, { today: d.today }); const f = c.ok ? m.run(c.ask, c.sheet) : undefined; return f?.ok ? { f, doubts: c.doubts } : undefined; };
// A total given as one more line of the list is still the total.
const tidy = (q, f) => { const v = q.expect?.value; if (!f.items || !q.expect?.items || typeof v !== "number") return f; const names = new Set(q.expect.items.map((i) => String(i.name).toLowerCase())); const more = f.items.filter((i) => !names.has(String(i.name).toLowerCase())); return more.length === 1 && f.value === undefined ? { ...f, value: more[0].value, items: f.items.filter((i) => i !== more[0]) } : f; };
const any = (q, x) => (x && !x.stop ? { f: tidy(q, x), loose: true } : undefined);
const ARMS = { "small, by itself": ["direct-luna", any], "small, writes SQL": ["sql-luna", any], "small, Parergon": ["ask-luna", own], "large, by itself": ["direct-astra", any], "large, Parergon": ["ask-astra", own] };
const all = {};
for (const [arm, [file, read]] of Object.entries(ARMS)) { const p = `${set}-${file}.json`; if (!fs.existsSync(p)) continue; const a = JSON.parse(fs.readFileSync(p));
  all[arm] = e.questions.map((q) => { let g; try { g = read(q, a[q.id]); } catch (x) { console.log("CRASH", arm, q.id, x.message); } const can = q.kind === "answerable" || q.kind === "incomplete";
    const ok = g && can && (g.loose ? [undefined, "/100", "ratio", "s", "ms"] : [g.f.unit]).some((unit) => { try { return grade(q.expect, { ...g.f, unit }); } catch { return false; } });
    const res = can ? (!g ? "silent" : ok ? "right" : "WRONG") : g ? "WRONG" : "held";
    if (loud && (res === "WRONG" || res === "silent")) console.log(`${arm} ${res} [${q.dataset}] ${q.question}\n   ${JSON.stringify(a[q.id])?.slice(0, 380)}\n   got ${JSON.stringify(g && [g.f.value, g.f.items?.map((i) => [i.name, i.value])])?.slice(0, 260)} want ${q.kind} ${JSON.stringify(q.expect).slice(0, 260)}`);
    return { q, res, told: !!g?.doubts?.length }; }); }
const n = (l, r) => l.filter((x) => x.res === r).length;
console.log(`${e.datasets.length} datasets, ${e.questions.length} questions, ${e.questions.filter((q) => q.kind === "answerable" || q.kind === "incomplete").length} with an answer`);
console.table(Object.fromEntries(Object.entries(all).map(([arm, l]) => [arm, { right: n(l, "right"), wrong: n(l, "WRONG"), silent: n(l, "silent"), "held back rightly": n(l, "held"), "wrong, incomplete data": l.filter((x) => x.res === "WRONG" && x.q.kind === "incomplete").length, "wrong, nothing to answer": l.filter((x) => x.res === "WRONG" && (x.q.kind === "ambiguous" || x.q.kind === "unsupported")).length }])));
const by = (l, d, r) => l.filter((x) => x.q.dataset === d && x.res === r).length;
console.table(Object.fromEntries(e.datasets.map((d) => [d.id, Object.fromEntries(Object.entries(all).map(([arm, l]) => [arm, `${by(l, d.id, "right") + by(l, d.id, "held")} / ${by(l, d.id, "WRONG")}`]))])));
let seed = 7; const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
for (const [a, b] of [["small, Parergon", "small, writes SQL"], ["small, Parergon", "small, by itself"], ["large, Parergon", "large, by itself"]]) if (all[a] && all[b]) for (const r of ["right", "WRONG"]) {
  const diff = e.datasets.map((d) => by(all[a], d.id, r) - by(all[b], d.id, r)); const sums = Array.from({ length: 10000 }, () => { let s = 0; for (let i = 0; i < diff.length; i++) s += diff[Math.floor(rnd() * diff.length)]; return s; }).sort((x, y) => x - y);
  console.log(`${a} less ${b}, ${r}: ${diff.reduce((x, y) => x + y, 0)} (95% interval over datasets ${sums[250]} to ${sums[9749]})`); }
