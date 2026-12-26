/**
 * A conversation about one result. A model says what each question means, as a small ask; the figures, the words and
 * the interface are worked out here. Every answer stands on its own, so nothing said once narrows a later one unseen.
 */
import type { ReadOptions } from "../compose/read.js";
import type { JsonValue } from "../protocol/types.js";
import type { NormalizedMessageInput } from "../stream/message.js";
import type { Ask, Stop } from "./ask.js";
import { checkAsk, readAsk, sayNone, sayProblem, sayStop, type AskProblem, type Checked } from "./check.js";
import { drawAnswer } from "./draw.js";
import { isNot, type MentionOptions } from "./read.js";
import { ASK_RULES, askPrompt } from "./rules.js";
import { run, type Found, type Result } from "./run.js";
import { sheetsOf, type Measures, type Sheet, type Sheets } from "./sheet.js";
import { otherOf, sayChoice, whole } from "./beside.js";
import { sayMeant } from "./say.js";
import { asksOf, type Line } from "./split.js";
import { termsIn, type Terms } from "./terms.js";
import { choicesOfAsk, type Choice } from "./choices.js";
import { firstSteps, nextSteps, partsOfAsk, type Part, type Step } from "./steps.js";

export interface TalkOptions extends MentionOptions, ReadOptions {
  readonly measures?: Measures;
  /** What your team means by its own words: `{ "net sales": { of: { minus: ["paid", "refund"] } } }`. A question that has one is not answered without it. */
  readonly terms?: Terms;
  /** Sends words to your model and gives back what it wrote. `rules` is the same for every question, so it can be cached. */
  readonly say?: (prompt: { readonly rules: string; readonly prompt: string }) => Promise<unknown>;
  /** How often to give it its mistakes back. Default 1. */
  readonly tries?: number;
}
/** As both renderers take one: `<ParergonMessage message={turn.message} />`, `<prg-message [message]="turn.message" />`. */
export type TurnMessage = NormalizedMessageInput;
interface Common {
  readonly id: string;
  readonly question: string;
  readonly message: TurnMessage;
}
export type Turn =
  | (Common & { readonly ok: true; readonly ask: Ask; readonly found: Found; readonly sheet: Sheet; /** What narrows it, each with the ask that leaves it out. */ readonly parts: readonly Part[]; /** What it is a figure of, by what and when, each with the others it could be. */ readonly choices: readonly Choice[]; /** Where to go next. Each has an answer. */ readonly next: readonly Step[]; /** What the question said and the answer does not hold to. It is in the message too. */ readonly notes?: readonly string[] })
  | (Common & { readonly ok: false; readonly stop: Stop | { readonly stop: "not-read"; readonly problems: readonly AskProblem[] }; /** For a word with more than one meaning: an answer for each. */ readonly next?: readonly Step[] });

export interface Talk {
  /** A new list after each answer, and the same one until then. */
  readonly turns: readonly Turn[];
  /** Questions to open with, for a result nobody has asked about yet. Each has an answer. */
  readonly openings: readonly Step[];
  /** Calls back after each answer, and gives back how to stop. For `useSyncExternalStore`, or a signal. */
  subscribe(listener: () => void): () => void;
  /** Asks the model what the question means, checks it, and answers. */
  ask(question: string): Promise<Turn>;
  /** Answers an ask as it is: a step or a part of an earlier answer, or one you wrote. */
  follow(text: string, ask: unknown): Turn;
  /** Says why there is no answer: what is not there, or what can be read in two ways. */
  stop(question: string, why: Stop): Turn;
}

const parse = (v: unknown): unknown => {
  if (typeof v !== "string") return v;
  const [a, b] = [v.indexOf("{"), v.lastIndexOf("}")];
  try {
    return a < 0 ? undefined : JSON.parse(v.slice(a, b + 1));
  } catch {
    return undefined;
  }
};
export const stopIn = (v: unknown): Stop | undefined => {
  const s = v as { stop?: unknown; what?: unknown; about?: unknown; readings?: unknown } | undefined;
  if (s?.stop === "missing") return { stop: "missing", what: typeof s.what === "string" ? s.what.replace(/\s*\([^)]*\)\s*$/, "").replace(/\.$/, "") : "what was asked" };
  if (s?.stop === "ambiguous") return { stop: "ambiguous", about: [s.about].flat().filter((x) => typeof x === "string").join(", ") || "The question", readings: Array.isArray(s.readings) ? s.readings.filter((x): x is string => typeof x === "string") : [] };
  return undefined;
};

