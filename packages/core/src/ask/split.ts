/** One line for each of a few things: "web and app over time". Each is a trend of its own, worked out as any other. */
import type { Ask } from "./ask.js";
import type { Result } from "./run.js";
import { isAbsent, type Sheet } from "./sheet.js";

/** More lines than this cannot be told apart. */
export const MOST_LINES = 6;
export interface Line {
  readonly name: string | number | boolean;
  readonly found: Result;
}

/** What a field holds, as far as the ask lets it through. */
export function namesOf(ask: Pick<Ask, "where">, field: string, sheet: Sheet): (string | number | boolean)[] {
  const here = [...new Set(sheet.rows.map((r) => r[field]).filter((v) => !isAbsent(v)).map((v) => (typeof v === "string" ? v.trim() : v)))] as (string | number | boolean)[];
  const mine = (ask.where ?? []).filter((c) => c.field === field && (c.is || c.not));
  return here.filter((v) => mine.every((c) => (c.is ? c.is.some((x) => String(x).trim() === String(v)) : !c.not!.some((x) => String(x).trim() === String(v)))));
}

/** The ask of each line. */
export function asksOf(ask: Ask, sheet: Sheet): { readonly name: Line["name"]; readonly ask: Ask }[] {
  const { split, ...rest } = ask;
  if (!split) return [];
  const others = (ask.where ?? []).filter((c) => !(c.field === split && c.is));
  return namesOf(ask, split, sheet).map((name) => ({ name, ask: { ...rest, where: [...others, { field: split, is: [name] }] } }));
}
