/**
 * A question that leans on an answer says what is different, and nothing else. So a model writes only that, and what
 * it does not write cannot change by accident: "make that ten" cannot lose the condition nobody mentioned.
 */
import { isPlainObject } from "../protocol/guards.js";
import type { Ask } from "./ask.js";
import { whenOf } from "./run.js";
import type { Span } from "./time.js";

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
    // What is dropped is what stood there, and not what is written in its place.
    // Another month leaves out the same day as before, and not if that month is what was left out.
    const out = (x: Record<string, unknown>, d: Partial<Span>) => [x["outside"], ...list(x["not"]).map(whenOf)].filter((s): s is Span => isPlainObject(s) && !(String(s["from"]) <= String(d.from) && String(s["to"]) >= String(d.to))).length > 0;
    const stays = (x: unknown) => isPlainObject(x) && given.every((g) => !isPlainObject(g) || nameOf(g, by) !== nameOf(x, by) || (isPlainObject(g["during"]) && !g["outside"] && !g["not"] && out(x, g["during"])));
    const kept = gone.has(key) ? [] : list(last[key]).filter((x) => (!mine.has(nameOf(x, by)) || stays(x)) && !(isPlainObject(x) && gone.has(String(x[by]))) && !(isPlainObject(x) && x["term"] !== undefined && x["term"] !== next["figure"] && !words.includes(x["term"])));
    // In the place of what it is instead of, so that the first date stays the first.
    const all: unknown[] = [];
    const left = new Set(given);
    for (const x of list(last[key])) {
      if (kept.includes(x)) all.push(x);
      else for (const g of [...left]) if (nameOf(g, by) === nameOf(x, by)) { all.push(g); left.delete(g); }
    }
    all.push(...left);
    if (all.length) next[key] = all; else delete next[key];
  }
  for (const k of gone) if (!["over", "want", "where", "having"].includes(k) && change[k] === undefined) delete next[k];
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

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
/** Words for what the last answer listed. */
export const THOSE = /\b(those|these|same|them|they|their)\b/i;
const LIMITED = ["above", "below", "atLeast", "atMost"];

/** Where an ask may have lost the thread of the answer before it: what to say to the model, which then writes it again or stands by it. */
export function lostThread(said: unknown, ask: Ask, last: Ask, question: string): string[] {
  const out: string[] = [];
  const edit = isEdit(said) && isPlainObject(said) ? said : undefined;
  const where = ask.where ?? [];
  const fields = [...new Set((last.where ?? []).map((c) => JSON.stringify(c.field)))];
  const keep = "If this is what is meant, send exactly the same again.";
  if (edit && same({ ...ask, called: "" }, { ...last, called: "" })) out.push(`This is the answer on the page once more, and nothing in it is different. Write what the question changes. When two times are two fields, that is "of". ${keep}`);
  // "Bring the bakery back in" says nothing about the month.
  if (edit && list(edit["drop"]).includes("where") && fields.length > 1 && !/\b(all|every\w*|total|overall|whole|any|reset|over)\b/i.test(question)) out.push(`This takes away every condition, and the last answer had them on ${fields.join(" and ")}. "drop" can name just the field the question is about. ${keep}`);
  // Back in is with the others, and not alone or still out.
  const back = /\b(back|again|re-?add|includ\w*)\b/i.test(question) ? (last.where ?? []).find((c) => c.not?.some((v) => question.toLowerCase().includes(String(v).toLowerCase()))) : undefined;
  if (back && where.some((c) => same(c.field, back.field) && (same(c.not, back.not) || c.is))) out.push(`The last answer left out ${JSON.stringify(back.not)}, and this does too, or keeps it alone. To have it back with the others, "drop": [${JSON.stringify(back.field)}] and no condition on it. ${keep}`);
  if (last.by && last.want !== "rows") {
    // The three highest of another month are another three.
    if (last.top !== undefined && ask.by === last.by && ask.want !== "rows" && THOSE.test(question) && !where.some((c) => c.field === last.by && c.is) && !(same(ask.of, last.of) && same(ask.where, last.where) && ask.top === last.top)) out.push(`"Those" are the things the last answer listed, and this may find others. Name them: "where": [{"field": ${JSON.stringify(last.by)}, "is": [...]}], and drop "top". ${keep}`);
    // "Just those over 500" is about the figures that are on the page.
    const single = edit && last.of !== undefined && where.find((c) => same(c.field, last.of) && LIMITED.some((k) => k in c) && !last.where?.some((x) => same(x, c)));
    if (single) out.push(`This looks at single rows. For the things on the page with a figure like that, leave the condition out and write "having": [{"on": "value", ...}] with the same limits. If single rows are meant, send exactly the same again.`);
  }
  return out;
}
