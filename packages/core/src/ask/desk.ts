/**
 * Asks inside a chat that already has tools. The app's own model calls a tool as it always did, but is shown what the
 * result holds instead of its rows, and answers by calling one more tool with an ask. No second model, no row in a
 * prompt, and no figure that a model wrote.
 *
 * Made for the AI SDK's `tool()`, and with nothing of it in here: a tool is a description, a schema and two functions.
 * Make one desk for each request. It fills itself as the conversation is turned into messages for the model.
 */
import { checkAsk, sayProblem, sayStop, type AskProblem } from "./check.js";
import type { Ask, Stop } from "./ask.js";
import { isEdit } from "./edit.js";
import { ASK_RULES, describeSheets, FOLLOW_RULES } from "./rules.js";
import { sheetsOf, type Sheets } from "./sheet.js";
import type { Source } from "./sql.js";
import type { Choice } from "./choices.js";
import type { Part, Step } from "./steps.js";
import { choiceOf, followAsk, goOn, heldTurn, stopIn, weigh, type TalkOptions, type Turn, type TurnMessage } from "./talk.js";

export interface DeskOptions extends Omit<TalkOptions, "say" | "tries"> {
  /** The conversation, as `useChat` sends it. An ask is held against what the person asked in it. */
  readonly messages?: readonly { readonly role: string; readonly parts?: readonly unknown[] }[];
  /** The questions themselves, the newest last, where a chat keeps no such messages. */
  readonly questions?: readonly string[];
  /** Tables in a database, opened for the person who asks. They need no lookup: tell the model of them with `desk.about`. */
  readonly tables?: readonly Source[];
}
/** What the tool gives back. It is data, so it travels in a message and can be kept. */
export type DeskAnswer =
  | { readonly ok: true; readonly question: string; readonly ask: Ask; /** The call whose result it was worked out from. */ readonly source: string; readonly message: TurnMessage; readonly text: string; /** The day it was asked, so it reads the same wherever it is drawn. */ readonly today?: string; /** What the lookup was called with: it says which rows were never here. */ readonly input?: unknown; /** What the person changed it to since, if your app keeps that. The model is told, and the answer opens on it. */ readonly now?: Ask; /** Worked out where the data is kept: what narrows it and where to go next. A press goes back there. */ readonly kept?: { readonly choices?: readonly Choice[]; readonly parts: readonly Part[]; readonly next: readonly Step[] }; /** What the question said and the answer does not hold to. */ readonly notes?: readonly string[] }
  | { readonly ok: false; readonly question: string; readonly message: TurnMessage; readonly text: string }
  /** A word that can mean more than one thing: `next` has an ask for each, and the person picks. */
  | { readonly ok: false; readonly question: string; readonly message: TurnMessage; readonly text: string; readonly next: readonly Step[]; readonly source: string; readonly today?: string; readonly input?: unknown; readonly now?: Ask; /** The rows are in a database, so a press goes back there. */ readonly held?: true }
  /** Not shown: the model is told what was wrong, and asks again. */
  | { readonly ok: false; readonly question: string; readonly problems: readonly string[] };

interface Shown {
  readonly name: string;
  readonly result: unknown;
  readonly input: unknown;
  readonly sheets: Sheets;
  readonly source?: Source;
}
type Told = { readonly type: "text"; readonly value: string };

type Run = { readonly steps: readonly { readonly toolResults: readonly unknown[] }[] };
const outputOf = (r: unknown) => { const out = (r as { output?: Partial<DeskAnswer> }).output; return out && typeof out === "object" && "question" in out ? out : undefined; };

export interface Desk<Answer = DeskAnswer> {
  /** What the tables hold, for the model's instructions. Empty without tables. */
  readonly about: string;
  /** For a tool that looks something up: `toModelOutput: desk.shows("orders")`. The model sees its fields, and not its rows. */
  shows(name: string): (call: { readonly toolCallId: string; /** What the tool was called with. The AI SDK passes it. */ readonly input?: unknown; readonly output: unknown }) => Told;
  /** The tool that answers: `tool({ ...desk.tool, inputSchema: jsonSchema(desk.tool.inputSchema) })`. */
  readonly tool: {
    readonly description: string;
    readonly inputSchema: { readonly type: "object"; readonly [key: string]: unknown };
    readonly execute: (ask: unknown) => Answer;
    readonly toModelOutput: (call: { readonly output: DeskAnswer }) => Told;
  };
  /** Whether a step ended in an answer, so nothing is left to say: `stopWhen: [desk.done, isStepCount(6)]`. */
  readonly done: (run: Run) => boolean;
  /** An ask that was sent back has to be put right, and not met with silence: `prepareStep: desk.again`. */
  readonly again: (run: Run) => { readonly toolChoice?: "required" };
}

