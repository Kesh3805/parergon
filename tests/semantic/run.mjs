/**
 * Puts the fixed questions to a model and scores the replies, or scores replies brought from elsewhere.
 *
 *   node --env-file=../../.env run.mjs gemini-3.5-flash-lite        asks, each question by itself, with one retry
 *   node run.mjs --print > questions.txt                            one message with all of them, to paste in a chat
 *   node run.mjs --replies replies.json "Name of the model"         scores { "case id": reply, ... }
 *
 * Every reply is kept in results/, so a score can be checked and worked out again. The key is read from the
 * environment and is never printed.
 */
import { promptFor, questionFor, retryFor } from "@parergon/react/prompt";
import { readFileSync, writeFileSync } from "node:fs";
import { CASES } from "./cases.mjs";
import { everything, score } from "./score.mjs";

const RULES = promptFor(everything);
const questionOf = (c) => questionFor({ question: c.question, data: c.data, today: c.today, words: c.words, notes: c.notes });

async function gemini(model, turns, again = 3) {
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY ?? "" },
    body: JSON.stringify({ systemInstruction: { parts: [{ text: RULES }] }, contents: turns, generationConfig: { responseMimeType: "application/json", maxOutputTokens: 4096, thinkingConfig: { thinkingLevel: "low" } } }),
    signal: AbortSignal.timeout(120_000),
  }).catch(() => undefined);
  if (response?.ok) return (await response.json()).candidates?.[0]?.content?.parts?.map((p) => (p.thought ? "" : (p.text ?? ""))).join("") ?? "";
  await response?.body?.cancel();
  if (again === 0) return undefined;
  await new Promise((r) => setTimeout(r, 8000 * (4 - again)));
  return gemini(model, turns, again - 1);
}

const [first, second, third] = process.argv.slice(2);
if (first === "--print") {
  process.stdout.write(`${RULES}\n# Many questions\nBelow are ${CASES.length} separate questions, each with its own data. Answer each as if it were the only one. Reply with one JSON object in a code block and nothing else: its keys are the ids, and each value is the answer object described above.\n\n${CASES.map((c) => `## ${c.id}\n${questionOf(c)}`).join("\n\n")}\n`);
} else {
  const name = first === "--replies" ? third : first;
  if (!name) throw new Error("Name a model, or use --print or --replies.");
  const given = first === "--replies" ? JSON.parse(readFileSync(second, "utf8")) : undefined;
  const results = [];
  for (const c of CASES) {
    const turns = [{ role: "user", parts: [{ text: questionOf(c) }] }];
    const replies = [given ? JSON.stringify(given[c.id] ?? null) : await gemini(name, turns)];
    let found = replies[0] === undefined ? undefined : score(c, replies[0]);
    const one = found;
    if (!given && found && !found.accepted) {
      turns.push({ role: "model", parts: [{ text: replies[0] || "{}" }] }, { role: "user", parts: [{ text: retryFor(found.problems) }] });
      replies.push(await gemini(name, turns));
      found = replies[1] === undefined ? undefined : score(c, replies[1]);
    }
    results.push({ id: c.id, replies, first: one && { accepted: one.accepted, right: one.right }, accepted: found?.accepted ?? null, right: found?.right ?? null, misleads: found?.misleads ?? null, problems: one?.problems ?? [], faults: found?.faults ?? [], page: found?.page ?? "" });
    console.log(`${found === undefined ? "no reply" : `${found.accepted ? "taken  " : "refused"} ${found.right ? "right" : found.misleads ? "FALSE" : "short"}`}  ${c.id}${replies.length > 1 ? "  (asked twice)" : ""}${found && !found.right ? `\n    ${[...found.problems, ...(found.faults ?? [])].join("\n    ")}\n    page: ${found.page.slice(0, 260)}` : ""}`);
  }
  const count = (test) => results.filter(test).length;
  const total = {
    model: name, date: new Date().toISOString().slice(0, 10), cases: CASES.length, answered: count((r) => r.right !== null),
    takenFirst: count((r) => r.first?.accepted), taken: count((r) => r.accepted), right: count((r) => r.accepted && r.right),
    // The first is the one that matters: something false, shown to a reader. The second says nothing false and leaves the question half answered.
    misleadingAndTaken: count((r) => r.accepted && r.misleads), incompleteAndTaken: count((r) => r.accepted && r.right === false && !r.misleads), refused: count((r) => r.accepted === false),
  };
  console.log(total);
  writeFileSync(new URL(`./results/${name.replace(/[^\w.-]+/g, "-").toLowerCase()}.json`, import.meta.url), `${JSON.stringify({ ...total, results }, null, 2)}\n`);
}
