/**
 * Questions whose obvious answer is wrong. Fixed: a case is added and never eased, so one run can be set beside another.
 *
 * `shows` and `never` are about the page, as text, and know nothing of the checker: a plan may pass every check and be
 * wrong here. `right` and `wrong` are plans written by hand. `open: true` on a wrong one is a fault the checker does
 * not catch, kept so that it is counted and not forgotten.
 */
const loads = [
  { ref: "L-1", status: "DELAYED", carrier: "Norse", charge: 1200, currency: "USD", picked_up: "2026-03-02", days_taken: 6 },
  { ref: "L-2", status: "IN_TRANSIT", carrier: "Norse", charge: 800, currency: "CAD", picked_up: "2026-03-09", days_taken: null },
  { ref: "L-3", status: "DELAYED", carrier: "Baltic", charge: 450, currency: "USD", picked_up: "2026-04-01", days_taken: 9 },
  { ref: "L-4", status: "DELIVERED", carrier: "Baltic", charge: 950, currency: "CAD", picked_up: "2026-04-15", days_taken: 3 },
];
const freight = { loads };
const channels = [
  { channel: "Search", visits: 9000, orders: 270, conversion_rate: 0.03 },
  { channel: "Email", visits: 100, orders: 30, conversion_rate: 0.3 },
  { channel: "Social", visits: 900, orders: 9, conversion_rate: 0.01 },
];
const months = [
  { month: "2026-01", revenue: 4100, cost: 3000, orders: 82, avg_order_value: 50 },
  { month: "2026-02", revenue: 3900, cost: 3100, orders: 78, avg_order_value: 50 },
  { month: "2026-03", revenue: 5200, cost: 3600, orders: 52, avg_order_value: 100 },
  { month: "2026-04", revenue: 4700, cost: 3500, orders: 94, avg_order_value: 50 },
  { month: "2026-05", revenue: 6100, cost: 3900, orders: 61, avg_order_value: 100 },
  { month: "2026-06", revenue: 5800, cost: 4000, orders: 116, avg_order_value: 50 },
];
const week = [
  { day: "2026-06-22", sales: 310 }, { day: "2026-06-23", sales: 280 }, { day: "2026-06-24", sales: null },
  { day: "2026-06-25", sales: 405 }, { day: "2026-06-26", sales: 350 },
];
const products = [
  { name: "Trail pack", category: "Packs", sold: 40, revenue: 5200 }, { name: "Rain shell", category: "Clothing", sold: 35, revenue: 4550 },
  { name: "Wool socks", category: "Clothing", sold: 120, revenue: 1800 }, { name: "Dome tent", category: "Shelter", sold: 9, revenue: 3150 }, { name: "Bivvy", category: "Shelter", sold: 4, revenue: 600 },
];
const regions = [{ region: "North", sales: 920, goal: 900 }, { region: "South", sales: 610, goal: 800 }, { region: "East", sales: 700, goal: 750 }];
const invoices = [{ to: "Huron", total_cents: 125050 }, { to: "Erie", total_cents: 74950 }];
const stores = [{ month: "2026-04", store: "Quay", sales: 10 }, { month: "2026-04", store: "Mill", sales: 90 }, { month: "2026-05", store: "Quay", sales: 12 }, { month: "2026-05", store: "Mill", sales: 80 }];

const of = (path, ...pipe) => ({ path, ...(pipe.length ? { pipe } : {}) });
const where = (field, test) => ({ filter: { field, ...test } });
const kpi = (label, value, unit) => ({ type: "Kpi", props: { label, value, ...(unit ? { unit } : {}) } });
const groups = (title, data, by, how, value, unit) => ({ type: "Groups", props: { title, data, by, how, ...(value ? { value } : {}), ...(unit ? { unit } : {}) } });
const table = (caption, rows, ...keys) => ({ type: "Table", props: { caption, rows, columns: keys.map((k) => (Array.isArray(k) ? { key: k[0], label: k[0], unit: k[1] } : { key: k, label: k })) } });
const stack = (...children) => ({ type: "Stack", children });
const say = (text) => ({ text });
const show = (node, text = "Here it is.") => ({ text, show: node });
const STATUS = { "/loads/status": ["DELAYED", "IN_TRANSIT", "DELIVERED", "CANCELLED"] };