const limits = { above: { type: "number" }, below: { type: "number" }, atLeast: { type: "number" }, atMost: { type: "number" } } as const;
const two = { type: "array", items: { type: "string" }, minItems: 2, maxItems: 2 } as const;
const day = { type: "string", description: "YYYY-MM-DD" } as const;
const SPAN = { type: "object", properties: { from: day, to: day }, required: ["from", "to"] } as const;
const MEETS = { is: { type: "array", items: {} }, not: { type: "array", items: {} }, ...limits, during: SPAN, outside: SPAN, than: { type: "object", properties: { field: { type: "string" }, is: { type: "string", enum: ["more", "less", "same"] } } } } as const;
const FIGURE = { anyOf: [{ type: "string" }, { type: "object", properties: { minus: two, plus: two, times: two, over: two, met: { type: "array", items: { type: "object", properties: { field: { type: "string" }, ...MEETS }, required: ["field"] } } } }], description: "A field, or one of minus, plus, times and over with two fields, or met with conditions" } as const;
const END = { type: "object", properties: { key: { type: "string" }, from: day, to: day, on: { type: "string" } }, description: "Only for change: a field, or a stretch of time" } as const;
/** The shape of an ask. Loose, so any provider takes it: what is wrong with an ask is said better than a schema says it. */
export const ASK_SCHEMA = {
  type: "object",
  properties: {
    over: { type: "string", description: "Path of the list, as given" },
    want: { type: "string", enum: ["value", "rank", "change", "share", "trend", "rows"] },
    of: FIGURE,
    how: { type: "string", enum: ["sum", "avg", "median", "min", "max", "count", "distinct"] },
    called: { type: "string" },
    figure: { type: "string", description: "A defined word for a figure, in place of of and how. Only when words are defined" },
    terms: { type: "array", items: { type: "string" }, description: "Defined words that say which rows count" },
    beside: { type: "string", description: "A second defined word, shown next to the first" },
    by: { type: "string" },
    grain: { type: "string", enum: ["day", "week", "month", "quarter", "year", "weekday"] },
    split: { type: "string", description: "Only for trend: a line for each value of this field" },
    where: { type: "array", items: { type: "object", properties: { field: FIGURE, ...MEETS }, required: ["field"] } },
    having: { type: "array", items: { type: "object", properties: { on: { type: "string", enum: ["value", "change", "percent", "count", "before"] }, ...limits }, required: ["on"] } },
    from: END,
    to: END,
    rankBy: { type: "string", enum: ["percent"] },
    order: { type: "string", enum: ["desc", "asc"] },
    top: { type: "integer" },
    tally: { type: ["boolean", "string"], enum: [true, false, "average"] },
    among: { type: "object" },
    keep: { type: "boolean", description: "Change the last answer: only what is different is written" },
    drop: { type: "array", items: { type: "string" }, description: "With keep: fields to stop narrowing by, or parts of the ask to take away" },
    stop: { type: "string", enum: ["missing", "ambiguous"] },
    what: { type: "string" },
    about: { type: "string" },
    readings: { type: "array", items: { type: "string" } },
  },
} as const;

const described = (): string => `Answers a question about data that another tool has looked up, and shows the answer to the person as words and an interface. Call it once for each question, after the data is there.\n\n${ASK_RULES.replace("Answer with the JSON alone.", "The object is what you call this with.")}\n\n${FOLLOW_RULES.replace(/^What was asked[^.]*\. /, "A question may lean on the answer before it. ")}`;
/** A model that is asked over and over whether it is sure stops answering. */
const MOST_DOUBTS = 2;
const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

