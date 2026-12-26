import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
import { measuresOf } from "./notes.mjs";
const here = path.dirname(fileURLToPath(import.meta.url)); const m = await import("./ask.mjs");
const e = JSON.parse(fs.readFileSync(path.join(here, process.argv[2], "exam.json")));
if (process.argv[3] === "--check") { const r = JSON.parse(fs.readFileSync(0, "utf8")); const d = e.datasets.find((d) => d.id === process.argv[4]); const s = m.sheetsOf(d.data, { measures: measuresOf(d) }); const bad = {};
  for (const q of e.questions.filter((q) => q.dataset === d.id)) { const x = r[q.id]; if (x?.stop) continue; const c = m.checkAsk(x, s, q.question, { today: d.today }); const f = c.ok ? m.run(c.ask, c.sheet) : undefined; if (c.ok && c.doubts.length) bad[q.id] = c.doubts.join(" "); else if (!c.ok) bad[q.id] = c.problems.map(m.sayProblem).join(" "); else if (!f.ok && f.stop === "no-sum") bad[q.id] = m.sayStop(f); }
  console.log(JSON.stringify(bad)); process.exit(0); }
console.log(JSON.stringify(e.datasets.map((d) => { const s = m.sheetsOf(d.data, { measures: measuresOf(d) }); const qs = e.questions.filter((q) => q.dataset === d.id);
  return { id: d.id, prompt: `${m.ASK_RULES}\n\nThere are several separate questions about the same data. Answer with one JSON object whose keys are the ids and whose values are the objects described above. Take each question on its own. Use no tools.\n\n${m.askPrompt("", s, { today: d.today }).replace(/Question: $/, "")}${qs.map((q) => `${q.id}: ${q.question}`).join("\n")}` }; })));
