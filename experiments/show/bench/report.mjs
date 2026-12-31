/** `node bench/report.mjs <folder>`: each figure of the test beside its limit. */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { score } from "./score.mjs";
import { tasks } from "./tasks.mjs";
const folder = process.argv[2];
const all = readdirSync(folder).filter((f) => f.endsWith(".jsonl")).map((f) => { const [arm, id, round] = f.replace(".jsonl", "").split("-"); return { round, ...score(readFileSync(`${folder}/${f}`, "utf8").split("\n").filter(Boolean).map(JSON.parse), tasks.find((t) => t.id === id), arm) }; });
const median = (l) => { const s = [...l].sort((a, b) => a - b); return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };
const table = Object.fromEntries(["A", "B", "C"].map((arm) => { const r = all.filter((x) => x.arm === arm); const should = r.filter((x) => x.should); const not = r.filter((x) => !x.should); return [arm, { runs: r.length, "shown rightly": `${should.filter((x) => x.right).length}/${should.length}`, "shown needlessly": `${not.filter((x) => x.needless).length}/${not.length}`, "answered rightly": `${r.filter((x) => x.correct).length}/${r.length}`, "strange figures": r.reduce((n, x) => n + x.strange.length, 0), "figures in words to check": r.reduce((n, x) => n + x.unsure.length, 0), refused: r.reduce((n, x) => n + x.refused, 0), "out tokens": median(r.map((x) => x.out)), "in tokens": median(r.map((x) => x.in)), ms: median(r.map((x) => x.ms)), "cost $": Number(r.reduce((n, x) => n + x.cost, 0).toFixed(2)) }]; }));
console.table(table);
const pct = (k, over) => `${Math.round((table.C[k] / table[over][k]) * 100)}%`;
console.log(`C against B: out tokens ${pct("out tokens", "B")} (at most 65%), time ${pct("ms", "B")} (at most 110%). Against A: out tokens ${pct("out tokens", "A")} (at most 125%), time ${pct("ms", "A")} (at most 130%).`);
for (const r of all.filter((x) => x.arm !== "A" && ((x.should && !x.right) || x.needless || x.strange.length || !x.correct))) console.log(`- ${r.arm} ${r.task} round ${r.round}: shown ${r.shown}, right ${r.right}, correct ${r.correct}, strange ${JSON.stringify(r.strange)}. ${r.words.replace(/\s+/g, " ").slice(0, 160)}`);
for (const r of all.filter((x) => x.arm === "A" && !x.correct)) console.log(`- A ${r.task} round ${r.round} not right: ${r.words.replace(/\s+/g, " ").slice(0, 160)}`);
writeFileSync(`${folder}/scores.json`, JSON.stringify(all, null, 1));
for (const r of all.filter((x) => x.unsure.length)) console.log(`? ${r.arm} ${r.task} round ${r.round}: ${r.unsure.join(" ")}`);