export function createDesk(options: DeskOptions & { readonly tables: readonly Source[] }): Desk<Promise<DeskAnswer>>;
export function createDesk(options?: Omit<DeskOptions, "tables">): Desk;
export function createDesk({ messages = [], questions = messages.filter((m) => m.role === "user").map((m) => textOf({ parts: m.parts ?? [] })), tables = [], ...options }: DeskOptions = {}): Desk<DeskAnswer | Promise<DeskAnswer>> {
  const shown = new Map<string, Shown & { readonly id: string }>();
  const question = questions.at(-1) ?? "";
  /** Asks sent back once to be meant again. */
  const doubted = new Set<string>();
  /** Meanings the person picked, the newest first. */
  const picked: string[] = [];
  /** The ask of the answer the person is looking at, and the call it was worked out from. */
  let last: { readonly ask: Ask; readonly source: string } | undefined;

  for (const source of tables) {
    const name = source.sheets.sheets[0]!.path.slice(1);
    shown.set(name, { id: name, name, result: undefined, input: undefined, source, sheets: { ...source.sheets, sheets: source.sheets.sheets.map((s) => ({ ...s, path: "" })) } });
  }

  const answer = (said: unknown): DeskAnswer | Promise<DeskAnswer> => {
    const stop = stopIn(said);
    const on = stop && !doubted.has("go on") ? goOn(stop, question, [...shown.values()].flatMap((s) => s.sheets.sheets)) : undefined;
    if (on) {
      doubted.add("go on");
      return { ok: false, question, problems: [on] };
    }
    if (stop) {
      const turn = heldTurn("answer-1", question, stop, undefined, sayStop(stop));
      return { ok: false, question, message: turn.message, text: textOf(turn.message) };
    }
    const wanted = said as { over?: unknown; among?: { over?: unknown } } | undefined;
    const path = typeof wanted?.over === "string" ? wanted.over : "";
    const at = [...shown.values()].find((s) => path === `/${s.name}` || path.startsWith(`/${s.name}/`)) ?? (isEdit(said) && last ? [...shown.values()].find((s) => s.id === last!.source) : undefined) ?? (shown.size === 1 ? [...shown.values()][0] : undefined);
    if (!at) return { ok: false, question, problems: [shown.size ? `"over" starts with one of: ${[...shown.keys()].map((n) => `"/${n}"`).join(", ")}.` : "No data has been looked up yet. Call the tool that has it first."] };
    const inside = (p: unknown) => (typeof p === "string" && (p === `/${at.name}` || p.startsWith(`/${at.name}/`)) ? p.slice(at.name.length + 1) : p);
    const ask = { ...wanted, ...(path || !isEdit(said) ? { over: inside(path) } : {}), ...(wanted?.among ? { among: { ...wanted.among, over: inside(wanted.among.over) } } : {}) };
    const checked = checkAsk(ask, at.sheets, question || undefined, { ...options, earlier: questions.slice(0, -1), picked, ...(last && last.source === at.id ? { last: last.ask } : {}) });
    /** Left to the person, each way a press away. */
    const leave = (choice: readonly [Stop, readonly Step[]], more: string): DeskAnswer => {
      const turn = heldTurn("answer-1", question, ...choice, [sayStop(choice[0]), more].filter(Boolean).join(" "));
      const next = choice[1].map((s) => (at.source ? { ...s, ask: { ...s.ask, over: `/${at.name}` } } : s));
      return { ok: false, question, message: turn.message, text: textOf(turn.message), source: at.id, next, ...(at.source ? { held: true as const } : {}), ...(options.today ? { today: options.today } : {}), ...(at.input === undefined ? {} : { input: at.input }) };
    };
    const choice = checked.ok ? undefined : choiceOf(checked);
    const asked = choice && JSON.stringify(choice[1]);
    if (asked && !checked.ok && checked.doubts && !doubted.has(asked) && [...doubted].filter((d) => d !== "go on").length < MOST_DOUBTS) {
      doubted.add(asked);
      return { ok: false, question, problems: checked.doubts };
    }
    if (choice) return at.source ? at.source.weigh(choice[1]).then((more) => leave(choice, more)) : leave(choice, weigh(choice[1], at.sheets));
    if (!checked.ok) return { ok: false, question, problems: checked.problems.map((p: AskProblem) => sayProblem(p)) };
    const meant = JSON.stringify(checked.ask);
    if (checked.doubts.length && !doubted.has(meant) && [...doubted].filter((d) => d !== "go on").length < MOST_DOUBTS) {
      doubted.add(meant);
      return { ok: false, question, problems: checked.doubts };
    }
    if (checked.unused) return leave(checked.unused, "");
    if (at.source) return at.source.answer(question, { ...checked.ask, over: `/${at.name}` }, checked.notes);
    const turn = followAsk("answer-1", question, checked.ask, at.sheets, checked.notes);
    return turn.ok ? { ok: true, question, ask: turn.ask, source: at.id, message: turn.message, text: textOf(turn.message), ...(checked.notes.length ? { notes: checked.notes } : {}), ...(options.today ? { today: options.today } : {}), ...(at.input === undefined ? {} : { input: at.input }) } : { ok: false, question, message: turn.message, text: textOf(turn.message) };
  };

  const told = (a: Exclude<DeskAnswer, { problems: readonly string[] }>): string => {
    if (!("source" in a)) return `The person has been told: ${a.text}`;
    const ask = a.now ?? (a.ok ? a.ask : undefined);
    if (!ask) return `The person has been told: ${a.text} They can press one of these, or say which.`;
    last = { ask, source: a.source };
    const reading = a.ok || ask.beside ? undefined : a.next.find((s) => s.reading !== undefined && (s.reading === ask.figure || ask.terms?.includes(s.reading)))?.reading;
    if (reading) picked.unshift(reading);
    // Under the path the model knows it by, so it can be written again as it is.
    const from = [...shown.values()].find((s) => s.id === a.source);
    const whole = (ask: Ask): string => JSON.stringify(from && !from.source ? { ...ask, over: `/${from.name}${ask.over}`, ...(ask.among ? { among: { ...ask.among, over: `/${from.name}${ask.among.over}` } } : {}) } : ask);
    return a.now ? `The person was shown an answer, changed it, and is looking at the one to this ask: ${whole(a.now)}. The next question may lean on that.` : `The person has been shown this, with its interface: ${a.text} The ask was ${whole(ask)}.`;
  };

  return {
    about: tables.length ? `These tables can be asked now, with the tool that takes an ask. Nothing has to be looked up first.\n\n${tables.map((t) => describeSheets(t.sheets)).join("\n\n")}${options.today ? `\n\nToday is ${options.today}.` : ""}` : "",
    shows: (name) => ({ toolCallId, input, output }) => {
      const known = [...shown.values()].find((s) => s.id === toolCallId || (s.name.replace(/_\d+$/, "") === name && same(s.result, output) && same(s.input, input)));
      let at = known;
      if (!at) {
        let key = name;
        for (let n = 2; shown.has(key); n++) key = `${name}_${n}`;
        at = { id: toolCallId, name: key, result: output, input, sheets: sheetsOf(output, { ...options, input }) };
        shown.set(key, at);
      }
      const { sheets, facts } = at.sheets;
      if (!sheets.length) return { type: "text", value: JSON.stringify(output) ?? "Nothing." };
      const prefix = `/${at.name}`;
      return { type: "text", value: `The data is here. You see what it holds, and not its rows. Answer from it with the tool that takes an ask.\n\n${describeSheets({ sheets: sheets.map((s) => ({ ...s, path: `${prefix}${s.path}` })), facts })}${sheets[0]!.scope ? `\n\nIt was looked up for ${sheets[0]!.scope.map((x) => `${x.label}: ${x.value}`).join(", ")}. Rows outside of that are not here: when a question needs them, call the tool that looks it up again.` : ""}${options.today ? `\n\nToday is ${options.today}.` : ""}` };
    },
    tool: {
      description: described(),
      inputSchema: ASK_SCHEMA,
      execute: answer,
      toModelOutput: ({ output }) => ({ type: "text", value: "problems" in output ? `Not shown yet. ${output.problems.join(" ")} Call it again with that put right.` : told(output) }),
    },
    done: ({ steps }) => (steps.at(-1)?.toolResults ?? []).some((r) => { const out = outputOf(r); return !!out && "message" in out; }),
    again: ({ steps }) => { const results = steps.at(-1)?.toolResults ?? []; return results.some((r) => { const out = outputOf(r); return !!out && "problems" in out; }) ? { toolChoice: "required" } : {}; },
  };
}
const textOf = (m: { readonly parts: readonly unknown[] }): string => (m.parts as readonly { type?: unknown; text?: string }[]).map((p) => (p.type === "text" ? p.text : "")).join("");

