import type { DataDescriptor, Fixes, JsonValue, Problem, Reason } from "@parergon/core";
import type { Cards } from "./card.js";

export declare const businessCatalog: Cards;
export interface Pack {
  readonly label: string;
  readonly about: string;
  /** The cards made for this business. */
  readonly own: readonly string[];
  /** Those and the general ones it needs. */
  readonly catalog: Cards;
}
export type PackName = "shop" | "travel" | "money" | "support" | "food" | "health" | "property" | "learning" | "sales" | "events" | "team";
export declare const packs: { readonly [K in PackName]: Pack };

type Group = "split" | "grid";
type Field = "title" | "figure" | "text" | "quiet" | "pill" | "fact" | "bar" | "curve" | "picture";
/** One part of a card a model designs. */
export type Part = string | readonly Part[] | { readonly [K in Group]?: readonly Part[] } | ({ readonly [K in Field]?: string } & { readonly of?: string; readonly label?: string; readonly unit?: string }) | { readonly each: string; readonly show: Part } | { readonly label: string };
export declare const designCatalog: Cards;

export interface Suggestion {
  /** Short enough for a model to answer with. */
  readonly id: string;
  readonly type: string;
  /** What it would show, in words, for a model or a person choosing. */
  readonly shows: string;
  /** Ready to place: its props are paths into the data, and no figure is copied. */
  readonly node: { readonly type: string; readonly props: { readonly [key: string]: unknown } };
}
/** The cards that would show this data well, best first. Only those in `catalog` are offered. */
export declare function suggest(data: unknown, catalog: { readonly [type: string]: unknown }, limit?: number): Suggestion[];
/** One surface from the suggestions that were chosen, in the order given: what a model would have sent. */
export declare function compose(id: string, chosen: readonly Pick<Suggestion, "node">[]): { id: string; revision: number; rootId: string; nodes: { [id: string]: { id: string; type: string; props: { readonly [key: string]: unknown }; children?: string[] } } };

export interface InspectOptions {
  /**
   * What whole amounts of money are in, for all of the result: 2500 beside "USD" is $2,500 in one service and $25.00 in
   * the next. Until this or a fix says so, such amounts have no currency sign and make no receipt.
   */
  readonly amounts?: "whole" | "cents" | undefined;
  /** Corrections, as `readResult` takes them: `{ "/total": { unit: "USD/100" } }` for an amount in cents. */
  readonly fixes?: Fixes | undefined;
  /** With false, a result never becomes a finished card, such as a receipt. */
  readonly cards?: boolean | undefined;
}
export interface Inspected {
  /** The components it is drawn with, from the top. Empty when there is nothing to draw, and the fallback stands. */
  readonly draws: readonly string[];
  /** The finished card, when the result as a whole is something there is a card for. */
  readonly card?: { readonly type: string; readonly message: { readonly id: string; readonly parts: readonly object[] }; readonly data: JsonValue };
  /** What went wrong, when the tool said so in its data. It stands over the rest. */
  readonly error?: { readonly text: string; readonly message: { readonly id: string; readonly parts: readonly object[] } };
  /** What `ParergonMessage` takes, for the automatic layout. */
  readonly data: JsonValue;
  readonly descriptors: readonly DataDescriptor[];
  /** What should be looked at: an amount that may be in cents, a date nobody can read, a fix that fits nothing. */
  readonly problems: readonly Problem[];
  /** Why rows are a table where a chart might be expected. */
  readonly reasons: readonly Reason[];
}
/** What a tool's result is drawn as, and what a developer should know about it. */
export declare function inspectResult(result: unknown, options?: InspectOptions): Inspected;
/** Whether an answer already stands in a box of the app's, such as a chat bubble. */
export declare function inBubble(el: HTMLElement): boolean;
