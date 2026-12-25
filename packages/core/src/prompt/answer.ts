/**
 * One question, asked of any model, and back as a plan that passed every check. A plan that breaks a rule is sent
 * back once. One that breaks none is read by a second reader, which did not write it: it may object, and the
 * writer then changes the plan or stands by it. The reader can ask for a change and nothing more. It cannot pass a
 * plan the checks refuse, and when it fails or is late, the plan that passed is the answer.
 */
import type { Surface } from "../index.js";
import { readPlan, retryFor } from "./prompt.js";

/** What is used of the platform's AbortSignal. Named here, because the core assumes no browser's types. */
interface Late {
  readonly aborted: boolean;
  readonly reason: unknown;
  addEventListener(type: "abort", then: () => void, options: { readonly once: true }): void;
}
/** The platform's own type wherever the app has one, so it can go straight to `fetch`. */
type Page = typeof globalThis;
// As an app's own types have it, so it can be given to `fetch`. A Worker's types name it only there.
type Abort = Page extends { AbortSignal: { prototype: infer T } } ? T : Page extends { fetch(at: string, init?: infer I): unknown } ? (NonNullable<I> extends { signal?: infer T } ? NonNullable<T> : Late) : Late;

export const READER = `You read an answer before it reaches the person who asked. You did not write it. It is a plan for a page: the app fills in every figure later, so you see pointers and pipes where the reader will see numbers. A pipe's steps run in order, and its result is correct.

It has already passed checks of its form: its paths, fields, units and filters are valid. Say only whether, once filled in, it would answer the question truthfully and in full.

A fault is one of these:
- "other": it answers a different question from the one asked.
- "part": the question asks for two or more things, or a comparison, and one of them is not on the page.
- "claim": a title, a label or the text says something that the filter, sort or fields behind it do not make true.
- "sum": the figure is not worked out the way the question means, such as an average of averages, or a count where an amount was asked for.
- "left": the question asks for one figure, and the page shows only the rows it would have to be worked out from.
- "silent": a filter or a limit leaves out rows the question is about, and no title, label or text says which are counted.
- "period": it covers other dates than the question asks about, and does not say so.
- "gives-up": it says that something cannot be answered, and a pipe or component could answer it from this data.

These are not faults: a choice of chart or wording you would have made otherwise, more detail you would have liked, that figures are not written in the text, and that the data holds no more than it does.

Most answers have no fault. Name one only if you can say exactly what the reader would be told wrongly or not told.

Reply with one JSON object and nothing around it:
{ "wanted": "what a full answer has to show, in a few words", "shown": "what this page will show, in a few words", "faults": [{ "kind": "part", "fault": "one sentence" }] }
"faults" is an empty list when there are none.`;

const KINDS: readonly unknown[] = ["other", "part", "claim", "sum", "left", "silent", "period", "gives-up"];
const objectIn = (reply: string): unknown => JSON.parse(reply.slice(reply.indexOf("{"), reply.lastIndexOf("}") + 1));

/** The faults in a reader's reply, three at most. A reply that cannot be read has none: it changes nothing. */
export function faultsIn(reply: string): string[] {
  try {
    const { faults } = objectIn(reply) as { faults: readonly ({ readonly kind?: unknown; readonly fault?: unknown } | null)[] };
    return faults.flatMap((f) => (KINDS.includes(f?.kind) && typeof f?.fault === "string" ? [f.fault.replace(/\s+/g, " ").slice(0, 300)] : [])).slice(0, 3);
  } catch {
    return [];
  }
}

/** Puts a reader's faults to the writer, which may stand by its answer. */
export const objectionFor = (faults: readonly string[]): string => `That answer can be shown. A second reader, who may be mistaken, says:\n${faults.map((f) => `- ${f}`).join("\n")}\n\nIf they are right, send the whole JSON object again with this put right. If they are not, send the same object again, unchanged.`;

/** Your model call. `turns` are yours and the model's by turns, yours first. Throw when there is no reply. */
export type Say = (rules: string, turns: readonly string[], signal: Abort) => Promise<string>;

export interface AnswerOptions {
  /** From `promptFor`. */
  readonly rules: string;
  /** From `questionFor`. */
  readonly question: string;
  /** What is wrong with a surface: `checkPlan`, with your catalog, data and policy. */
  readonly check: (surface: Surface) => readonly string[];
  /** Who reads the answer before it is shown. Left out, the same model does. `false` for no second reader, which saves a call. */
  readonly reader?: Say | false;
  /** Milliseconds for all of it, 45,000 when left out. */
  readonly within?: number;
  readonly surfaceId?: string;
}

/** One reply, whole, and what was found in it. Keep these to see later what your model gets wrong. */
export interface AnswerStep {
  readonly by: "writer" | "reader";
  readonly reply: string;
  readonly found: readonly string[];
}

export type Answered = (
  | {
      readonly ok: true;
      readonly text: string | undefined;
      readonly surface: Surface | undefined;
      /** What came of the second reading. "kept": it objected, and the answer stayed as it was. "none": there was no reading. */
      readonly reading: "agreed" | "changed" | "kept" | "none";
    }
  | { readonly ok: false; readonly problems: readonly string[] }
) & { readonly steps: readonly AnswerStep[] };

/** Rejects when `say` does before there is an answer that passed. After that, no failure takes the answer away. */
export async function answerWith(say: Say, { rules, question, check, reader = say, within = 45_000, surfaceId }: AnswerOptions): Promise<Answered> {
  const signal = (globalThis as unknown as { readonly AbortSignal: { timeout(ms: number): Abort & Late } }).AbortSignal.timeout(within);
  const late = new Promise<never>((_, reject) => signal.addEventListener("abort", () => reject(signal.reason as Error), { once: true }));
  late.catch(() => {});
  const ask = (who: Say, told: string, turns: readonly string[]) => Promise.race([who(told, turns, signal), late]);
  const steps: AnswerStep[] = [];
  const write = async (turns: readonly string[]) => {
    const reply = await ask(say, rules, turns);
    const plan = readPlan(reply, surfaceId);
    const found = !plan.ok ? [plan.problem] : plan.surface ? check(plan.surface) : [];
    steps.push({ by: "writer", reply, found });
    return { reply, plan, found };
  };

  let turns = [question];
  let last = await write(turns);
  if (last.found.length > 0) {
    turns = [...turns, last.reply || "{}", retryFor(last.found)];
    last = await write(turns);
  }
  const { plan, reply } = last;
  if (!plan.ok || last.found.length > 0) return { ok: false, problems: last.found, steps };
  const first = { ok: true, text: plan.text, surface: plan.surface, steps } as const;
  if (!reader) return { ...first, reading: "none" };

  try {
    const { show } = objectIn(reply) as { show?: unknown };
    const said = await ask(reader, `${READER}\n\n# The rules it was written by\n${rules}`, [`${question}\n\n# The answer to read\n${JSON.stringify({ text: plan.text, show })}`]);
    const faults = faultsIn(said);
    steps.push({ by: "reader", reply: said, found: faults });
    if (faults.length === 0) return { ...first, reading: "agreed" };
    const next = await write([...turns, reply, objectionFor(faults)]);
    if (!next.plan.ok || next.found.length > 0 || JSON.stringify(next.plan) === JSON.stringify(plan)) return { ...first, reading: "kept" };
    return { ...first, text: next.plan.text, surface: next.plan.surface, reading: "changed" };
  } catch {
    // An objection nobody answered leaves the answer as it was.
    return { ...first, reading: steps.at(-1)?.by === "reader" ? "kept" : "none" };
  }
}
