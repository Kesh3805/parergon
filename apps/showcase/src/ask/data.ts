/** Three results as a tool would return them. Made up. */
import type { Terms } from "@parergon/react/ask";

const pick = <T,>(list: readonly T[], n: number): T => list[n % list.length]!;

const bill = {
  currency: "USD",
  services: [
    { service: "Compute", team: "Platform", last_month: 8210, this_month: 8640 },
    { service: "Storage", team: "Platform", last_month: 2040, this_month: 3890 },
    { service: "Database", team: "Platform", last_month: 3120, this_month: 3180 },
    { service: "Network", team: "Platform", last_month: 1460, this_month: 1190 },
    { service: "Search", team: "Product", last_month: 1730, this_month: 2010 },
    { service: "Email", team: "Product", last_month: 410, this_month: 395 },
    { service: "Warehouse", team: "Data", last_month: 2650, this_month: 3460 },
    { service: "Pipelines", team: "Data", last_month: 980, this_month: 1040 },
  ],
};

const markets = ["Germany", "France", "Spain", "Italy", "Poland"];
const orders = {
  currency: "EUR",
  orders: Array.from({ length: 240 }, (_, i) => {
    const r = ((i + 3) * 7919) % 997;
    const market = pick(markets, r % 11 < 5 ? 0 : r);
    const month = 7 + Math.floor(i / 48);
    const paid = 2400 + ((r * 37) % 9600) + (month === 10 ? 1900 : 0);
    return { order: 40210 + i, placed_at: `2026-${String(month).padStart(2, "0")}-${String(1 + ((i * 5) % 28)).padStart(2, "0")}`, market, channel: pick(["Web", "Web", "App", "Shop"], r + i), items: 1 + (r % 5), paid_cents: paid, refund_cents: r % 13 === 0 ? paid : r % 17 === 0 ? 900 : 0 };
  }),
};

const queues = ["Billing", "Login", "Delivery", "Bugs"];
const support = {
  tickets: Array.from({ length: 84 }, (_, i) => {
    const r = ((i + 5) * 6151) % 991;
    const queue = pick(queues, r % 7 < 3 ? 2 : r);
    const open = i > 71 && r % 3 !== 0;
    return { ticket: 9100 + i, queue, priority: pick(["Normal", "Normal", "High", "Urgent"], r), agent: pick(["Mara", "Jonas", "Ines", "Tom"], r + 1), opened_at: `2026-${i < 40 ? "10" : "11"}-${String(1 + ((i * 3) % 28)).padStart(2, "0")}`, hours_to_close: open ? null : Math.round((2 + (r % 46) + (queue === "Delivery" ? 14 : 0)) * 10) / 10 };
  }),
};

export interface Example {
  readonly id: string;
  readonly name: string;
  readonly tool: string;
  readonly today: string;
  readonly data: object;
  readonly questions: readonly string[];
  /** What this team means by its own words. */
  readonly terms?: Terms;
}
export const EXAMPLES: readonly Example[] = [
  { id: "bill", name: "Cloud bill", tool: "get_cloud_costs", today: "2026-11-30", data: bill, questions: ["What changed since last month?", "Leave out Storage", "Which team spends the most now?", "How is this month split between services?", "Why did Storage go up?"] },
  { id: "orders", name: "Orders", tool: "list_orders", today: "2026-11-30", data: orders, terms: { "net sales": { of: { minus: ["paid_cents", "refund_cents"] } }, "gross sales": { of: "paid_cents" }, sales: { readings: ["net sales", "gross sales"] } }, questions: ["How did net sales go over the months?", "Which market has the highest sales, leaving out Germany?", "Net sales by market in October", "And compared with September?", "How many orders were fully refunded?", "Who is our best market?"] },
  { id: "support", name: "Support tickets", tool: "search_tickets", today: "2026-11-30", data: support, questions: ["How long does a ticket take to close, by queue?", "Only the urgent ones", "How many are still open?", "Which agents closed more than 15 tickets?", "How many tickets will we get in December?"] },
];