/** What a call gave back, from the messages a chat keeps: the rows that a `DeskAnswer` was worked out from. */
export function resultOf(messages: readonly { readonly parts?: readonly unknown[] }[], toolCallId: string): unknown {
  for (const m of messages) for (const p of (m.parts ?? []) as readonly { readonly toolCallId?: unknown; readonly output?: unknown }[]) if (p.toolCallId === toolCallId) return p.output;
  return undefined;
}

/** The desk's answer in a part of a message, whatever its tool is called. */
export const answerIn = (part: unknown): DeskAnswer | undefined => {
  const out = (part as { readonly output?: Partial<DeskAnswer> } | undefined)?.output;
  return out && typeof out === "object" && typeof out.ok === "boolean" && "question" in out && ("message" in out || "problems" in out) ? (out as DeskAnswer) : undefined;
};
/** The messages, with what an answer was changed to on the page: the next question is about that. */
export const keepAsk = <M extends { readonly parts: readonly unknown[] }>(messages: readonly M[], part: unknown, now: Ask): M[] => {
  const id = (part as { readonly toolCallId?: unknown }).toolCallId;
  return messages.map((m) => (m.parts.some((p) => (p as typeof part & { toolCallId?: unknown }).toolCallId === id) ? { ...m, parts: m.parts.map((p) => ((p as { toolCallId?: unknown }).toolCallId === id ? { ...(p as object), output: { ...answerIn(p), now } } : p)) } : m));
};
/** Whether a reply ended with an ask that could not be put right, so that there is nothing to see. */
export const cameToNothing = (messages: readonly { readonly parts: readonly unknown[] }[], part: unknown, status: string | undefined): boolean =>
  (status === undefined || status === "ready") && messages.at(-1)?.parts.at(-1) === part && "problems" in (answerIn(part) ?? {});

