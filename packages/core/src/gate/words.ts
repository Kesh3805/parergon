/** What a gate's card says in each state, whichever renderer draws it. */
import { formatCell } from "../catalog/format.js";
import { gapOf, price, tidy } from "../catalog/price.js";
import { s } from "../catalog/schema.js";
import { canonicalStringify } from "../json/canonical.js";
import type { ComponentDefinition } from "../registry/index.js";
import type { GateState, GateValue, Plan, PlanChange } from "./index.js";

export type GateTone = "good" | "bad" | "warn";
/** What its pill says. */
const PILL: Partial<Record<GateState["status"], readonly [string, GateTone?]>> = {
  ready: ["Needs an answer", "warn"],
  executing: ["Sent"],
  done: ["Done", "good"],
  unknown: ["Not known", "warn"],
  expired: ["Ran out of time"],
  changed: ["Out of date", "warn"],
  declined: ["Declined"],
};
/** The icon that goes with a tone. */
export const GATE_MARK = { good: "success", bad: "danger", warn: "warning" } as const;

const listed = (names: readonly string[]) => (names.length > 4 ? `${names.slice(0, 3).join(", ")} and ${names.length - 3} more` : names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]!}` : names[0]!);

/** What differs between the plan on show and the one its reader saw before it. */
export function planNews(plan: Plan, previous: Plan) {
  const same = (a: unknown, b: unknown) => canonicalStringify(a ?? null) === canonicalStringify(b ?? null);
  const rows = new Set(plan.changes.filter((c) => !previous.changes.some((p) => same(p, c))));
  const fields = [...rows].map((c) => c.field);
  const gone = previous.changes.filter((p) => !plan.changes.some((c) => c.field === p.field)).map((p) => `${p.field} (no longer there)`);
  const names = [
    ...(same(plan.title, previous.title) ? [] : ["what is done"]),
    ...(same(plan.target, previous.target) ? [] : ["what it acts on"]),
    ...new Set([...fields, ...gone]),
    ...(same(plan.effects, previous.effects) ? [] : ["what else it does"]),
    ...(same(plan.undo, previous.undo) ? [] : ["whether it can be undone"]),
  ];
  return { rows, names };
}

/** Where things stand, in words. The one place a change of state is announced from. */
export function gateWords(state: GateState, short: boolean, moved: boolean, fresh: ReturnType<typeof planNews> | undefined): { readonly say: string; readonly tone?: GateTone } {
  const { status, said, during } = state;
  switch (status) {
    case "idle":
      return { say: `${moved ? "This is about something else now, so it starts again. " : ""}You see what would change first. Nothing happens until you approve it.` };
    case "preparing":
      return { say: "Working out what would change." };
    case "ready":
      if (short) return { say: "Less than a minute left to answer. After that you can ask for a new plan.", tone: "warn" };
      if (!fresh) return { say: "Nothing has been done yet." };
      return fresh.names.length > 0 ? { say: `This is a new plan. Different from the last one: ${listed(fresh.names)}.`, tone: "warn" } : { say: "This is a new plan. It says the same as the last one." };
    case "expired":
      return { say: "This plan ran out of time. Nothing was done." };
    case "changed":
      return { say: `${said ? `${said.replace(/[.\s]+$/, "")}. ` : "Something this rests on has changed. "}Nothing was done. Look at a new plan before you answer.`, tone: "warn" };
    case "executing":
      return { say: (state.attempt?.tries ?? 1) > 1 ? "Your approval was sent again. Waiting for an answer." : "Your approval was sent. Waiting for an answer." };
    case "done":
      return { say: said ?? "It was done.", tone: "good" };
    case "failed":
      return during === "prepare" ? { say: `${said ?? "The plan could not be shown."} Nothing was done.`, tone: "bad" } : { say: `It was not done${said ? `: ${said}` : "."}`, tone: "bad" };
    case "unknown":
      return { say: "No answer came back, so it is not known whether this was done. Sending it again uses the same number, so that it can be recognised and not done twice.", tone: "warn" };
    case "declined":
      return { say: "You declined. Nothing was done." };
  }
}

/** The rest of what a gate's card shows, in the state it is in. */
export function gateFace(state: GateState): { readonly pill: readonly [string, GateTone?] | undefined; readonly heading: string; readonly over: boolean; readonly ask: string | undefined; readonly off: boolean } {
  const { status, during } = state;
  const over = status === "expired" || status === "changed" || status === "declined" || status === "failed";
  return {
    pill: status === "failed" && during === "execute" ? ["Not done", "bad"] : PILL[status],
    heading: status === "ready" ? "What will change" : over && !state.attempt ? "What it would have changed" : "What you approved",
    over,
    ask: ASK[status] ?? (status === "failed" ? (during === "prepare" ? "Try again" : "Get a new plan") : undefined),
    off: status !== "ready" || !state.open,
  };
}
const ASK: Partial<Record<GateState["status"], string>> = { idle: "Show what would change", preparing: "Working it out", expired: "Get a new plan", changed: "Get a new plan", declined: "Look at it again" };

/** Whole minutes left to answer, or -1 where there is no plan to answer. */
export const minutesLeft = (state: GateState, now: number): number => (state.status === "ready" && state.deadline !== undefined ? Math.max(0, Math.floor((state.deadline - now) / 60_000)) : -1);
/** How long is left, in words that change seldom enough to read. */
export function leftWords(minutes: number): string | undefined {
  if (minutes < 1) return undefined;
  const [n, unit] = minutes >= 2880 ? [Math.floor(minutes / 1440), "day"] : minutes >= 120 ? [Math.floor(minutes / 60), "hour"] : [minutes, "minute"];
  return `You have about ${n} ${unit}${n === 1 ? "" : "s"} to answer.`;
}

const shown = (v: GateValue, unit: string | undefined) => (typeof v === "number" ? price(v, unit) : [formatCell(v), unit].filter(Boolean).join(" "));
/** One change in words: what it was, what it will be, and what to say about the two. */
export function changeWords({ before, after, unit }: PlanChange): { readonly was?: string; readonly will?: string; readonly same: boolean; readonly note?: string } {
  const [was, will] = [before, after].map((v) => (v === undefined ? undefined : shown(v, unit)));
  const by = typeof before === "number" && typeof after === "number" ? tidy(after - before) : 0;
  const note = before === undefined ? "New" : after === undefined ? "Removed" : before === after ? undefined : by !== 0 ? `${by > 0 ? "+" : ""}${price(...gapOf(by, unit))}` : was!.replace(/\s+/g, " ").trim() === will!.replace(/\s+/g, " ").trim() ? "These look the same and are not" : undefined;
  return { ...(was === undefined ? {} : { was }), ...(will === undefined ? {} : { will }), same: before !== undefined && before === after, ...(note === undefined ? {} : { note }) };
}

/** What an answer may write to show a gated action: its name, and where the thing it acts on is. A name that is not among these is refused. */
export function gateDefinition(actions: { readonly [name: string]: { readonly label: string } }): ComponentDefinition {
  const names = Object.keys(actions);
  return {
    type: "GatedAction",
    role: "interactive",
    description: `Lets the reader see exactly what an action of the app would change, and then approve or decline it. The app writes everything on it. action: ${names.map((n) => `${n} (${actions[n]!.label})`).join(", ")}. input: where the thing it acts on is, a path. Do not say what will change or that anything was done.`,
    props: s.object({ action: s.literal(...names), input: s.any().optional() }),
    bindable: ["input"],
    requiresBinding: ["input"],
  };
}
export const GATE_FALLBACK = "An action that needs your approval";
/** Why a gated action in an answer cannot start: preparing with part of the input would be preparing something else. */
export const GATE_PART = "Part of what this acts on is withheld or still loading.";
export const GATE_NONE = "This action is not available.";