/** The model stopped at a word whose meanings are defined. It can go on: the person gets a button for each, or has picked one. */
export function goOn(stop: Stop, question: string, sheets: readonly Sheet[]): string | undefined {
  if (stop.stop !== "ambiguous") return undefined;
  for (const { terms = [] } of sheets) {
    const word = termsIn(question, terms, isNot).said.find((s) => s.term.readings);
    if (word) return `${JSON.stringify(word.term.name)} is a defined word with more than one meaning, and that is no reason to stop: the person chooses between them. Write the whole object with ${JSON.stringify(word.term.readings![0])}.`;
  }
  return undefined;
}

/** A word with more than one meaning: the person is asked, and each meaning is a press away. */
export const choiceOf = (c: Checked & { readonly ok: false }): readonly [Stop, readonly Step[]] | undefined => {
  const p = c.problems.find((x) => x.code === "choose");
  return p && "readings" in p ? [{ stop: "ambiguous", about: p.said, readings: p.readings }, c.next ?? []] : undefined;
};

export function heldTurn(id: string, question: string, stop: (Turn & { ok: false })["stop"], next?: readonly Step[], /** What is said of it, for a stop that is no missing figure. */ text = stop.stop === "not-read" ? "I could not turn that into something this data can answer." : sayNone(stop)): Turn {
  return { id, question, ok: false, stop, ...(next?.length ? { next } : {}), message: { id, parts: [{ type: "text", id: "words", plain: true, text }], data: {} } };
}
/** An ask that was checked, worked out and drawn. */
export function turnOf(id: string, question: string, ask: Ask, sheet: Sheet, found: Result = run(ask, sheet), whole?: Result, notes: readonly string[] = [], /** By what stands beside it. */ other: Result | undefined = sheet.held === undefined && otherOf(ask) ? run(otherOf(ask)!, sheet) : undefined, lines: readonly Line[] | undefined = sheet.held === undefined && ask.split ? asksOf(ask, sheet).map((l) => ({ name: l.name, found: run(l.ask, sheet) })) : undefined): Turn {
  if (!found.ok) return heldTurn(id, question, found);
  const drawn = drawAnswer(ask, sheet, found, "answer", whole, other, lines);
  const choices = choicesOfAsk(ask, sheet);
  return { id, question, ok: true, ask, found, sheet, ...(notes.length ? { notes } : {}), choices, parts: partsOfAsk(ask, sheet).filter((p) => !choices.some((c) => c.part === "when" && c.options[c.now]!.text === p.text)), next: nextSteps(ask, sheet, 4, found), message: { id, parts: [{ type: "text", id: "words", plain: true, text: [drawn.text, ...sayMeant(ask, sheet), ...notes].join(" ") }, ...(drawn.surface ? [{ type: "surface" as const, id: drawn.surface.id, surface: drawn.surface }] : [])], data: drawn.data as { [key: string]: JsonValue } } };
}
/** What each meaning comes to, over rows that are here. */
export const weigh = (next: readonly Step[], sheets: Sheets): string => sayChoice(next.flatMap((s) => { const sheet = s.reading === undefined ? undefined : sheets.sheets.find((x) => x.path === s.ask.over); return sheet ? [{ name: s.reading!, ask: s.ask, found: run(whole(s.ask), sheet) }] : []; }));
/** One ask answered on its own, with no conversation round it. */
export function followAsk(id: string, question: string, ask: unknown, sheets: Sheets, notes?: readonly string[]): Turn {
  const read = readAsk(ask, sheets);
  return read.ok ? turnOf(id, question, read.ask, read.sheet, undefined, undefined, notes) : heldTurn(id, question, { stop: "not-read", problems: read.problems });
}

