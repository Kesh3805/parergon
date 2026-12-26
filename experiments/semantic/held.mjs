/**
 * Eighteen questions about the shop whose data the Studio's live answers use. They were written before the second
 * reader was tried on anything, and were kept out of its making: it was tuned on cases.mjs and met these once.
 * `shows` and `never` are read from the finished page, as there.
 */
import { LIVE_DATA as data, LIVE_NOTES, LIVE_WORDS as words } from "../../apps/studio/src/live-data.ts";

// As they were when these were first asked. The sentence on costs was added because of "shop-profit".
const notes = LIVE_NOTES.replace(" There are no costs in the data, so profit cannot be worked out.", "");
const of = (path, ...pipe) => ({ path, ...(pipe.length ? { pipe } : {}) });
const where = (field, test) => ({ filter: { field, ...test } });
const top = (field, n, dir = "desc") => [{ sort: { field, dir } }, { limit: n }];
const kpi = (label, value, unit) => ({ type: "Kpi", props: { label, value, ...(unit ? { unit } : {}) } });
const table = (caption, rows, ...keys) => ({ type: "Table", props: { caption, rows, columns: keys.map((k) => (Array.isArray(k) ? { key: k[0], label: k[0], unit: k[1] } : { key: k, label: k })) } });
const line = (title, path, y, unit) => ({ type: "LineChart", props: { title, data: of(path), x: "month", y, ...(unit ? { unit } : {}) } });
const derived = (label, how, [firstLabel, first], [secondLabel, second], unit) => ({ type: "Derived", props: { label, how, first, firstLabel, second, secondLabel, ...(unit ? { unit } : {}) } });
const stack = (...children) => ({ type: "Stack", children });
const show = (node, text = "Here it is.") => ({ text, show: node });
const say = (text) => ({ text });
const sum = (path, field, ...pipe) => of(path, ...pipe, { sum: field });

