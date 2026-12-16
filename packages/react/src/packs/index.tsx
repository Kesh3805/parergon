"use client";
/**
 * Cards grouped by the business that needs them. A pack is a catalog of its own: its cards, and the general
 * ones that go with them. A model is told about one pack, so it reads a short list and chooses better from it.
 */
import { defaultCatalog } from "../catalog/index.js";
import { extraCatalog } from "../extras.js";
import type { Catalog } from "../types.js";
import { people } from "./people.js";
import { trade } from "./trade.js";

const cards = { ...trade, ...people };
export type CardName = keyof typeof cards;

/** Every card made for a business, in one catalog. */
export const businessCatalog: Catalog = Object.freeze({ ...cards });

export interface Pack {
  readonly label: string;
  readonly about: string;
  /** The cards made for this business. */
  readonly own: readonly string[];
  /** Those and the general ones it needs, ready to give to the provider. */
  readonly catalog: Catalog;
}

/** What any answer needs, whatever the business. */
const BASE = ["Markdown", "Heading", "Text", "Callout", "Stack", "Row", "Grid", "Card", "Table", "Kpi", "Derived", "Groups", "Statement"];
const everything: Catalog = { ...defaultCatalog, ...extraCatalog, ...cards };

function pack(label: string, about: string, own: readonly CardName[], general: readonly string[]): Pack {
  const names = [...own, ...general, ...BASE];
  for (const name of names) if (!Object.hasOwn(everything, name)) throw new Error(`No component is named ${name}`);
  return Object.freeze({ label, about, own, catalog: Object.freeze(Object.fromEntries(names.map((name) => [name, everything[name]!]))) });
}

export const packs = Object.freeze({
  shop: pack("Shop", "Products, orders and deliveries.", ["Product", "Receipt", "Parcel"], ["Shelf", "Matrix", "Verdict", "Choices", "Slider", "Button", "Funnel", "BarChart"]),
  travel: pack("Travel", "Trips, stays and the weather there.", ["Flight", "Stay", "Forecast"], ["Schedule", "Shelf", "Versus", "Verdict", "Ranges", "Checklist"]),
  money: pack("Money", "Spending, bills and prices.", ["Ledger", "Budget", "Quote", "Loan", "Receipt"], ["Mix", "Waterfall", "Total", "LineChart", "Statement", "Scorecard"]),
  support: pack("Support", "Requests, replies and whether things are up.", ["Case", "Uptime", "Person"], ["Draft", "Ask", "Spread", "Steps", "Heatmap", "Scorecard"]),
  food: pack("Food", "Recipes, menus and what is in them.", ["Recipe", "Menu", "Nutrition"], ["Checklist", "Schedule", "Mix"]),
  health: pack("Health", "Readings and what to take. It shows figures and never interprets them.", ["Vitals", "Doses", "Nutrition"], ["LineChart", "Calendar", "Ranges", "Checklist"]),
  property: pack("Property", "Homes and what they cost.", ["Listing", "Loan"], ["Shelf", "Matrix", "Versus", "Verdict", "Image"]),
  learning: pack("Learning", "Courses, practice and progress.", ["Quiz", "Course"], ["Flashcards", "Steps", "CodeBlock", "Progress"]),
  sales: pack("Sales", "Deals and the people behind them.", ["Pipeline", "Person"], ["Funnel", "Board", "Scorecard", "Draft", "Ranking", "Waterfall"]),
  events: pack("Events", "Tickets, scores and votes.", ["Pass", "Match", "Poll"], ["Schedule", "Dots", "Ranking"]),
  team: pack("Team", "Who does what, and when.", ["Rota", "Person", "Poll"], ["Board", "Roadmap", "Schedule", "Calendar", "Checklist"]),
});
export type PackName = keyof typeof packs;

export { designCatalog, type Part } from "./design.js";
export { compose, suggest, type Suggestion } from "./suggest.js";
