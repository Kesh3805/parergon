/**
 * The sample data live answers are about: a made-up outdoor shop. The browser draws from it, and the Worker tells
 * the model what it is called and never what it says.
 */
const MONTHS = ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06"];
const of = (keys: readonly string[], rows: readonly (readonly (string | number)[])[]): Record<string, string | number>[] => rows.map((row) => Object.fromEntries(keys.map((k, i) => [k, row[i]!])));

export const LIVE_DATA = {
  months: of(["month", "revenue", "orders", "refunds", "visits"], [[118400, 1012, 3100, 40100], [109900, 948, 2700, 38600], [131200, 1120, 3300, 43900], [140800, 1187, 4100, 46200], [152300, 1263, 3900, 48800], [149700, 1235, 5800, 50300]].map((row, i) => [MONTHS[i]!, ...row])),
  regions: of(["region", "revenue", "target", "gap", "orders"], [["North", 291400, 270000, 21400, 2441], ["South", 214600, 240000, -25400, 1822], ["West", 183200, 175000, 8200, 1493], ["East", 113100, 120000, -6900, 1009]]),
  products: of(["name", "category", "price", "sold", "revenue", "returned", "stock"], [
    ["Trail 40 backpack", "Packs", 129, 1612, 207948, 38, 214],
    ["Ridge rain shell", "Clothing", 168, 1104, 185472, 91, 62],
    ["Two-person tent", "Shelter", 249, 655, 163095, 29, 41],
    ["Down sleeping bag", "Shelter", 189, 702, 132678, 17, 18],
    ["Merino socks", "Clothing", 19, 3480, 66120, 22, 1290],
    ["Steel bottle", "Kitchen", 32, 1468, 46976, 9, 530],
  ]),
  deploys: of(["day", "service", "latency", "errors"], [["2026-06-01", "checkout", 182, 0.4], ["2026-06-08", "checkout", 176, 0.3], ["2026-06-15", "checkout", 241, 1.9], ["2026-06-22", "checkout", 188, 0.5], ["2026-06-29", "checkout", 171, 0.3]]),
  tickets: of(["month", "opened", "solved", "hours"], [[212, 205, 9.5], [198, 201, 8.8], [240, 226, 10.1], [251, 243, 9.2], [266, 259, 7.4], [301, 268, 11.6]].map((row, i) => [MONTHS[i]!, ...row])),
};

/** Fields that hold a few fixed words, which the model may filter by. */
export const LIVE_WORDS = ["/regions/region", "/products/category"];
export const LIVE_NOTES = `months, regions and products cover January to June 2026. Money is in USD. There are no costs in the data, so profit cannot be worked out. refunds is money. In regions, gap is revenue less target: below 0 missed the target. In products, stock is how many are left, and under 70 is about to run out. In deploys, latency is in ms at the 95th percentile and errors is in %, after each release. In tickets, hours is the average time to a first reply. A pipe cannot compare one field with another. Call a list "missed", "low" or "best" only when its own filter or sort makes it so; otherwise say what the list is.`;
/** Questions with no recorded answer, offered when they can be answered. */
export const LIVE_ASKS = ["Which regions missed their target?", "What sells best, and what is about to run out?", "Are refunds getting worse?"];
