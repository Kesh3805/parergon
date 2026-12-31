/**
 * The one tool that is added, with nothing of the protocol's transport in here. It keeps what the other tools gave back,
 * and answers a call that says which of those to show and how. The rows never come from the model.
 */
import { mcpOutput } from "@parergon/core";
import { ASK_SCHEMA, createDesk, sheetsOf } from "@parergon/core/ask";
import { inspectResult } from "@parergon/react/tool-answer";
import { fieldsOf, lists, pick, spread, unknown } from "./shape.mjs";

export const VIEW = "ui://parergon/show.html";
/** Where the view finds what to draw. `_meta` is not for the model, so the rows are not read twice. */
export const FOR_VIEW = "org.ostriumlabs.parergon/show";
const MOST_CALLS = 60;
const MOST_CHARS = 20_000_000;

const { keep: _keep, drop: _drop, stop: _stop, what: _what, about: _about, readings: _readings, figure: _figure, terms: _terms, beside: _beside, ...ALL } = ASK_SCHEMA.properties;
/** Every conversation is charged for a schema, so what can be a figure is said once, and what is wrong is said when it is. */
const FIGURE = { type: ["string", "object"], description: 'A field, or {"minus":[a,b]}, plus, times or over with two fields' };
const PROPERTIES = { ...ALL, of: FIGURE, where: { ...ALL.where, items: { ...ALL.where.items, properties: { ...ALL.where.items.properties, field: { type: "string" }, during: { type: "object", description: "{from, to} as YYYY-MM-DD" }, outside: { type: "object" } } } }, from: { type: "object", description: 'Only for change: {"from","to"} as days, or {"key": field}' }, to: { type: "object" }, among: { type: "object" } };

export const describe = (name) => ({
  name,
  title: "Show",
  description: `Shows the person a result that another tool here has already given you, as a chart, a table or figures they can change themselves. Use it once, for the result your answer rests on, when seeing it helps: rows to compare, a trend, a ranking, a breakdown. Not for words or for a step on the way. When the answer is one number, one name or one date, say it and do not call this, not even to confirm it.

You pass no data and no figures. Name the tool whose result to show. Say what the person needs of it: with "ask", or with "fields" for a list of things with just the fields that matter here, three to six. With neither, all of the result is laid out, which is seldom what helps. With "ask" the figures are worked out from its rows, and you get back every figure that is shown. Take figures for your words from there or from the results, never from an estimate:
- "want": "rank" a figure for each thing, "share" parts of a total, "trend" a figure for each date, "value" one figure, "change" two ends compared, "rows" the rows themselves
- "of": the field with the figure. Leave it out to count rows. "how": sum, avg, median, min, max, count, distinct
- "by": the field to group by. "grain": day, week, month, quarter or year, for dates
- "where": [{"field": "status", "not": ["draft"]}], or "is", "above", "below", "atLeast", "atMost", "during": {"from","to"}
- "order", "top": 5
- "over": the path of the list, only when the result has more than one

After it, say what matters in a sentence or two. Do not write the rows out again.`,
  inputSchema: {
    type: "object",
    properties: {
      tool: { type: "string", description: "The tool whose result to show, by its name here" },
      with: { type: "object", description: "When it was called more than once: the arguments of the call you mean, or those that tell it apart" },
      call: { type: "integer", description: "The number of the call, when you have been given one" },
      fields: { type: "array", items: { type: "string" }, description: "Without ask: the fields of the rows to show, in this order" },
      ask: { type: "object", properties: PROPERTIES, description: "What to work out from the rows" },
    },
    required: ["tool"],
  },
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  _meta: { ui: { resourceUri: VIEW }, "ui/resourceUri": VIEW },
});

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const say = (text, isError = false) => ({ content: [{ type: "text", text }], ...(isError ? { isError: true } : {}) });
const short = (v) => { const s = JSON.stringify(v ?? {}); return s.length > 200 ? `${s.slice(0, 200)}...` : s; };
/** JSON sent as text is data as well. Words are not. */
const dataOf = (result) => { const sent = mcpOutput(result); return sent && !sent.failed ? sent.data : undefined; };

/** A chat app may put its own name for the server before a tool's, as in "mcp__shop__list_orders". That is the name the assistant knows. */
const bareName = (tool, names) => {
  if (typeof tool !== "string" || names.includes(tool)) return tool;
  return names.filter((n) => ["__", ".", ":", "/"].some((mark) => tool.endsWith(mark + n))).sort((a, b) => b.length - a.length)[0] ?? tool;
};
/** The one column a trend, a rank or a share can go by, when there is no other. With two it is not for us to say. */
const onlyBy = (ask, sheet) => {
  const role = { trend: "time", rank: "name", share: "name" }[ask.want];
  const could = role ? (sheet?.columns ?? []).filter((c) => c.role === role) : [];
  return ask.by === undefined && could.length === 1 ? { by: could[0].key } : {};
};
/** "of" left out counts the rows, as the description says, also for the parts of a total. */
const counted = (ask) => (ask.want === "share" && ask.of === undefined && typeof ask.by === "string" ? { of: ask.by, how: "count" } : {});
const TOLD = 24;
/**
 * What is drawn, for the assistant to speak from. Without it, it has seen that figures exist and not what they are, and it
 * was seen to make them up. Reading them costs it little. It still writes none of them for the drawing.
 */
