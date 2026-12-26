/**
 * The experiment, fixed before anyone takes part and written out in experiments/trials/protocol.md. Change anything here, in
 * the tasks or in a rewrite, and it is another experiment: give it another id, or old and new answers would be added
 * up as if they were one.
 */
import type { Catalog } from "@parergon/react";
import { randomFrom, shuffled, taskOf, type Kind, type Task } from "./tasks.js";
import { rangeFor } from "./range.js";
import { variantsOf, type Variant } from "./variants.js";

export const EXPERIMENT = {
  id: "layouts-pilot-1",
  /** A pilot finds out whether the questions work. Its report says nothing of which layout is better, whatever the figures. */
  stage: "pilot" as "pilot" | "study",
  kinds: ["find", "compare", "trend", "share"] as readonly Kind[],
  /** The one change that is tried: a table in place of the chart. */
  rewrite: "chart-to-table",
  /** Each kind of question once in either layout, in an order drawn at random. Everyone sees both. */
  perSession: 8,
  /** The chance of calling a difference where there is none, shared between all the comparisons. */
  alpha: 0.05,
  power: 0.8,
  /** The smallest gain worth finding, from the share of right answers the plan assumes. */
  base: 0.7,
  gain: 0.1,
  /** An answer that takes longer than this, in seconds, is counted as none. */
  limit: 120,
  /** With less room than this, in pixels, bars lose their names and the trial would be of that. They are all there from 680. */
  width: 720,
  /** More pairs than this left half done, and those who finished are no longer like those who began. */
  leave: 0.05,
} as const;

export const CONTROL = "control";

export interface Assignment {
  readonly order: number;
  readonly task: Task;
  readonly arm: string;
  /** The chance this arm had of being drawn. */
  readonly chance: number;
}

/** Who sees what, settled before the first question is shown. The same person and session always give the same plan. */
export function planSession(person: string, session: number): Assignment[] {
  const random = randomFrom(`${EXPERIMENT.id} ${person} ${session}`);
  const drawn = EXPERIMENT.kinds.flatMap((kind) => shuffled([CONTROL, EXPERIMENT.rewrite], random).map((arm, i) => ({ kind, arm, i })));
  // The figures go with the place in the pair, which was drawn, and so not with the layout.
  return shuffled(drawn, random).map(({ kind, arm, i }, order) => ({ order, arm, task: taskOf(kind, `${EXPERIMENT.id} ${person} ${session} ${i}`), chance: 0.5 }));
}

/** The layout an assignment asks for. It throws rather than show another: a wrong layout would be counted as the right one. */
export async function layoutFor({ task, arm }: Pick<Assignment, "task" | "arm">, catalog: Catalog): Promise<Variant> {
  const { root, others, refused, problems } = await variantsOf(task.control, { catalog, data: task.data, ...(task.focus ? { focus: task.focus } : {}) });
  const found = arm === CONTROL ? root : others.find((v) => v.decision.steps[0]?.rewrite === arm);
  if (!found) throw new Error(`No layout "${arm}" for "${task.id}": ${problems[0] ?? refused.find((r) => r.rewrite === arm)?.why ?? "unknown"}`);
  return found;
}

export const COMPARISONS: readonly { readonly kind: Kind; readonly rewrite: string }[] = EXPERIMENT.kinds.map((kind) => ({ kind, rewrite: EXPERIMENT.rewrite }));
const { needed, range } = rangeFor({ alpha: EXPERIMENT.alpha / COMPARISONS.length, power: EXPERIMENT.power, base: EXPERIMENT.base, gain: EXPERIMENT.gain });
/** How many people each comparison needs before anyone may say what it found. One person counts once, however often they take part. */
export const PEOPLE_NEEDED = needed;
export const rangeOf = range;
