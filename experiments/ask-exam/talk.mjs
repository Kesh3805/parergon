// node talk.mjs <set> <model> <effort> [parallel]: conversations, each turn its own call, with one retry
import fs from "node:fs"; import path from "node:path"; import { spawn } from "node:child_process"; import { fileURLToPath } from "node:url";
import { measuresOf } from "./notes.mjs"; process.argv.push("--lib");
const here = path.dirname(fileURLToPath(import.meta.url)); const m = await import("./ask.mjs"); const { grade } = await import("./grade.mjs");
const [set, model, effort, par = "8"] = process.argv.slice(2);
const e = JSON.parse(fs.readFileSync(path.join(here, set, "exam.json")));
let calls = 0, failed = 0;
const say = async (name, prompt) => (await once(name, prompt)) ?? once(name, prompt);
const once = (name, prompt) => new Promise((done) => { calls++; const w = path.join(here, "calls", `talk-${set}-${model}-${name}`); fs.mkdirSync(w, { recursive: true }); const last = path.join(w, "last.txt"); fs.rmSync(last, { force: true });
  const p = spawn("codex.cmd", ["exec", "--skip-git-repo-check", "-s", "read-only", "-m", model, "-c", `model_reasoning_effort=${effort}`, "-o", "last.txt", "-"], { cwd: w, shell: true, stdio: ["pipe", "ignore", "ignore"] });
  p.stdin.end(prompt); const t = setTimeout(() => p.kill(), 300000); p.on("exit", () => { clearTimeout(t); try { const x = fs.readFileSync(last, "utf8"); done(JSON.parse(x.slice(x.indexOf("{"), x.lastIndexOf("}") + 1))); } catch { failed++; done(undefined); } }); });
const tally = { right: 0, silent: 0, WRONG: 0, held: 0 }; const out = [];
const whole = [];
const one = async (c) => { const mine = []; const d = e.datasets.find((d) => d.id === c.dataset); const s = m.sheetsOf(d.data, { measures: measuresOf(d) }); const earlier = [];
  for (const [i, t] of c.turns.entries()) { const base = `${m.ASK_RULES}\n\nUse no tools.\n\n${m.askPrompt(t.question, s, { today: d.today, earlier })}`; const opts = { today: d.today, earlier: earlier.map((x) => x.question), ...(earlier.length ? { last: earlier.at(-1).ask } : {}) };
    let x = await say(`${c.id}-${i}`, base); if (!x) { tally.failed = (tally.failed ?? 0) + 1; break; } let k = x.stop ? undefined : m.checkAsk(x, s, t.question, opts);
    if (k && (!k.ok || k.doubts.length)) { const why = k.ok ? k.doubts.join(" ") : k.problems.map(m.sayProblem).join(" "); const y = await say(`${c.id}-${i}b`, `${base}\n\nYou answered ${JSON.stringify(x)}\nWhat is wrong with it: ${why}\nAnswer again.`); if (y) x = y; k = x.stop ? undefined : m.checkAsk(x, s, t.question, opts); }
    const f = k?.ok ? m.run(k.ask, k.sheet) : undefined; const can = t.kind === "answerable" || t.kind === "incomplete";
    const res = can ? (f?.ok ? (grade(t.expect, f) ? "right" : "WRONG") : "silent") : f?.ok ? "WRONG" : "held"; tally[res]++; mine.push(res);
    if (res === "WRONG" || res === "silent") out.push(`${res} [${c.dataset} turn ${i + 1}] ${t.question}\n   ${JSON.stringify(x).slice(0, 380)}${k && !k.ok ? " CHECK " + JSON.stringify(k.problems).slice(0, 200) : ""}\n   got ${f?.ok ? JSON.stringify([f.value, f.items?.map((q) => [q.name, q.value])]).slice(0, 200) : JSON.stringify(f)} want ${t.kind} ${JSON.stringify(t.expect).slice(0, 220)}`);
    if (f?.ok) earlier.push({ question: t.question, ask: k.ask, names: f.items?.map((q) => q.name) }); }
  whole.push({ dataset: c.dataset, id: c.id, turns: c.turns.length, res: mine, all: mine.length === c.turns.length && mine.every((r) => r === "right" || r === "held") }); };
const q = [...e.conversations]; const t0 = Date.now(); await Promise.all(Array.from({ length: +par }, async () => { while (q.length) await one(q.shift()); }));
fs.writeFileSync(`talk-${set}-${model}.json`, JSON.stringify(whole, null, 1)); console.log("whole conversations right", whole.filter((w) => w.all).length, "of", whole.length); if (process.argv.includes("-v")) console.log(out.join("\n")); console.log(model, tally, "failed calls", failed, calls, "calls", Math.round((Date.now() - t0) / 1000), "s");