const drawn = (message) => {
  const { items, rows, value } = message?.data ?? {};
  const list = items ?? rows;
  if (!Array.isArray(list)) return value === undefined ? "" : `\nFigure shown: ${JSON.stringify(value)}`;
  const more = list.length - TOLD;
  return `\nAll that is shown, exactly:\n${list.slice(0, TOLD).map((x) => JSON.stringify(x)).join("\n")}${more > 0 ? `\nand ${more} more, which you have not been told. Do not state figures for them.` : ""}`;
};

export function createShow({ today = () => new Date().toISOString().slice(0, 10) } = {}) {
  let calls = [];
  let count = 0;
  /** One for each call that was shown from. */
  const desks = new Map();

  const keep = (tool, args, result) => {
    calls.push({ n: ++count, tool, args: args ?? {}, result, size: JSON.stringify(result).length });
    while (calls.length > MOST_CALLS || (calls.length > 1 && calls.reduce((n, c) => n + c.size, 0) > MOST_CHARS)) {
      const [gone] = calls.splice(0, 1);
      desks.delete(gone.n);
    }
  };

  /** The call that is meant, or why it cannot be said. Never the latest on a guess: it may be another region's. */
  const find = ({ tool: asked, with: args, call }) => {
    const tool = bareName(asked, [...new Set(calls.map((c) => c.tool))]);
    const of = calls.filter((c) => c.tool === tool);
    if (!of.length) {
      const names = [...new Set(calls.map((c) => c.tool))];
      return names.length ? `No result of "${tool}" is here. There are results of: ${names.join(", ")}.` : "No tool here has been called yet. Call the one that has the data first.";
    }
    const meant = of.filter((c) => (call === undefined || c.n === call) && (!args || Object.entries(args).every(([k, v]) => same(c.args[k], v))));
    const list = (from) => from.map((c) => `${c.n}: ${short(c.args)}${c.failed ? " (failed)" : ""}`).join("\n");
    if (!meant.length) return `"${tool}" was not called like that. Its calls, by number:\n${list(of)}`;
    // The same call with the same result, twice, is one result.
    const first = meant.at(-1);
    if (meant.every((c) => same(c.args, first.args) && same(c.result, first.result))) return first;
    return `"${tool}" was called more than once. Say which with "call":\n${list(meant)}`;
  };

  const show = (input = {}) => {
    const at = find(input);
    if (typeof at === "string") return say(at, true);
    if (at.result?.isError) return say(`That call of "${at.tool}" failed, so there is nothing to show.`, true);
    const data = dataOf(at.result);
    if (data === undefined) return say(`"${at.tool}" gave words and no data, so there is nothing to draw. Answer in words.`, true);
    const from = { tool: at.tool, args: at.args };
    if (!input.ask || !Object.keys(input.ask).length) {
      const fields = Array.isArray(input.fields) ? input.fields.filter((f) => typeof f === "string") : [];
      const missing = unknown(data, fields);
      if (missing.length) return say(`Not shown yet. No list has ${missing.map((f) => JSON.stringify(f)).join(", ")}. ${lists(spread(data)).map(([path, rows]) => `${path || "The list"} has: ${fieldsOf(rows).join(", ")}.`).join(" ") || "There is no list in that result."} Put that right and call it again.`, true);
      if (!inspectResult(pick(data, fields)).draws.length) return say(`There is nothing in that result of "${at.tool}" to draw. Answer in words.`, true);
      return { ...say(`The person now sees ${fields.length ? `the rows of ${at.tool} with ${fields.join(", ")}` : `all of that result of ${at.tool}`}. Do not write it out again.`), _meta: { [FOR_VIEW]: { kind: "result", data, from, ...(fields.length ? { fields } : {}) } } };
    }
    const rows = spread(data);
    const sheets = sheetsOf(rows, { input: at.args, today: today() });
    if (!sheets.sheets.length) return say(`That result of "${at.tool}" has no rows to work with. Call this without "ask" to show it as it is.`, true);
    if (!desks.has(at.n)) {
      // An ask is held against the data and not against the question. What was asked comes here in the assistant's words, and
      // "the top five" or "no drafts" may be its good sense. The person sees each of those above the answer and can undo it.
      const desk = createDesk({ today: today() });
      const { value } = desk.shows("data")({ toolCallId: String(at.n), input: at.args, output: rows });
      desks.set(at.n, { desk, holds: value.slice(value.indexOf("\n\n") + 2).replaceAll('"/data', '"') });
    }
    const { desk, holds } = desks.get(at.n);
    // With one list there is no doubt which is meant. Else its path, as the result has it.
    const named = [input.ask.over, input.over].find((x) => typeof x === "string");
    const over = named !== undefined ? `/${named.replace(/^\//, "")}` : sheets.sheets.length === 1 ? sheets.sheets[0].path : undefined;
    const sheet = sheets.sheets.find((s) => s.path === over);
    const answer = desk.tool.execute({ ...input.ask, ...onlyBy(input.ask, sheet), ...counted({ ...input.ask, ...onlyBy(input.ask, sheet) }), ...(over === undefined ? {} : { over: `/data${over === "/" ? "" : over}` }) });
    if ("problems" in answer) {
      const told = answer.problems.join(" ").replaceAll('"/data', '"');
      return say(`Not shown yet. ${told} Put that right and call it again.\n\nThe data:\n${holds}`, true);
    }
    if (!answer.ok && !answer.next) return say(`Not shown. ${answer.text}`, true);
    return { ...say(answer.ok ? `The person now sees this, and can change it: ${answer.text}${answer.notes?.length ? ` Not used: ${answer.notes.join(" ")}` : ""}${drawn(answer.message)}` : `The person has been asked: ${answer.text}`), _meta: { [FOR_VIEW]: { kind: "answer", answer, data, from } } };
  };
  return { keep, show };
}
