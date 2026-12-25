/**
 * A question that leans on an answer says what is different, and nothing else. So a model writes only that, and what
 * it does not write cannot change by accident: "make that ten" cannot lose the condition nobody mentioned.
 */
import { isPlainObject } from "../protocol/guards.js";
import type { Ask } from "./ask.js";

/** Parts of an ask that mean nothing once it wants something else. */
const ONLY_FOR: Readonly<Record<string, readonly string[]>> = {
  from: ["change"], to: ["change"], rankBy: ["change"], grain: ["trend", "change", "rank"],
  by: ["rank", "share", "trend", "change"], top: ["rank", "change", "rows", "share"], order: ["rank", "change", "rows", "share"], tally: ["rank", "value", "change"], having: ["rank", "change", "value"], show: ["rows"],
};
const list = (x: unknown): readonly unknown[] => (x === undefined || x === null ? [] : Array.isArray(x) ? x : [x]);
const nameOf = (x: unknown, key: "field" | "on"): string => JSON.stringify(isPlainObject(x) ? x[key] : undefined);

/** Whether a model wrote a change to the last answer, and not a whole ask. */
export const isEdit = (said: unknown): boolean => isPlainObject(said) && (said["keep"] === true || said["drop"] !== undefined);

/**
 * The last ask with a change made to it. A condition takes the place of the one on the same field, and `drop` names the
 * fields, or the parts of the ask, to take away. Gives back a whole ask, to be checked as any other.
 */
export function editAsk(last: Ask, said: unknown): unknown {
  if (!isPlainObject(said)) return said;
  const { keep: _, drop, ...change } = said;
  const gone = new Set(list(drop).map(String));
  const next: Record<string, unknown> = { ...last };
  for (const [k, v] of Object.entries(change)) if (k !== "where" && k !== "having") { if (v === null) delete next[k]; else next[k] = v; }
  for (const [key, by] of [["where", "field"], ["having", "on"]] as const) {
    const given = list(change[key]);
    const mine = new Set(given.map((x) => nameOf(x, by)));
    const kept = list(last[key]).filter((x) => !mine.has(nameOf(x, by)) && !(isPlainObject(x) && gone.has(String(x[by]))));
    const all = [...kept, ...given];
    if (all.length) next[key] = all; else delete next[key];
  }
  for (const k of gone) if (k !== "over" && k !== "want") delete next[k];
  // One figure for each thing, asked of what was one figure, is a list.
  if (change["want"] === undefined && change["by"] && last.want === "value") next["want"] = "rank";
  if (change["want"] === undefined && gone.has("by") && !next["by"] && last.want !== "change" && last.want !== "rows") next["want"] = "value";
  // Another way to put a figure together is not still called what the last one was.
  if ((change["of"] !== undefined || change["how"] !== undefined) && change["called"] === undefined) delete next["called"];
  for (const [k, wants] of Object.entries(ONLY_FOR)) if (change[k] === undefined && !wants.includes(String(next["want"]))) delete next[k];
  return next;
}
