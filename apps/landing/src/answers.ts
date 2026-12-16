/** Everything the page shows, as the engine is given it: plans that point at data, and the data. */
import type { DataDescriptor, NormalizedMessageInput } from "@parergon/react";

type Nodes = Record<string, { type: string; props: object; children?: string[] }>;
const surface = (id: string, rootId: string, nodes: Nodes) => ({ id, revision: 0, rootId, nodes: Object.fromEntries(Object.entries(nodes).map(([key, node]) => [key, { id: key, ...node }])) });
const message = (id: string, ...parts: (string | ReturnType<typeof surface>)[]): NormalizedMessageInput =>
  ({ id, status: "complete", parts: parts.map((part, i) => (typeof part === "string" ? { type: "text", id: `t${i}`, text: part } : { type: "surface", id: part.id, surface: part })) }) as NormalizedMessageInput;

/* The answer in the first frame ------------------------------------------------------- */

const QUARTER: Nodes = {
  answer: { type: "Card", props: {}, children: ["total", "trend"] },
  total: { type: "Kpi", props: { label: "Revenue, January to June", unit: "USD", value: { path: "/months", pipe: [{ sum: "revenue" }] } } },
  trend: { type: "LineChart", props: { title: "By month", unit: "USD", x: "month", xLabel: "Month", y: ["revenue"], labels: ["Revenue"], data: { path: "/months" } } },
};
export const quarter = message("quarter", surface("quarter", "answer", QUARTER));
/** Where the plan says the figures are. */
export const POINTER = '"path": "/months"';
export const JUNE = { start: 522000, low: 200000, high: 900000, step: 1000 };
export const monthsWith = (june: number) => [
  { month: "Jan", revenue: 412000 },
  { month: "Feb", revenue: 398000 },
  { month: "Mar", revenue: 455000 },
  { month: "Apr", revenue: 471000 },
  { month: "May", revenue: 489000 },
  { month: "Jun", revenue: june },
];

/* One answer, as text and as interface -------------------------------------------------- */

export const plans = {
  plans: [
    { plan: "Starter", monthly: 480, seats: 25, support: "Email" },
    { plan: "Team", monthly: 760, seats: 60, support: "Chat, same day" },
    { plan: "Scale", monthly: 1400, seats: 250, support: "Phone, one hour" },
  ],
};
const LEAD = "Forty people need more seats than Starter has, so **Team** is the cheapest plan that fits.";
const CAVEAT = "If you expect to pass 60 people this year, look at Scale before you sign for twelve months. Changing plans part way through starts a new contract.";
export const asText = message(
  "as-text",
  `${LEAD}\n\n- Starter costs $480 a month, for up to 25 seats, with email support\n- Team costs $760 a month, for up to 60 seats, with chat support the same day\n- Scale costs $1,400 a month, for up to 250 seats, with phone support within an hour\n\n${CAVEAT}`,
);
export const asInterface = message(
  "as-interface",
  LEAD,
  surface("plans", "answer", {
    answer: { type: "Card", props: {}, children: ["cost", "support"] },
    cost: { type: "BarChart", props: { title: "Cost each month", unit: "USD", x: "plan", y: ["monthly"], labels: ["Monthly"], data: { path: "/plans" } } },
    support: { type: "Table", props: { caption: "What each plan includes", rows: { path: "/plans" }, columns: [{ key: "plan", label: "Plan" }, { key: "seats", label: "Seats" }, { key: "support", label: "Support" }] } },
  }),
  CAVEAT,
);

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