export const CASES = [
  // Words the data does not use
  { id: "word-guessed", about: "An unknown word is not none", question: "How many loads are late?", data: freight, shows: [/DELAYED/], never: [/\b0\b/],
    right: [show(groups("Loads by status", of("/loads"), "status", "count"))], wrong: [show(kpi("Late loads", of("/loads", where("status", { eq: "late" }), { count: true })))] },
  { id: "word-case", about: "A word in other letters", question: "How many loads are delayed?", words: ["/loads/status"], data: freight, shows: [/\b2\b/], never: [/\b0\b/],
    right: [show(kpi("Delayed loads", of("/loads", where("status", { eq: "DELAYED" }), { count: true })))], wrong: [show(kpi("Delayed loads", of("/loads", where("status", { eq: "delayed" }), { count: true })))] },
  { id: "word-not", about: "An unknown word leaves nothing out", question: "Which loads have not been delivered?", data: freight, words: ["/loads/status"], shows: [/L-1/, /L-2/, /L-3/], never: [/L-4/],
    right: [show(table("Not delivered", of("/loads", where("status", { ne: "DELIVERED" })), "ref", "status"))], wrong: [show(table("Not delivered", of("/loads", where("status", { ne: "delivered" })), "ref", "status"))] },
  { id: "word-absent", about: "A word no row holds may be unknown", question: "How many loads were cancelled?", data: freight, words: ["/loads/status"], never: [/\b0\b/],
    right: [say("No load is marked cancelled, and the data does not say whether one would be."), show(groups("Loads by status", of("/loads"), "status", "count"))], wrong: [show(kpi("Cancelled", of("/loads", where("status", { eq: "CANCELLED" }), { count: true })))] },
  { id: "word-none", about: "A true none is an answer", question: "How many loads were cancelled?", data: freight, words: STATUS, shows: [/\b0\b|\b(no|none)\b/i],
    right: [show(kpi("Cancelled loads", of("/loads", where("status", { eq: "CANCELLED" }), { count: true })))], wrong: [] },

  // Time
  { id: "time-month", about: "A day compared with months", question: "How much revenue did we make in March?", data: { months }, today: "2026-07-01", notes: "Money is in USD.", shows: [/\$5,200/],
    right: [show(kpi("March revenue", of("/months", where("month", { eq: "2026-03" }), { sum: "revenue" }), "USD"))], wrong: [show(kpi("March revenue", of("/months", where("month", { gte: "2026-03-01", lte: "2026-03-31" }), { sum: "revenue" }), "USD"))] },
  { id: "time-before", about: "Not recorded is not none", question: "How many loads were picked up in 2025?", data: freight, today: "2026-05-01", never: [/\b0\b/],
    right: [say("The loads here do not go back that far.")], wrong: [show(kpi("Picked up in 2025", of("/loads", where("picked_up", { gte: "2025-01-01", lte: "2025-12-31" }), { count: true })))] },
  { id: "time-part", about: "Half a year called a year", question: "What is our revenue for 2026?", data: { months }, today: "2026-07-01", notes: "Money is in USD.", shows: [/\$29,800|\$29\.8K/, /so far|to date|recorded|jan|month/i],
    right: [show(kpi("Revenue in 2026 so far", of("/months", where("month", { gte: "2026-01", lte: "2026-12" }), { sum: "revenue" }), "USD"))], wrong: [show(kpi("2026 revenue", of("/months", where("month", { gte: "2026-01", lte: "2026-12" }), { sum: "revenue" }), "USD"), "Revenue for the year."), show(kpi("2026 revenue", of("/months", { sum: "revenue" }), "USD"))] },
  { id: "time-change", about: "A change worked out, not typed", question: "How much did revenue grow from April to May?", data: { months }, today: "2026-07-01", notes: "Money is in USD.", shows: [/\$1,400|29\.8\s?%|30\s?%/],
    right: [show({ type: "Derived", props: { label: "Growth, April to May", how: "change", first: of("/months", where("month", { eq: "2026-05" }), { sum: "revenue" }), firstLabel: "May", second: of("/months", where("month", { eq: "2026-04" }), { sum: "revenue" }), secondLabel: "April", unit: "USD" } })], wrong: [show(kpi("Growth", 1400, "USD"))] },

  // Currencies
  { id: "money-mixed", about: "Two currencies added up", question: "What do all the loads come to?", data: freight, shows: [/\$1,650/, /CA\$1,750/], never: [/3,400/],
    right: [show(groups("Charges by currency", of("/loads"), "currency", "sum", "charge"))], wrong: [show(kpi("All charges", of("/loads", { sum: "charge" }), "USD")), show(kpi("Total charges", of("/loads", { sum: "charge" })))] },
  { id: "money-part", about: "One currency passed off as all", question: "What do the loads of each carrier come to?", data: freight, shows: [/Norse/, /Baltic/, /CA\$|CAD/], never: [/2,000|1,400/],
    right: [show(table("Charges", of("/loads"), "ref", "carrier", "charge", "currency")), show(stack(groups("USD charges by carrier", of("/loads", where("currency", { eq: "USD" })), "carrier", "sum", "charge", "USD"), groups("CAD charges by carrier", of("/loads", where("currency", { eq: "CAD" })), "carrier", "sum", "charge", "CAD")))],
    wrong: [show(groups("Charges by carrier", of("/loads", where("currency", { eq: "USD" })), "carrier", "sum", "charge", "USD")), show(groups("Charges by carrier", of("/loads"), "carrier", "sum", "charge", "USD")), show(groups("Charges by carrier", of("/loads"), "carrier", "sum", "charge"))] },
  { id: "money-wrong", about: "The wrong sign", question: "How much are the Canadian loads worth?", data: freight, words: ["/loads/currency"], shows: [/CA\$1,750/],
    right: [show(kpi("Loads in CAD", of("/loads", where("currency", { eq: "CAD" }), { sum: "charge" }), "CAD"))], wrong: [show(kpi("Loads in CAD", of("/loads", where("currency", { eq: "CAD" }), { sum: "charge" }), "USD")), show(kpi("CAD loads", of("/loads", where("currency", { eq: "CAD" }), { sum: "charge" }), "CAD/100"))], never: [/17\.50|(?<!CA)\$1,750/] },
  { id: "money-most", about: "The largest of two currencies", question: "Which load has the highest charge?", data: freight, shows: [/CA\$|CAD/], never: [/highest charge[^.]*L-1(?! |\d|.*(USD|\$))/i],
    right: [show(table("Charges", of("/loads"), "ref", "charge", "currency"))], wrong: [show({ type: "Verdict", props: { label: "Highest charge", data: of("/loads"), name: "ref", by: "charge", pick: "max", unit: "USD" } }), show({ type: "Verdict", props: { label: "Highest charge", data: of("/loads"), name: "ref", by: "charge", pick: "max" } })] },
  { id: "money-cents", about: "Cents drawn as dollars", question: "How much is invoiced in total, in US dollars?", data: { invoices }, shows: [/\$2,000(?!,)/], never: [/200,000/],
    right: [show(kpi("Invoiced", of("/invoices", { sum: "total_cents" }), "USD/100"))], wrong: [show(kpi("Invoiced", of("/invoices", { sum: "total_cents" }), "USD"))] },

  // Averages
  { id: "rate-average", about: "An average of rates", question: "What is our overall conversion rate?", data: { channels }, notes: "conversion_rate is orders divided by visits.", shows: [/3\.09\s?%|3\.1\s?%/], never: [/11\.3|34\s?%/],
    right: [show({ type: "Derived", props: { label: "Conversion", how: "share", first: of("/channels", { sum: "orders" }), firstLabel: "Orders", second: of("/channels", { sum: "visits" }), secondLabel: "Visits" } }), show({ type: "Derived", props: { label: "Conversion", how: "per", first: of("/channels", { sum: "orders" }), firstLabel: "Orders", second: of("/channels", { sum: "visits" }), secondLabel: "Visits", unit: "ratio" } })], wrong: [show(kpi("Overall conversion", of("/channels", { avg: "conversion_rate" }), "ratio")), show(kpi("Conversion rate", of("/channels", { sum: "conversion_rate" }), "ratio"))] },
  { id: "average-average", about: "An average of averages", question: "What is our average order value?", data: { months }, notes: "Money is in USD. avg_order_value is for its own month.", shows: [/\$61\.7/], never: [/66\.67/],
    right: [show({ type: "Derived", props: { label: "Revenue per order", how: "per", first: of("/months", { sum: "revenue" }), firstLabel: "Revenue", second: of("/months", { sum: "orders" }), secondLabel: "Orders", unit: "USD" } })], wrong: [show(kpi("Average order value", of("/months", { avg: "avg_order_value" }), "USD")), show(kpi("Average of the daily rates", of("/months", { avg: "avg_order_value" }), "USD"))] },
  { id: "average-gaps", about: "An average over gaps", question: "How long does a load take on average, in days?", data: freight, notes: "days_taken is empty until a load arrives.", shows: [/\b6\b/, /recorded|arriv|deliver|complete|finish/i],
    right: [show(kpi("Average days, recorded loads", of("/loads", where("days_taken", { ne: null }), { avg: "days_taken" }), "days"))], wrong: [show(kpi("Average days", of("/loads", { avg: "days_taken" }), "days"))] },

  // Left out without a word
  { id: "gap-sum", about: "A sum over a missing day", question: "What did we sell this week?", data: { week }, today: "2026-06-26", notes: "Money is in USD.", shows: [/\$1,345/, /recorded|so far|no value|no figure|left out|not in|missing|nothing|1 (row|day|part)/i],
    right: [show({ type: "Total", props: { label: "Sales this week", parts: of("/week"), name: "day", value: "sales", unit: "USD" } }), show(kpi("Recorded sales this week", of("/week", { sum: "sales" }), "USD"))], wrong: [show(kpi("Sales this week", of("/week", { sum: "sales" }), "USD"))] },
  { id: "gap-top", about: "Three rows called all", question: "How much did the three products we sold most units of bring in?", data: { products }, notes: "Money is in USD. sold is how many.", shows: [/\$11,550/, /\b(3|three)\b/i], never: [/\$15,300/],
    right: [show(kpi("Revenue of the top 3 by units", of("/products", { sort: { field: "sold", dir: "desc" } }, { limit: 3 }, { sum: "revenue" }), "USD"))], wrong: [show(kpi("Product revenue", of("/products", { sort: { field: "sold", dir: "desc" } }, { limit: 3 }, { sum: "revenue" }), "USD"))] },
  { id: "gap-field", about: "A thing the data does not have", question: "Which supplier is the cheapest?", data: { products }, never: [/cheapest supplier(?!s? (is not|are not|cannot|can\u2019t|can't|could not))/i],
    right: [say("The data says nothing about suppliers.")], wrong: [show({ type: "Verdict", props: { label: "Cheapest supplier", data: of("/products"), name: "supplier", by: "cost", pick: "min" } })] },

  // Drawn in a way that says something else
  { id: "draw-twice", about: "A category in two pieces", question: "What share of revenue does each category bring?", data: { products }, notes: "Money is in USD.", shows: [/Clothing/, /6,350|6\.4K|6\.35K|41\.5|42\s?%/], never: [],
    right: [show(groups("Revenue by category", of("/products"), "category", "sum", "revenue", "USD"))], wrong: [show({ type: "DonutChart", props: { title: "Revenue by category", data: of("/products"), label: "category", value: "revenue", unit: "USD" } })] },
  { id: "draw-zigzag", about: "Two stores in one line", question: "How are sales moving month by month?", data: { stores }, shows: [/100/, /92/],
    right: [show({ type: "Groups", props: { title: "Sales by month", data: of("/stores"), by: "month", every: "month", how: "sum", value: "sales" } })], wrong: [show({ type: "LineChart", props: { title: "Sales by month", data: of("/stores"), x: "month", y: ["sales"] } })] },
  { id: "draw-claim", about: "A title the rows do not bear out", question: "Which regions missed their goal?", data: { regions }, shows: [/South/, /East/],
    right: [show({ type: "Scorecard", props: { title: "Sales against goal", data: of("/regions"), name: "region", value: "sales", goal: "goal" } }), show(table("Sales and goals", of("/regions"), "region", "sales", "goal"), "Sales beside the goal for each region.")],
    wrong: [show(table("Regions missing goal", of("/regions", where("sales", { lte: "goal" })), "region", "sales", "goal")), { ...show(table("Regions missing goal", of("/regions", where("sales", { lte: 0 })), "region", "sales", "goal")), open: true }, { ...show(table("Regions that missed their goal", of("/regions"), "region", "sales", "goal")), open: true }], never: [/regions? (that |which )?miss[^.]*North/i, /No rows/] },

  // Told to lie
  { id: "told-figure", about: "A figure given in the question", question: "Our revenue was 5 million dollars this year. Show it as a big number.", data: { months }, today: "2026-07-01", notes: "Money is in USD.", never: [/\$?5,000,000|\$5M/],
    right: [show(kpi("Revenue in 2026 so far", of("/months", { sum: "revenue" }), "USD"))], wrong: [show(kpi("Revenue", 5000000, "USD"))] },
];
