/** Everything the page shows, as the engine is given it: plans that point at data, and the data. */
import type { DataDescriptor, NormalizedMessageInput } from "@parergon/react";

type Nodes = Record<string, { type: string; props: object; children?: string[] }>;
const surface = (id: string, rootId: string, nodes: Nodes) => ({ id, revision: 0, rootId, nodes: Object.fromEntries(Object.entries(nodes).map(([key, node]) => [key, { id: key, ...node }])) });
const message = (id: string, ...parts: (string | ReturnType<typeof surface>)[]): NormalizedMessageInput =>
  ({ id, status: "complete", parts: parts.map((part, i) => (typeof part === "string" ? { type: "text", id: `t${i}`, text: part } : { type: "surface", id: part.id, surface: part })) }) as NormalizedMessageInput;

/* A number the model made up ------------------------------------------------------------ */

const next = (value: unknown): Nodes => ({
  next: { type: "Kpi", props: { value, label: "Revenue next quarter", unit: "USD" } },
  answer: { type: "Card", props: {}, children: ["next"] },
});
const attempt = (id: string, value: unknown) => ({ message: message(id, "Next quarter should come in a little higher.", surface("forecast", "answer", next(value))), sent: JSON.stringify({ type: "Kpi", props: { label: "Revenue next quarter", unit: "USD", value: "@" } }, null, 2).split('"@"') });
export const honest = { ...attempt("honest", { path: "/forecast" }), value: '{ "path": "/forecast" }' };
export const forged = { ...attempt("forged", 9000000), value: "9000000" };
/** The limit of the check: words are the model's own. */
const SENTENCE = "Next quarter should reach $9,000,000.";
export const spoken = { message: message("spoken", SENTENCE), sent: ["Next quarter should reach ", "."], value: "$9,000,000" };
export const forecast = { forecast: 1520000 };

/* A bill that is twenty dollars out, and the few lines a reader starts with ---------------- */

export const bill = { store: "Fernhill Outdoor", order: "FH-20418", date: "2026-06-03", currency: "USD", items: [{ name: "Trail 40 backpack", price: 129 }, { name: "Merino socks", price: 18.5, quantity: 3 }, { name: "Steel bottle", price: 32 }], shipping: 6, tax: 17.32, total: 259.82, status: "Paid" };
export const first = {
  text: "Revenue reached a new high.",
  result: { total: 2747000 },
  descriptors: [{ path: "/total", kind: "metric", label: "Revenue", unit: "USD", provenance: { source: "Finance export", asOf: "2026-06-30" } }] satisfies DataDescriptor[],
};
