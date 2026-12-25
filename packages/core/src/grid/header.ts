/** What a grid's header does, whichever renderer draws it: filters as they are typed, and the sort after a press. */
import { formatValue } from "../viz/index.js";
import type { Column, Filter, SortKey, Summary } from "./index.js";

/** What the reader typed into a column's filter: text for "contains", or a lowest and highest figure. */
export type Typed = { readonly text?: string; readonly min?: string; readonly max?: string };

/** Typed filters become core filters; a figure that is not a number is left out, never guessed at. */
export function typedFilters(typed: Readonly<Record<string, Typed>>, kinds: ReadonlyMap<string, "measure" | "text">): Filter[] {
  const out: Filter[] = [];
  const num = (s: string | undefined) => {
    const t = s?.replace(/[,\s$€£%]/g, "");
    return t && /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : undefined;
  };
  for (const [key, t] of Object.entries(typed)) {
    if (kinds.get(key) === "measure") {
      const min = num(t.min);
      const max = num(t.max);
      if (min !== undefined || max !== undefined) out.push({ key, op: "range", ...(min !== undefined ? { min } : {}), ...(max !== undefined ? { max } : {}) });
    } else if (t.text?.trim()) out.push({ key, op: "contains", text: t.text.trim() });
  }
  return out;
}

/** The way a column sorts first: the one its field asks for, or figures from the largest and words from A. */
export const firstWay = (c: Column): SortKey["direction"] => c.first ?? (c.kind === "measure" ? "descending" : "ascending");
export const turned = (d: SortKey["direction"]): SortKey["direction"] => (d === "ascending" ? "descending" : "ascending");
export const wayWords = (c: Column, d: SortKey["direction"]) => {
  const up = d === "ascending";
  if (c.semantic === "time" || c.semantic === "year") return up ? "oldest first" : "newest first";
  return c.kind === "measure" ? (up ? "smallest first" : "largest first") : up ? "A to Z" : "Z to A";
};

/**
 * The sort after a column is pressed: its first way, then the other, then not at all. On its own it
 * becomes the whole sort; with `further` the other columns stay, and a new one goes after them.
 */
export function pressSort(sort: readonly SortKey[], c: Column, further: boolean): readonly SortKey[] {
  const old = sort.find((k) => k.key === c.key);
  const next = !old ? { key: c.key, direction: firstWay(c) } : old.direction === firstWay(c) ? { key: c.key, direction: turned(old.direction) } : undefined;
  if (!further) return next ? [next] : [];
  if (!old) return [...sort, next!];
  return sort.flatMap((k) => (k !== old ? [k] : next ? [next] : []));
}

/** What a selection comes to in one column, in words: only what adds up is added. */
export const totalText = (c: Column, s: Summary): string =>
  s.sum !== undefined ? `${c.label}, total ${formatValue(s.sum, c.semantic, c.unit)}` : s.mean !== undefined ? `${c.label}, average ${formatValue(s.mean, c.semantic, c.unit)}` : `${c.label}, no values`;