export function createTalk(result: unknown, options: TalkOptions = {}): Talk {
  const sheets: Sheets = sheetsOf(result, options);
  let turns: readonly Turn[] = [];
  const listeners = new Set<() => void>();
  let openings: readonly Step[] | undefined;
  const picked: string[] = [];
  const add = (make: (id: string) => Turn): Turn => {
    const turn = make(`answer-${turns.length + 1}`);
    turns = [...turns, turn];
    for (const listener of [...listeners]) listener();
    return turn;
  };
  const held = (question: string, stop: (Turn & { ok: false })["stop"], next?: readonly Step[]): Turn => add((id) => heldTurn(id, question, stop, next, stop.stop === "not-read" ? undefined : [sayStop(stop), next ? weigh(next, sheets) : ""].filter(Boolean).join(" ")));
  const settle = (question: string, ask: Ask, sheet: Sheet, notes: readonly string[]): Turn => add((id) => turnOf(id, question, ask, sheet, undefined, undefined, notes));
  return {
    get turns() {
      return turns;
    },
    get openings() {
      return (openings ??= firstSteps(sheets));
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    follow(text, ask) {
      // Whichever choice it was pressed on: the buttons of one stay after another was pressed.
      const reading = turns.flatMap((t) => (t.ok ? [] : (t.next ?? []))).find((s) => s.reading !== undefined && JSON.stringify(s.ask) === JSON.stringify(ask))?.reading;
      if (reading) picked.unshift(reading);
      return add((id) => followAsk(id, text, ask, sheets));
    },
    stop: (question, why) => held(question, why),
    async ask(question) {
      if (!options.say) throw new Error("createTalk needs `say` to read a question. Without a model, use `follow`.");
      const earlier = turns.filter((t): t is Turn & { ok: true } => t.ok).slice(-6);
      const base = askPrompt(question, sheets, { today: options.today, earlier: earlier.map((t) => ({ question: t.question, ask: t.ask, ...(t.found.items ? { names: t.found.items.map((i) => i.name) } : {}) })) });
      let prompt = base;
      let doubted: string | undefined;
      let problems: readonly AskProblem[] = [];
      for (let n = 0; n <= (options.tries ?? 1); n++) {
        const said = parse(await options.say({ rules: ASK_RULES, prompt }));
        const stop = stopIn(said);
        const on = stop && n < (options.tries ?? 1) ? goOn(stop, question, sheets.sheets) : undefined;
        if (on) {
          prompt = `${base}\n\nYou answered ${JSON.stringify(said)}\nWhat is wrong with it: ${on}\nAnswer again.`;
          continue;
        }
        if (stop) return held(question, stop);
        const checked = checkAsk(said, sheets, question, { ...options, earlier: turns.map((t) => t.question), picked, ...(earlier.length ? { last: earlier.at(-1)!.ask } : {}) });
        const meant = checked.ok ? JSON.stringify(checked.ask) : "";
        // With no try left, the narrowing is shown beside the answer, where a person can take it away.
        if (checked.ok && (!checked.doubts.length || meant === doubted || n === (options.tries ?? 1))) return checked.unused ? held(question, ...checked.unused) : settle(question, checked.ask, checked.sheet, checked.notes);
        const choice = checked.ok ? undefined : choiceOf(checked);
        const besides = !checked.ok && choice && n < (options.tries ?? 1) && doubted !== JSON.stringify(choice[1]) ? checked.doubts : undefined;
        if (choice && !besides) return held(question, ...choice);
        doubted = checked.ok ? meant : choice && JSON.stringify(choice[1]);
        problems = checked.ok ? [] : checked.problems;
        prompt = `${base}\n\nYou answered ${JSON.stringify(said)}\nWhat is wrong with it: ${besides ? besides.join(" ") : checked.ok ? checked.doubts.join(" ") : problems.map(sayProblem).join(" ")}\nAnswer again.`;
      }
      return held(question, { stop: "not-read", problems });
    },
  };
}
