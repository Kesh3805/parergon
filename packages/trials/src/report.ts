/**
 * What people did, and what may be said about it. Everything read here may come from a file someone sent, so each
 * answer is checked against the plan it claims to follow, and whether it is right is worked out again.
 */
import type { Catalog } from "@parergon/react";
import { COMPARISONS, CONTROL, EXPERIMENT, layoutFor, PEOPLE_NEEDED, planSession, rangeOf, type Assignment } from "./design.js";
import type { Range } from "./range.js";
import type { Kind } from "./tasks.js";

export type Sure = "guess" | "fairly" | "sure";
/** Left: the question was opened and never answered. Late: it took longer than the limit. Broken: the layout did not draw, which says nothing about how it reads. */
export type Ended = "answered" | "gave-up" | "late" | "left" | "broken";
export interface Exposure {
  readonly experiment: string;
  /** A made-up name for this browser. It says nothing about who it is. */
  readonly person: string;
  readonly session: number;
  readonly order: number;
  readonly arm: string;
  /** The layout that was shown, by the id in its record. */
  readonly layout: string;
  /** How much room the page had, in pixels. */
  readonly width: number;
  readonly ended: Ended;
  readonly answer?: string;
  readonly sure?: Sure;
  /** From the moment the layout could be read to the answer, while the page was in view. */
  readonly seconds?: number;
  /** The same, with the time they were somewhere else. */
  readonly elapsed?: number;
  /** They opened the data under a chart, which is a table. */
  readonly opened?: true;
  /** Made by a program to test the sums. Never added up with people. */
  readonly simulated?: true;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isAmount = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v >= 0;
const ENDS: readonly Ended[] = ["answered", "gave-up", "late", "left", "broken"];
const planned = new Map<string, readonly Assignment[]>();
const planFor = (person: string, session: number) => {
  const key = `${session} ${person}`;
  let plan = planned.get(key);
  if (!plan) {
    if (planned.size > 5000) planned.clear();
    planned.set(key, (plan = planSession(person, session)));
  }
  return plan;
};

/** Reads one answer, or says why it cannot be one this experiment produced. */
export function readExposure(value: unknown): { readonly ok: true; readonly exposure: Exposure; readonly assignment: Assignment } | { readonly ok: false; readonly why: string } {
  const no = (why: string) => ({ ok: false as const, why });
  if (!isRecord(value)) return no("It is not an answer");
  const { experiment, person, session, order, arm, layout, width, ended, answer, sure, seconds, elapsed, opened, simulated } = value;
  if (experiment !== EXPERIMENT.id) return no("It is from another experiment");
  if (typeof person !== "string" || !/^[a-z0-9-]{8,40}$/.test(person) || !Number.isInteger(session) || (session as number) < 0 || (session as number) > 9999) return no("It does not say who or when");
  const assignment = Number.isInteger(order) ? planFor(person, session as number)[order as number] : undefined;
  if (!assignment || assignment.arm !== arm) return no("It is not what this person was to be shown");
  const damaged = no("It is damaged");
  if (typeof layout !== "string" || !isAmount(width) || !ENDS.includes(ended as Ended)) return damaged;
  if ((simulated !== undefined && simulated !== true) || (opened !== undefined && opened !== true)) return damaged;
  if (width < EXPERIMENT.width) return no("The page had too little room for a chart");
  const answered = ended === "answered";
  if (answered && (!assignment.task.options.includes(answer as string) || !isAmount(seconds) || seconds > EXPERIMENT.limit || !isAmount(elapsed))) return damaged;
  return {
    ok: true, assignment,
    exposure: {
      experiment, person, session: session as number, order: order as number, arm: arm as string, layout, width, ended: ended as Ended,
      ...(answered ? { answer: answer as string, seconds: seconds as number, elapsed: elapsed as number } : {}),
      ...(answered && ["guess", "fairly", "sure"].includes(sure as string) ? { sure: sure as Sure } : {}),
      ...(opened ? { opened } : {}), ...(simulated ? { simulated } : {}),
    },
  };
}

export interface Tally {
  readonly asked: number;
  readonly right: number;
  /** The middle time of the right answers, in seconds. A fast wrong one is not a good one. */
  readonly seconds: number | undefined;
}

export type Says = "pilot" | "too-few" | "too-many-left" | "better" | "worse" | "no-difference-shown";
export interface Comparison {
  readonly kind: Kind;
  readonly rewrite: string;
  /** Both tallies are of the same pairs: a question in either layout, one person, one round. */
  readonly control: Tally;
  readonly other: Tally;
  /** People with a whole pair, each counted once. */
  readonly people: number;
  readonly needed: number;
  /** Pairs of which only one question was ever shown. */
  readonly half: number;
  readonly says: Says;
  /** How far differences stray from one person to the next. It says nothing of which layout is better, so a pilot may use it to plan. */
  readonly spread?: number;
  /** The gain in right answers and the range it lies in. Withheld until it may be read. */
  readonly gain?: Range;
}

export interface Report {
  readonly experiment: string;
  readonly people: number;
  readonly answers: number;
  readonly ended: { readonly [E in Ended]: number };
  readonly comparisons: readonly Comparison[];
  /** Answers that were left out, and why. */
  readonly refused: readonly string[];
}

export interface ReportOptions {
  /** To make the layouts again, and see that the ones people were shown are the same. */
  readonly catalog: Catalog;
  /** Adds up answers made by a program, and only those. */
  readonly simulated?: boolean;
  /** Only each person's first round. They are better at it later, and those who come back are not like those who do not. */
  readonly firstRound?: boolean;
  /** Reads the figures as a study would. For testing the sums: the experiment itself says which it is. */
  readonly stage?: "pilot" | "study";
}

const middle = (values: readonly number[]) => {
  const v = [...values].sort((a, b) => a - b);
  return v.length === 0 ? undefined : (v[(v.length - 1) >> 1]! + v[v.length >> 1]!) / 2;
};
const mean = (v: readonly number[]) => v.reduce((a, b) => a + b, 0) / v.length;

/** The id of the layout an assignment asks for. Questions of one kind differ in their rows, and few in their layout, so each is made once. */
function layouts(catalog: Catalog) {
  const made = new Map<string, Promise<string>>();
  return ({ task, arm }: Assignment) => {
    const key = `${task.kind} ${arm} ${JSON.stringify(task.control.nodes)}`;
    let id = made.get(key);
    if (!id) made.set(key, (id = layoutFor({ task, arm }, catalog).then((v) => v.decision.id)));
    return id;
  };
}

/**
 * Adds up what it is given. People are the unit: for each one the share right in the other layout, less the share
 * right in the fixed one. A hundred answers from one person are one difference.
 */
export async function report(values: readonly unknown[], options: ReportOptions): Promise<Report> {
  const refused: string[] = [];
  const ended = { answered: 0, "gave-up": 0, late: 0, left: 0, broken: 0 };
  const layoutOf = layouts(options.catalog);
  const good = new Map<string, { readonly e: Exposure; readonly kind: Kind; readonly right: boolean }>();
  for (const value of values) {
    const read = readExposure(value);
    if (!read.ok) { refused.push(read.why); continue; }
    const { exposure: e, assignment } = read;
    if ((e.simulated ?? false) !== (options.simulated ?? false)) { refused.push(e.simulated ? "It was made by a program" : "It is from a person, and this is a test of the sums"); continue; }
    const key = `${e.person} ${e.session} ${e.order}`;
    if (good.has(key)) { refused.push("It is here twice"); continue; }
    if (e.layout !== (await layoutOf(assignment))) { refused.push("It was about a layout that is not the one here"); continue; }
    if (options.firstRound && e.session > 0) continue;
    good.set(key, { e, kind: assignment.task.kind, right: e.ended === "answered" && assignment.task.right.includes(e.answer!) });
    ended[e.ended]++;
  }
  const all = [...good.values()];
  type Seen = (typeof all)[number];
  const tally = (of: readonly Seen[]): Tally => ({ asked: of.length, right: of.filter((x) => x.right).length, seconds: middle(of.filter((x) => x.right).map((x) => x.e.seconds!)) });

  const comparisons = COMPARISONS.map(({ kind, rewrite }): Comparison => {
    const pairs = new Map<string, { control?: Seen; other?: Seen }>();
    for (const x of all) {
      if (x.kind !== kind) continue;
      const key = `${x.e.person} ${x.e.session}`;
      pairs.set(key, { ...pairs.get(key), [x.e.arm === CONTROL ? "control" : "other"]: x });
    }
    const whole: { control: Seen; other: Seen }[] = [];
    let half = 0;
    for (const { control, other } of pairs.values()) {
      // One that did not draw takes its pair with it, and nobody left because of it.
      if (control?.e.ended === "broken" || other?.e.ended === "broken") continue;
      if (control && other) whole.push({ control, other });
      else half++;
    }
    const by = new Map<string, number[]>();
    for (const { control, other } of whole) by.set(other.e.person, [...(by.get(other.e.person) ?? []), Number(other.right) - Number(control.right)]);
    const gaps = [...by.values()].map(mean);
    const average = mean(gaps);
    const base = {
      kind, rewrite, control: tally(whole.map((p) => p.control)), other: tally(whole.map((p) => p.other)), people: gaps.length, needed: PEOPLE_NEEDED, half,
      ...(gaps.length > 1 ? { spread: Math.sqrt(gaps.reduce((n, g) => n + (g - average) ** 2, 0) / (gaps.length - 1)) } : {}),
    };
    if ((options.stage ?? EXPERIMENT.stage) === "pilot") return { ...base, says: "pilot" };
    if (gaps.length < PEOPLE_NEEDED) return { ...base, says: "too-few" };
    if (half / (half + whole.length) > EXPERIMENT.leave) return { ...base, says: "too-many-left" };
    const gain = rangeOf(gaps);
    return { ...base, gain, says: gain.low > 0 ? "better" : gain.high < 0 ? "worse" : "no-difference-shown" };
  });
  return { experiment: EXPERIMENT.id, people: new Set(all.map((x) => x.e.person)).size, answers: all.length, ended, comparisons, refused };
}

/** Reads a file that was exported, or says that it is not one. */
export function readExport(text: string): readonly unknown[] | undefined {
  try {
    const file = JSON.parse(text) as unknown;
    return isRecord(file) && Array.isArray(file["answers"]) && file["answers"].length <= 200_000 ? (file["answers"] as unknown[]) : undefined;
  } catch {
    return undefined;
  }
}
