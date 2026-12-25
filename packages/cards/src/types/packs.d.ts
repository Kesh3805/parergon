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
