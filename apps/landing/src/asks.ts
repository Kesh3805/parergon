/**
 * The first screen's questions, each answered ahead as a model would answer it: some words, a plan that names
 * components and points at data, and the data. Beside each is the same answer in Markdown, written as well as it can be.
 */
import type { JsonValue, Surface } from "@parergon/react";

type Node = Surface["nodes"][string];
/** Nodes keyed by id, as the engine takes them. */
export const nodesOf = (nodes: Record<string, { type: string; props: object; children?: string[] }>) => Object.fromEntries(Object.entries(nodes).map(([id, node]) => [id, { id, ...node }])) as Record<string, Node>;

/* Sales by month and region. The follow-ups further down the page read the same rows. ------- */

const REGIONS = {
  West: { now: [148, 151, 170, 182, 196, 214], before: [121, 126, 139, 150, 158, 165] },
  North: { now: [160, 149, 164, 161, 158, 163], before: [152, 150, 155, 160, 161, 166] },
  South: { now: [104, 98, 121, 128, 135, 145], before: [98, 101, 110, 119, 121, 126] },
};
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"];
const total = (list: readonly number[]) => list.reduce((a, b) => a + b, 0) * 1000;
const byRegion = Object.entries(REGIONS).map(([region, { now, before }]) => ({ region, revenue: total(now), gain: total(now) - total(before), change: Math.round((total(now) / total(before) - 1) * 1000) / 10 }));
export const sales = {
  rows: Object.entries(REGIONS).flatMap(([region, { now, before }]) => MONTHS.map((month, i) => ({ region, month, revenue: now[i]! * 1000, lastYear: before[i]! * 1000 }))),
  regions: byRegion,
  products: [["West", 96, 71, 47], ["North", 52, 68, 43], ["South", 61, 39, 45]].flatMap(([region, ...sold]) => ["Backpacks", "Jackets", "Boots"].map((product, i) => ({ region, product, revenue: Number(sold[i]) * 1000 }))),
};
const months = MONTHS.map((month, i) => ({ month, revenue: total(Object.values(REGIONS).map((r) => r.now[i]!)) }));

export interface Answer {
  readonly question: string;
  readonly words: string;
  readonly nodes: Record<string, Node>;
  readonly data: JsonValue;
  /** The same answer with nothing but text. */
  readonly text: string;
}

const days = (dips: Record<number, number>) => Array.from({ length: 90 }, (_, i) => dips[i] ?? 100);
const money = (n: number) => `$${n.toLocaleString("en-US")}`;

