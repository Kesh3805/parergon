/**
 * What somebody wants to know of the rows, and nothing of how it will look. Plain data: keep it, send it, or have a
 * model write it. It holds no figure from the data; a figure in it is one the person said, such as "over 500".
 */
import type { Grain, Span } from "./time.js";

export type Want =
  /** One figure. */
  | "value"
  /** A figure for each thing, in order. */
  | "rank"
  /** What it was, what it is, and what made the difference. */
  | "change"
  /** Parts of one total. */
  | "share"
  /** A figure for each stretch of time. */
  | "trend"
  /** The rows themselves. */
  | "rows";
export type How = "sum" | "avg" | "median" | "min" | "max" | "count" | "distinct";

/**
 * A figure worked out from two fields of a row: paid less refunded, price times quantity, spend for each lead.
 * `over` divides one sum by the other, so that a rate over many rows is the rate of all of them and not a mean of rates.
 * `met` is 1 for a row that meets all of its conditions and 0 for one that does not: its average is the part of the rows that do.
 */
export type Figure = string | Calc;
export type Calc = { readonly minus: readonly [Figure, Figure] } | { readonly plus: readonly [Figure, Figure] } | { readonly times: readonly [Figure, Figure] } | { readonly over: readonly [Figure, Figure] } | { readonly met: readonly Condition[] };

/** The conditions of a figure that says which part of the rows meets them. */
export const metOf = (f: Figure | undefined): readonly Condition[] => (typeof f === "object" && "met" in f ? f.met : []);
/** Every field a figure is made of. */
/** The day it is, where a date is subtracted: how old, how long open. A field of that name comes first. */
export const TODAY = "today";
export const fieldsOf = (f: Figure | undefined): string[] =>
  f === undefined ? [] : typeof f === "string" ? [f] : "met" in f ? f.met.flatMap((c) => [...fieldsOf(c.field), ...(c.than ? [c.than.field] : [])]) : (Object.values(f)[0] as readonly [Figure, Figure]).flatMap(fieldsOf);

/** One end of a comparison: a column that holds it, or the rows of a stretch of time. */
export type End = { readonly key: string } | { readonly span: Span; readonly said: string; /** The date field it is about, when the rows have more than one. */ readonly on?: string };

export interface Condition {
  readonly field: Figure;
  readonly is?: readonly unknown[];
  readonly not?: readonly unknown[];
  readonly above?: number;
  readonly below?: number;
  readonly atLeast?: number;
  readonly atMost?: number;
  readonly during?: Span;
  /** For dates: not within. */
  readonly outside?: Span;
  /** Another field of the row to hold this one against. */
  readonly than?: { readonly field: string; readonly is: "more" | "less" | "same" };
  /** The defined word it comes from: "active customer". */
  readonly term?: string;
}

/** A condition on the figures worked out, after the rows are put together. */
export interface Having {
  readonly on: "value" | "change" | "percent" | "count" | "before";
  readonly above?: number;
  readonly below?: number;
  readonly atLeast?: number;
  readonly atMost?: number;
}

export interface Ask {
  readonly over: string;
  readonly want: Want;
  /** The field with the figure. Not there when rows are counted. */
  readonly of?: Figure;
  readonly how: How;
  /** The defined word for the figure, when it is one: "net sales". `of` and `how` are then what it stands for. */
  readonly figure?: string;
  /** Defined words that say which rows count. What they stand for is in `where`. */
  readonly terms?: readonly string[];
  /** Another defined word, worked out next to the one it stands in for: gross sales beside net. */
  readonly beside?: Beside;
  /** What the question calls the figure: "downtime" for an end less a start. A name, with no figure in it. */
  readonly called?: string;
  /** One figure for each value of this field. */
  readonly by?: string;
  /** Trends only: a line for each value of this field. */
  readonly split?: string;
  /** `weekday` puts all Mondays together, so what it gives is no stretch of time. */
  readonly grain?: Grain | "weekday";
  readonly where?: readonly Condition[];
  readonly having?: readonly Having[];
  readonly from?: End;
  readonly to?: End;
  /** Rank by the figure, by how much it moved, or by how much of itself it moved. */
  readonly rankBy?: "value" | "change" | "percent";
  readonly order?: "desc" | "asc";
  readonly top?: number;
  /** How many things there are in the list, and not their figures: "how many teams spent over 500". "average" is one figure for them all: what a team spent, on average. */
  readonly tally?: boolean | "average";
  /** Rows only: the fields to show, when some were named. */
  readonly show?: readonly string[];
  /** These things and no others, kept from an earlier answer: the "same five" stay the same. */
  readonly only?: readonly unknown[];
  /** Only the things another ask finds: "of the five biggest in Q1, how much in Q2". One level deep. */
  readonly among?: Ask;
}

/** The other meaning, with what it stands for. A model writes its name alone. */
export interface Beside {
  readonly name: string;
  /** The word of this ask that it is put for. */
  readonly instead: string;
  readonly of?: Figure;
  readonly how: How;
  readonly where?: readonly Condition[];
}

/** Why there is no figure, in a form a program can act on. */
export type Stop =
  /** More than one reading is left. */
  | { readonly stop: "ambiguous"; readonly about: string; readonly readings: readonly string[] }
  /** The data does not hold it. */
  | { readonly stop: "missing"; readonly what: string }
  /** A database holds more of these than can be compared here. */
  | { readonly stop: "too-many"; readonly field: string; readonly most: number }
  /** The database is not asked for this. */
  | { readonly stop: "not-asked"; readonly what: string }
  /** Words of the question that would say which rows to count, and that nothing in the ask stands for. */
  | { readonly stop: "unused"; readonly said: readonly string[] }
  /** The sum would make no sense. */
  | { readonly stop: "no-sum"; readonly field: string; readonly why: "rate" | "over-time" | "currencies" | "units" | "parts" | "repeated"; readonly per?: string };
