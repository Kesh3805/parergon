/**
 * Does a second reader help? After an answer has passed every check, a model that did not write it says whether it
 * answers the question. The writer then changes it or stands by it. The same answer is scored before and after, so
 * nothing but the second reader can explain a difference.
 *
 *   node --env-file=../../.env critic.mjs gemini-3.5-flash-lite fixed 1     cases.mjs, on which the words were tuned
 *   node --env-file=../../.env critic.mjs gemini-3.5-flash-lite held 3      held.mjs, three times, for the decision
 *
 * Written down before the held questions were asked. It ships if, over the held questions, it puts right at least
 * twice as many answers as it spoils, at least two in all, and lets through no more false pages than without it.
 */
import { promptFor, questionFor, readPlan, retryFor } from "@parergon/react/prompt";
import { writeFileSync } from "node:fs";
import { CASES } from "./cases.mjs";
import { HELD } from "./held.mjs";
import { everything, score } from "./score.mjs";
import { answerOf, faultsIn, objection, READER } from "./reader.mjs";

const RULES = promptFor(everything);
const [model, which, times = "1"] = process.argv.slice(2);
const cases = { fixed: CASES, held: HELD }[which];
if (!model || !cases) throw new Error("Name a model, and fixed or held.");
let calls = 0;

async function say(rules, turns, again = 6) {
  calls++;
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY ?? "" },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: rules }] }, contents: turns.map((text, i) => ({ role: i % 2 ? "model" : "user", parts: [{ text }] })), generationConfig: { responseMimeType: "application/json", maxOutputTokens: 4096, thinkingConfig: { thinkingLevel: "low" } } }),
    signal: AbortSignal.timeout(60_000),
  }).catch(() => undefined);
  if (response?.ok) return (await response.json()).candidates?.[0]?.content?.parts?.map((p) => (p.thought ? "" : (p.text ?? ""))).join("") ?? "";
  await response?.body?.cancel();
  if (again === 0) throw new Error(`No reply: ${response?.status ?? "too slow"}`);
  await new Promise((r) => setTimeout(r, 10000 * (7 - again)));
  return say(rules, turns, again - 1);
}

const state = (f) => (!f.accepted ? "refused" : f.right ? "right" : f.misleads ? "false" : "short");

async function one(c, round) {
  const asked = questionFor({ question: c.question, data: c.data, today: c.today, words: c.words, notes: c.notes });
  const turns = [asked, await say(RULES, [asked])];
  let before = score(c, turns[1]);
  if (!before.accepted) {
    turns.push(retryFor(before.problems));
    turns.push(await say(RULES, turns));
    before = score(c, turns[3]);
  }
  const out = { id: c.id, round, before: state(before), after: state(before), faults: [], reply: turns.at(-1), page: before.page };
  if (!before.accepted) return out;
  out.faults = faultsIn(await say(`${READER}\n\n# The rules it was written by\n${RULES}`, [answerOf(asked, readPlan(turns.at(-1)), turns.at(-1))]));
  if (out.faults.length === 0) return out;
  const repaired = await say(RULES, [...turns, objection(out.faults)]);
  const after = score(c, repaired);
  // A repair that breaks a rule is dropped, and the answer that broke none stays.
  return { ...out, repaired, kept: after.accepted, after: after.accepted ? state(after) : out.before, pageAfter: after.page };
}

const jobs = Array.from({ length: Number(times) }, (_, round) => cases.map((c) => [c, round])).flat();
const results = [];
await Promise.all(Array.from({ length: 2 }, async () => {
  for (let job; (job = jobs.shift()); ) {
    const r = await one(...job).catch((e) => ({ id: job[0].id, round: job[1], before: "none", after: "none", faults: [], error: String(e.message) }));
    results.push(r);
    console.log(`${r.before.padEnd(7)} ${r.faults.length ? "objected" : "        "} ${r.after.padEnd(7)} ${r.id}${r.faults.map((f) => `\n      ${f}`).join("")}${r.error ?? ""}`);
  }
}));
results.sort((a, b) => a.round - b.round || a.id.localeCompare(b.id));
const n = (test) => results.filter(test).length;
const total = {
  model, questions: which, date: new Date().toISOString().slice(0, 10), asked: results.length, calls,
  before: { right: n((r) => r.before === "right"), short: n((r) => r.before === "short"), false: n((r) => r.before === "false"), refused: n((r) => r.before === "refused"), none: n((r) => r.before === "none") },
  after: { right: n((r) => r.after === "right"), short: n((r) => r.after === "short"), false: n((r) => r.after === "false") },
  putRight: n((r) => r.before !== "right" && r.after === "right"), spoiled: n((r) => r.before === "right" && r.after !== "right"),
  objected: n((r) => r.faults.length > 0), objectedToRight: n((r) => r.before === "right" && r.faults.length > 0), missed: n((r) => ["short", "false"].includes(r.before) && r.faults.length === 0),
};
console.log(total);
writeFileSync(new URL(`./results/critic-${which}-${model}.json`, import.meta.url), `${JSON.stringify({ ...total, results }, null, 2)}\n`);