/** An answer that is on the page: what it shows now, and the ones it showed before. Both renderers draw this. */
export interface OpenAnswer {
  readonly turn: OpenTurn;
  /** Shows what a part or a step leads to, in its place. It takes a moment when the data is kept elsewhere. */
  go(to: Part | Step): OpenAnswer | Promise<OpenAnswer>;
  /** What the person changed it to before this page was opened, and has to be asked for again. */
  readonly later?: Step;
  /** The one shown before, if there is one. */
  readonly back?: OpenAnswer;
}
/** What a renderer needs of an answer. */
export type OpenTurn = { readonly question: string; readonly message: TurnMessage } & ({ readonly ok: true; readonly ask: Ask; readonly choices?: readonly Choice[]; readonly parts: readonly Part[]; readonly next: readonly Step[] } | { readonly ok: false; readonly next?: readonly Step[] });
/** Asks where the data is kept, for an answer that was worked out there. Your server gives back what `source.answer` gave it. */
export type LoadAnswer = (question: string, ask: Ask) => Promise<DeskAnswer>;
/** The same for as long as it is the same answer, whatever it was changed to since. */
export const keyOf = (answer: DeskAnswer | Turn): string => JSON.stringify("ask" in answer ? [answer.question, answer.ask, "source" in answer ? answer.source : answer.id] : [answer.question, "message" in answer ? answer.message : answer.problems]);

/** Opens an answer beside the data it came from, so its parts can be taken away and its steps followed with no model. */
export function openAnswer(answer: DeskAnswer | Turn, data: unknown, options: Omit<TalkOptions, "say" | "tries"> = {}, load?: LoadAnswer): OpenAnswer | undefined {
  if (!("message" in answer)) return undefined;
  const next = "next" in answer ? answer.next : undefined;
  if (!answer.ok && !next) {
    const turn = ("stop" in answer ? answer : { id: answer.message.id, question: answer.question, message: answer.message, ok: false, stop: { stop: "missing", what: "" } }) as Turn;
    const still: OpenAnswer = { turn, go: () => still };
    return still;
  }
  if (("kept" in answer && answer.kept) || ("held" in answer && answer.held)) {
    // Without a way back to the data there is nothing to press.
    const shown = (a: DeskAnswer): OpenTurn => (a.ok ? { ok: true, question: a.question, message: a.message, ask: a.ask, choices: load ? (a.kept?.choices ?? []) : [], parts: load ? (a.kept?.parts ?? []) : [], next: load ? (a.kept?.next ?? []) : [] } : { ok: false, question: a.question, message: "message" in a ? a.message : heldTurn("answer", a.question, { stop: "not-read", problems: [] }).message, ...("next" in a && load ? { next: a.next } : {}) });
    const from = (turn: OpenTurn, back?: OpenAnswer): OpenAnswer => {
      const open: OpenAnswer = { turn, ...(back ? { back } : {}), go: async (to) => (load ? from(shown(await load(answer.question, "without" in to ? to.without : to.ask)), open) : open) };
      return open;
    };
    return { ...from(shown(answer)), ...(answer.now && load ? { later: { text: "", ask: answer.now } } : {}) };
  }
  const sheets = sheetsOf(data, { ...("today" in answer && answer.today ? { today: answer.today } : {}), ...("input" in answer ? { input: answer.input } : {}), ...options });
  let n = 0;
  const follow = (ask: Ask): Turn => followAsk(`answer-${++n}`, answer.question, ask, sheets);
  const at = (turn: OpenTurn, back?: OpenAnswer): OpenAnswer => {
    const open: OpenAnswer = { turn, ...(back ? { back } : {}), go: (to) => at(follow("without" in to ? to.without : to.ask), open) };
    return open;
  };
  const first = at(answer.ok ? followAsk(`answer-${++n}`, answer.question, answer.ask, sheets, answer.notes) : { ok: false, question: answer.question, message: answer.message, ...(next ? { next } : {}) });
  return "now" in answer && answer.now ? at(follow(answer.now), first) : first;
}
