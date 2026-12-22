/**
 * The answer on the first screen, as a model would plan it: which parts, what they are bound to, and the two
 * figures it had to guess. A follow-up is a patch to the same answer, so whatever the reader changed stays changed.
 * The plans were written ahead; the page calls no model.
 */
import type { Surface } from "@parergon/react";

type Node = Surface["nodes"][string];
export const ANSWER = "break";
export const QUESTION = "I have $30,000 saved and spend $3,200 a month. Can I take six months off?";
/** The figures in the question. They are the reader's, so the plan points at them. */
export const SAID = { said: { saved: 30000, spend: 3200, off: 6 } };

/** How far each slider goes. */
export const RANGE = { spend: { min: 1000, max: 8000 }, cover: { min: 0, max: 1500 }, off: { min: 1, max: 12 }, search: { min: 0, max: 6 }, client: { min: 0, max: 4000 } };

export type Ask = "client" | "limits";
export const ASKS: { readonly [K in Ask]: string } = { client: "What if I keep one client?", limits: "How close is it?" };

const said = (key: keyof typeof SAID.said) => ({ path: `/said/${key}` });
const state = (key: string) => ({ state: key });
const node = (id: string, type: string, props: object, children?: string[]): Node => ({ id, type, props, ...(children ? { children } : {}) }) as Node;
const sum = (id: string, label: string, how: string, unit: string, ...terms: [label: string, value: object][]) =>
  node(id, "Calculation", { label, stateKey: id, how, unit, terms: terms.map(([label, value]) => ({ label, value, unit })) });

/** The whole plan once these have been asked, in whichever order. */
export function planFor(asked: readonly Ask[]): Surface["nodes"] {
  const client = asked.includes("client");
  const limits = asked.includes("limits");
  const last = asked.at(-1);
  const nodes = [
    node("answer", "Card", {}, ["verdict", "note", "numbers", ...(limits ? ["limits"] : []), "sums"]),
    node("verdict", "Runway", { saved: said("saved"), net: state("net"), off: state("off"), search: state("search"), left: state("left") }),
    node("note", "Text", {
      tone: "muted",
      text:
        last === "client"
          ? "I guessed what the client pays. Set it to what you'd really earn."
          : last === "limits"
            ? "How far each number can move, on its own, before the answer changes."
            : "I guessed the health cover and the time to find work.",
    }),
    node("numbers", "Grid", { columns: 2 }, ["spend", "cover", "off", "search", ...(client ? ["client"] : [])]),
    node("spend", "Assumption", { label: "Spending a month", stateKey: "spend", ...RANGE.spend, step: 50, defaultValue: said("spend"), unit: "USD" }),
    node("cover", "Assumption", { label: "Health cover a month", stateKey: "cover", ...RANGE.cover, step: 25, defaultValue: 450, unit: "USD" }),
    node("off", "Assumption", { label: "Time off", stateKey: "off", ...RANGE.off, defaultValue: said("off"), unit: "months" }),
    node("search", "Assumption", { label: "Finding work after", stateKey: "search", ...RANGE.search, defaultValue: 2, unit: "months" }),
    ...(client
      ? [
          node("client", "Assumption", { label: "Client pays a month", stateKey: "client", ...RANGE.client, step: 50, defaultValue: 1200, unit: "USD" }),
          sum("cost", "Going out each month", "add", "USD", ["Spending", state("spend")], ["Health cover", state("cover")]),
          sum("net", "Taken from savings each month", "subtract", "USD", ["Going out", state("cost")], ["One client", state("client")]),
        ]
      : [sum("net", "Taken from savings each month", "add", "USD", ["Spending", state("spend")], ["Health cover", state("cover")])]),
    ...(limits ? [node("limits", "Limits", { saved: said("saved"), net: state("net"), spend: state("spend"), cover: state("cover"), off: state("off"), search: state("search"), ...(client ? { client: state("client") } : {}) })] : []),
    node("sums", "Accordion", { title: "Show the sums" }, [...(client ? ["cost"] : []), "net", "months", "need", "left"]),
    sum("months", "Months to cover", "add", "months", ["Time off", state("off")], ["Finding work", state("search")]),
    node("need", "Calculation", { label: "What it takes", stateKey: "need", how: "multiply", unit: "USD", terms: [{ label: "A month", value: state("net"), unit: "USD" }, { label: "Months", value: state("months"), unit: "months" }] }),
    sum("left", "Left at the end", "subtract", "USD", ["Savings", said("saved")], ["What it takes", state("need")]),
  ];
  return Object.fromEntries(nodes.map((n) => [n.id, n]));
}

/** What a follow-up changes, and nothing else. */
export function patchFor(asked: readonly Ask[], next: Ask) {
  const before = planFor(asked);
  return Object.values(planFor([...asked, next]))
    .filter((n) => JSON.stringify(n) !== JSON.stringify(before[n.id]))
    .map((node) => ({ op: "upsert" as const, node }));
}
