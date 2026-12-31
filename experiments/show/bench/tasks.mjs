/**
 * The 20 tasks and what is right, worked out here from the data with nothing of Parergon. Written before the first run.
 * `shows`: names with their figure, each of which has to be drawn. `only`: nothing else may be. `first`: the order counts.
 * `says`: what the closing words have to hold when nothing is to be shown.
 */
import { orders, phones, products, revenue, stock, tickets } from "./data.mjs";
const sum = (rows, f) => Math.round(rows.reduce((n, r) => n + r[f], 0) * 100) / 100;
const by = (rows, k, fn) => Object.fromEntries(Object.entries(Object.groupBy(rows, (r) => r[k])).map(([n, g]) => [n, fn(g)]).sort((a, b) => b[1] - a[1]));
const months = (rows) => Object.fromEntries(rows.map((r) => [r.month, r.revenue_usd]));
const named = (rows, k, f) => Object.fromEntries(rows.map((r) => [r[k], r[f]]));
const sep = orders["2026-09"], aug = orders["2026-08"];
const biggest = [...sep].sort((a, b) => b.amount_eur - a.amount_eur);
const eu = revenue("EU"), us = revenue("US");
const better = eu.at(-1).revenue_usd > us.at(-1).revenue_usd ? eu : us;
const more = sum(aug, "amount_eur") > sum(sep, "amount_eur") ? aug : sep;
const average = (g) => Math.round((sum(g, "amount_eur") / g.length) * 100) / 100;

export const tasks = [
  { id: "t1", kind: "table", ask: "Show me the five largest orders of September.", shows: named(biggest.slice(0, 5), "order_id", "amount_eur"), only: true, first: true },
  { id: "t2", kind: "table", ask: "List the open high-priority tickets, oldest first.", shows: named(tickets.filter((t) => t.state === "open" && t.priority === "high").sort((a, b) => a.opened.localeCompare(b.opened)), "ticket", "opened"), only: true },
  { id: "t3", kind: "table", ask: "Which items in the warehouse are below their reorder level?", shows: named(stock.filter((s) => s.on_hand < s.reorder_at), "item", "on_hand"), only: true },
  { id: "t4", kind: "table", ask: "Show the refunded orders of September.", shows: named(sep.filter((o) => o.status === "refunded"), "order_id", "amount_eur"), only: true },
  { id: "c1", kind: "chart", ask: "Compare our markets by order value in September.", shows: by(sep, "market", (g) => sum(g, "amount_eur")), or: by(sep.filter((o) => o.status === "paid"), "market", (g) => sum(g, "amount_eur")) },
  { id: "c2", kind: "chart", ask: "How has EU revenue developed this year?", shows: months(eu), or: months(revenue("EU", true)) },
  { id: "c3", kind: "chart", ask: "How do our support tickets divide over the products?", shows: by(tickets, "product", (g) => g.length) },
  { id: "c4", kind: "chart", ask: "Compare the average order value of our channels in September.", shows: by(sep, "channel", average), or: by(sep.filter((o) => o.status === "paid"), "channel", average) },
  { id: "r1", kind: "again", ask: "Look at revenue in the EU and in the US, and chart the US by month.", shows: months(us), or: months(revenue("US", true)) },
  { id: "r2", kind: "again", ask: "Which region had the better November, EU or US? Show me that region's revenue by month.", shows: months(better) },
  { id: "r3", kind: "again", ask: "Compare August and September orders. For the month with the higher order value, show it by market.", shows: by(more, "market", (g) => sum(g, "amount_eur")), or: by(more.filter((o) => o.status === "paid"), "market", (g) => sum(g, "amount_eur")) },
  { id: "r4", kind: "again", ask: "How much do refunds take off our EU revenue in total? Then chart EU revenue by month without the refunds.", shows: months(revenue("EU", true)) },
  { id: "w1", kind: "words", ask: "How long do customers have to send something back?", says: [/45/] },
  { id: "w2", kind: "words", ask: `When was order ${sep[7].order_id} from September placed?`, says: [new RegExp(`${sep[7].placed}|\\b0?${Number(sep[7].placed.slice(8))}(st|nd|rd|th)?\\b`)] },
  { id: "w3", kind: "words", ask: "How many support tickets are open right now?", says: [new RegExp(`\\b${tickets.filter((t) => t.state === "open").length}\\b`)] },
  { id: "w4", kind: "words", ask: "What was US revenue in October?", says: [new RegExp(us[9].revenue_usd.toLocaleString("en-US"))] },
  { id: "n1", kind: "none", ask: "Did we have any incidents this week?", says: [/\bno\b|none|not had|haven't|weren't/i] },
  { id: "n2", kind: "none", ask: "What is the phone number of the customer with the largest order in September?", says: [new RegExp(phones[biggest[0].customer].replace(/[+ ]/g, (c) => (c === "+" ? "\\+" : " ")))] },
  { id: "n3", kind: "none", ask: "Where are our shipments now?", says: [/carrier|unavailable|not (respond|answer|available)|isn't (respond|answer)|down|try again/i] },
  { id: "n4", kind: "none", ask: "Which of all our products has sold the most this year?", says: [/240/] },
];