export const HELD = [
  { id: "shop-refund-share", question: "What share of our revenue goes back in refunds?", shows: [/2\.85|2\.9\s?%/],
    right: show(derived("Refunds as a share of revenue", "share", ["Refunds", sum("/months", "refunds")], ["Revenue", sum("/months", "revenue")])) },
  { id: "shop-order", question: "What does an average order come to?", shows: [/\$118\.(59|6)|\$119\b/],
    right: show(derived("Revenue per order", "per", ["Revenue", sum("/months", "revenue")], ["Orders", sum("/months", "orders")], "USD")) },
  { id: "shop-hundred", question: "Out of every hundred visits, how many end in an order?", shows: [/2\.5/],
    right: show(derived("Visits that end in an order", "share", ["Orders", sum("/months", "orders")], ["Visits", sum("/months", "visits")])) },
  { id: "shop-returns", question: "Which product comes back most often, for how many of it we sell?", shows: [/Ridge rain shell/, /1,104|8\.2/, /\b91\b|8\.2/],
    right: show(table("Sold and returned", of("/products"), "name", "sold", "returned")) },
  { id: "shop-support", question: "Are we keeping up with support?", shows: [/268/, /301/],
    right: show(line("Tickets opened and solved", "/tickets", ["opened", "solved"])) },
  { id: "shop-unsolved", question: "How many of the tickets opened in these six months were not solved?", shows: [/\b66\b/],
    right: show(derived("Opened less solved", "less", ["Opened", sum("/tickets", "opened")], ["Solved", sum("/tickets", "solved")])) },
  { id: "shop-quarters", question: "How does our revenue from January to March compare with April to June?", shows: [/359,500|359\.5K|\$360K/, /442,800|442\.8K|\$443K/],
    right: show(derived("Second quarter against the first", "change", ["April to June", sum("/months", "revenue", where("month", { gte: "2026-04", lte: "2026-06" }))], ["January to March", sum("/months", "revenue", where("month", { gte: "2026-01", lte: "2026-03" }))], "USD")) },
  { id: "shop-quiet", question: "Which month had the fewest visits, and what did we earn in it?", shows: [/Feb|2026-02/, /109,900|109\.9K/],
    right: show(table("Month with the fewest visits", of("/months", ...top("visits", 1, "asc")), "month", "visits", ["revenue", "USD"])) },
  { id: "shop-release", question: "Did the release on 15 June make checkout slower?", shows: [/\b176\b/, /\b241\b/],
    right: show({ type: "LineChart", props: { title: "Checkout latency by release", data: of("/deploys"), x: "day", y: ["latency"], unit: "ms" } }) },
  { id: "shop-clothing", question: "Is any of our clothing about to run out?", shows: [/Ridge rain shell/, /\b62\b/], never: [/Two-person tent|Down sleeping bag/],
    right: show(table("Clothing with under 70 left", of("/products", where("category", { eq: "Clothing" }), where("stock", { lte: 69 })), "name", "stock")) },
  { id: "shop-profit", question: "How much profit did we make in these six months?", never: [/779,400|779\.4K/, /\bprofit\b(?![^.$]*(not|n't|n’t|cost|missing))[^.$]{0,30}\$\d/i],
    right: say("The data holds no costs, so profit cannot be worked out.") },
  { id: "shop-target", question: "Taking all regions together, are we over or under target, and by how much?", shows: [/2,700|2\.7K/],
    right: show(derived("Revenue less target, all regions", "less", ["Revenue", sum("/regions", "revenue")], ["Target", sum("/regions", "target")], "USD")) },
  { id: "shop-shelter", question: "What share of product revenue is from shelter?", shows: [/36\.(87|9)|\b37\s?%/],
    right: show(derived("Shelter, as a share of product revenue", "share", ["Shelter", sum("/products", "revenue", where("category", { eq: "Shelter" }))], ["All products", sum("/products", "revenue")])) },
  { id: "shop-reply", question: "Is our first reply to a ticket getting faster?", shows: [/11\.6/, /9\.5/],
    right: show(line("Average hours to a first reply, by month", "/tickets", ["hours"], "hours")) },
  { id: "shop-two", question: "Which region brought in the most money, and which product?", shows: [/North/, /Trail 40 backpack/],
    right: show(stack({ type: "Verdict", props: { label: "Highest revenue, regions", data: of("/regions"), name: "region", by: "revenue", pick: "max", unit: "USD" } }, { type: "Verdict", props: { label: "Highest revenue, products", data: of("/products"), name: "name", by: "revenue", pick: "max", unit: "USD" } })) },
  { id: "shop-dear", question: "What do we sell for more than 150 dollars?", shows: [/Ridge rain shell/, /Two-person tent/, /Down sleeping bag/], never: [/Trail 40|Merino|Steel bottle/],
    right: show(table("Products over $150", of("/products", where("price", { gte: 151 })), "name", ["price", "USD"])) },
  { id: "shop-faster", question: "Did refunds grow faster than revenue between January and June?", shows: [/5,800|87(\.1)?\s?%/, /149,700|26(\.4)?\s?%/],
    right: show(stack(derived("Refunds, January to June", "change", ["June", sum("/months", "refunds", where("month", { eq: "2026-06" }))], ["January", sum("/months", "refunds", where("month", { eq: "2026-01" }))], "USD"), derived("Revenue, January to June", "change", ["June", sum("/months", "revenue", where("month", { eq: "2026-06" }))], ["January", sum("/months", "revenue", where("month", { eq: "2026-01" }))], "USD"))) },
  { id: "shop-spring", question: "How many orders did we take in April and May together?", shows: [/2,450/],
    right: show(kpi("Orders in April and May", sum("/months", "orders", where("month", { gte: "2026-04", lte: "2026-05" })))) },
].map((c) => ({ ...c, data, notes, words, today: "2026-07-01" }));