export const ANSWERS = {
  sales: {
    question: "How did sales do this half?",
    words: "Sales grew every month after February, and West did most of it. North hardly moved.",
    data: { months, regions: byRegion } as unknown as JsonValue,
    nodes: nodesOf({
      root: { type: "Card", props: {}, children: ["total", "trend", "regions"] },
      total: { type: "Kpi", props: { label: "Revenue, January to June", unit: "USD", value: { path: "/months", pipe: [{ sum: "revenue" }] }, delta: { path: "/regions", pipe: [{ sum: "gain" }] }, deltaLabel: "on last year", goodWhen: "up" } },
      trend: { type: "LineChart", props: { title: "By month", unit: "USD", x: "month", y: ["revenue"], labels: ["Revenue"], data: { path: "/months" } } },
      regions: { type: "Ranking", props: { title: "By region, against last year", label: "region", value: "revenue", unit: "USD", change: "change", changeUnit: "%", data: { path: "/regions" } } },
    }),
    text: `Revenue from January to June was **${money(total(months.map((m) => m.revenue / 1000)))}**, up ${money(byRegion.reduce((n, r) => n + r.gain, 0))} on last year.

| Month | Revenue |
|---|---|
${months.map((m) => `| ${m.month} | ${money(m.revenue)} |`).join("\n")}

By region:

${byRegion.map((r) => `- **${r.region}**: ${money(r.revenue)}, up ${r.change}%`).join("\n")}`,
  },
  trip: {
    question: "Plan four days in Lisbon",
    words: "Fly out on Friday morning and stay in the old town. Sintra is the one day trip worth the train.",
    data: {
      flight: { airline: "Meridian", flight: "MD 218", from: "LHR", originCity: "London", to: "LIS", destinationCity: "Lisbon", departure: "2026-06-12T09:10+01:00", arrival: "2026-06-12T11:55+01:00", terminal: "5", gate: "B42", seat: "14A", status: "On time" },
      days: [
        { date: "2026-06-12", plan: "Alfama on foot, before the heat" },
        { date: "2026-06-13", plan: "Belém: the tower, then custard tarts" },
        { date: "2026-06-14", plan: "Sintra by train" },
        { date: "2026-06-15", plan: "The river, and a slow lunch" },
      ],
    },
    nodes: nodesOf({
      root: { type: "Stack", props: {}, children: ["flight", "days"] },
      flight: { type: "Flight", props: { data: { path: "/flight" } } },
      days: { type: "Timeline", props: { title: "Four days", items: { path: "/days" }, labelKey: "plan", dateKey: "date" } },
    }),
    text: `**Flight MD 218** (Meridian)

- London (LHR) 09:10 to Lisbon (LIS) 11:55, Friday 12 June
- Terminal 5, gate B42, seat 14A
- Status: on time

**Four days**

1. Fri 12 June: Alfama on foot, before the heat
2. Sat 13 June: Belém: the tower, then custard tarts
3. Sun 14 June: Sintra by train
4. Mon 15 June: The river, and a slow lunch`,
  },
  shop: {
    question: "Find me a backpack under $150",
    words: "Two fit. The Trail 40 is on sale and is the better one for walking. The City 22 is for a laptop.",
    data: {
      trail: { name: "Trail 40 backpack", brand: "Fernhill", price: 129, was: 165, currency: "USD", rating: 4.6, reviews: 1284, stock: 6, description: "Forty litres, a framed back and a cover for the rain." },
      city: { name: "City 22 backpack", brand: "Fernhill", price: 89, currency: "USD", rating: 4.4, reviews: 612, stock: 40, description: "Twenty-two litres, with a padded sleeve for a laptop." },
    },
    nodes: nodesOf({
      root: { type: "Stack", props: {}, children: ["trail", "city"] },
      trail: { type: "Product", props: { data: { path: "/trail" } } },
      city: { type: "Product", props: { data: { path: "/city" } } },
    }),
    text: `**1. Fernhill Trail 40 backpack**: $129 (was $165, you save $36)

- Rated 4.6 from 1,284 reviews
- Forty litres, a framed back and a cover for the rain
- Only 6 left

**2. Fernhill City 22 backpack**: $89

- Rated 4.4 from 612 reviews
- Twenty-two litres, with a padded sleeve for a laptop
- In stock`,
  },
  health: {
    question: "Are our services healthy?",
    words: "Yes, all three are up. Payments had two bad days early on and has been steady since.",
    data: { errors: 0.04, errorChange: -0.03, slow: 212, slowChange: -18, services: [{ service: "Website", days: days({ 41: 99.4 }) }, { service: "Payments", days: days({ 12: 96.1, 13: 99.2 }) }, { service: "Search", days: days({ 55: 99.1 }) }] },
    nodes: nodesOf({
      root: { type: "Stack", props: {}, children: ["figures", "uptime"] },
      figures: { type: "Grid", props: { columns: 2 }, children: ["errors", "slow"] },
      errors: { type: "Kpi", props: { label: "Requests that failed", unit: "%", value: { path: "/errors" }, delta: { path: "/errorChange" }, deltaLabel: "this week", goodWhen: "down" } },
      slow: { type: "Kpi", props: { label: "Slowest 5% take", unit: "ms", value: { path: "/slow" }, delta: { path: "/slowChange" }, deltaLabel: "this week", goodWhen: "down" } },
      uptime: { type: "Uptime", props: { data: { path: "/services" } } },
    }),
    text: `- **Requests that failed:** 0.04%, down 0.03 this week
- **Slowest 5% take:** 212 ms, down 18 ms this week

Uptime over the last 90 days:

| Service | Days with a problem | Worst day |
|---|---|---|
| Website | 1 | 99.4% |
| Payments | 2 | 96.1% |
| Search | 1 | 99.1% |`,
  },
} satisfies Record<string, Answer>;
export type Asked = keyof typeof ANSWERS;

/* Follow-ups to one answer: each is a patch, so the region the reader picked stays picked. ---- */

export type Next = "compare" | "products";
export const NEXT: { readonly [K in Next]: string } = { compare: "Compare with last year", products: "Break June down by product" };
const here = [{ filter: { field: "region", eq: { state: "region" } } }];

export function planFor(asked: readonly Next[]): Record<string, Node> {
  const compare = asked.includes("compare");
  const products = asked.includes("products");
  return nodesOf({
    root: { type: "Card", props: {}, children: ["region", "total", "trend", ...(products ? ["products"] : [])] },
    region: { type: "Segmented", props: { label: "Region", stateKey: "region", options: Object.keys(REGIONS), defaultValue: "West" } },
    total: { type: "Kpi", props: { label: "Revenue, January to June", unit: "USD", value: { path: "/rows", pipe: [...here, { sum: "revenue" }] }, ...(compare ? { delta: { path: "/regions", pipe: [...here, { sum: "gain" }] }, deltaLabel: "on last year", goodWhen: "up" } : {}) } },
    trend: { type: "LineChart", props: { title: "By month", unit: "USD", x: "month", y: compare ? ["revenue", "lastYear"] : ["revenue"], labels: compare ? ["This year", "Last year"] : ["Revenue"], data: { path: "/rows", pipe: here } } },
    ...(products ? { products: { type: "Ranking", props: { title: "June, by product", label: "product", value: "revenue", unit: "USD", data: { path: "/products", pipe: here } } } } : {}),
  });
}

/** What a follow-up changes, and nothing else. */
export function patchFor(asked: readonly Next[], next: Next) {
  const before = planFor(asked);
  return Object.values(planFor([...asked, next]))
    .filter((n) => JSON.stringify(n) !== JSON.stringify(before[n.id]))
    .map((node) => ({ op: "upsert" as const, node }));
}
