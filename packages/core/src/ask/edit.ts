/**
 * A question that leans on an answer says what is different, and nothing else. So a model writes only that, and what
 * it does not write cannot change by accident: "make that ten" cannot lose the condition nobody mentioned.
 */
import { isPlainObject } from "../protocol/guards.js";
import type { Ask } from "./ask.js";

/** Parts of an ask that mean nothing once it wants something else. */
const ONLY_FOR: Readonly<Record<string, readonly string[]>> = {
  beside: ["value", "rank"], from: ["change"], to: ["change"], rankBy: ["change"], split: ["trend"], grain: ["trend", "change", "rank"],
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
  // Another figure is not the defined one any more. Words that say which rows count are added to those there are.
  if ((change["of"] !== undefined || change["how"] !== undefined) && change["figure"] === undefined) delete next["figure"];
  if (change["figure"] !== undefined) for (const k of ["of", "how", "called"]) delete next[k];
  if (last.beside && gone.has(last.beside.name)) delete next["beside"];
  const words = [...new Set([...(last.terms ?? []), ...list(change["terms"])])].filter((t) => !gone.has(String(t)) && !gone.has("terms"));
  if (words.length) next["terms"] = words; else delete next["terms"];
  for (const [key, by] of [["where", "field"], ["having", "on"]] as const) {
    const given = list(change[key]);
    const mine = new Set(given.map((x) => nameOf(x, by)));
    const kept = list(last[key]).filter((x) => !mine.has(nameOf(x, by)) && !(isPlainObject(x) && gone.has(String(x[by]))) && !(isPlainObject(x) && x["term"] !== undefined && x["term"] !== next["figure"] && !words.includes(x["term"])));
    const all = [...kept, ...given];
    if (all.length) next[key] = all; else delete next[key];
  }
  for (const k of gone) if (k !== "over" && k !== "want") delete next[k];
  if (last.figure !== undefined && gone.has(last.figure)) for (const k of ["figure", "of", "how", "called"]) if (change[k] === undefined) delete next[k];
  // One figure for each thing, asked of what was one figure, is a list.
  if (change["want"] === undefined && change["by"] && last.want === "value") next["want"] = "rank";
  if (change["want"] === undefined && gone.has("by") && !next["by"] && last.want !== "change" && last.want !== "rows") next["want"] = "value";
  // Another way to put a figure together is not still called what the last one was.
  if ((change["of"] !== undefined || change["how"] !== undefined) && change["called"] === undefined) delete next["called"];
  // An average is one figure, and a list of them is something else.
  if (change["want"] === "rank" && last.tally === "average" && change["tally"] === undefined) delete next["tally"];
  for (const [k, wants] of Object.entries(ONLY_FOR)) if (change[k] === undefined && !wants.includes(String(next["want"]))) delete next[k];
  return next;
}
