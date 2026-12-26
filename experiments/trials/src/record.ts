/**
 * A record of how an answer was laid out, with nothing in it of what the answer says: no figure, no word from the
 * data, no title, no field's name. Two people can compare records without seeing each other's data.
 */
import { canonicalStringify, resolveProps, type Surface } from "@parergon/core";
import { walk, type Addition } from "./facts.js";

/** Raised whenever the meaning of a record changes. An older one is then not read as if it were new. */
export const RECORD_VERSION = 1;

export interface Step {
  readonly rewrite: string;
  readonly version: number;
  /** Which part it was done to, counted in reading order from 0. */
  readonly part: number;
}

export interface Decision {
  readonly version: typeof RECORD_VERSION;
  /** SHA-256 of the layout, the same on every machine. It covers titles and filters, so it is not shared lightly: a short secret can be guessed from a hash. */
  readonly id: string;
  /** The layout it was made from, and the one all of them began with. */
  readonly parent: string | undefined;
  readonly root: string;
  /** Every rewrite from the root to here, in order. `replay` makes the layout again from them. */
  readonly steps: readonly Step[];
  /** The types of the parts, in reading order, and how deep each sits. */
  readonly layout: readonly { readonly type: string; readonly depth: number }[];
  readonly shape: { readonly rows: string; readonly figures: number; readonly words: number; readonly dates: number };
  /** What it says beyond its root. Each is true, and each is a change to the page. */
  readonly adds: readonly Addition[];
  readonly reorders: boolean;
  /** How many facts the root tells. Every layout made from it tells the same ones. */
  readonly facts: number;
}

const hex = (bytes: ArrayBuffer) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
export const sha256 = async (text: string): Promise<string> => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));

/** A layout without its ids and revision, which say nothing to a reader. */
export function canonical(surface: Surface): string {
  const parts = walk(surface);
  const at = new Map(parts.map(({ node }, i) => [node.id, i]));
  return canonicalStringify({ v: RECORD_VERSION, parts: parts.map(({ node }) => ({ type: node.type, props: node.props, children: (node.children ?? []).flatMap((c) => at.get(c) ?? []) })) });
}

const BUCKETS = [0, 1, 5, 12, 24, 100];
const bucket = (n: number): string => {
  const i = BUCKETS.findIndex((top) => n <= top);
  if (i === -1) return "over 100";
  return i < 2 ? String(BUCKETS[i]) : `${BUCKETS[i - 1]! + 1} to ${BUCKETS[i]}`;
};

/** What the rows are like: how many, roughly, and how many fields of each kind. */
export function shapeOf(surface: Surface, data: unknown): Decision["shape"] {
  const lists = walk(surface).flatMap(({ node }) => Object.values(resolveProps(node.props as { [k: string]: unknown }, data).props).filter((v): v is Record<string, unknown>[] => Array.isArray(v) && typeof v[0] === "object" && v[0] !== null && !("key" in v[0])));
  const rows = lists.sort((a, b) => b.length - a.length)[0] ?? [];
  const kinds = Object.keys(rows[0] ?? {}).map((k) => {
    const held = rows.map((r) => r[k]).filter((v) => v !== null && v !== undefined);
    return held.every((v) => typeof v === "number") ? "figure" : held.every((v) => typeof v === "string" && /^\d{4}-\d\d/.test(v)) ? "date" : "word";
  });
  const of = (kind: string) => kinds.filter((k) => k === kind).length;
  return { rows: bucket(rows.length), figures: of("figure"), words: of("word"), dates: of("date") };
}
