/** Made data that nobody can have seen. The same numbers each time. */
let seed = 20261231;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const of = (list) => list[Math.floor(rnd() * list.length)];
const day = (month, i) => `${month}-${String(1 + (i % 28)).padStart(2, "0")}`;
const CUSTOMERS = ["Aldgate Foods", "Brixen Labs", "Corvo Marine", "Dunmore Mills", "Elsinore Tea", "Fjordline", "Garnet & Sons", "Holloway Print", "Iris Optics", "Juniper Works", "Kestrel Bikes", "Lindqvist"];

export const orders = Object.fromEntries(["2026-08", "2026-09"].map((month, m) => [month, Array.from({ length: 36 }, (_, i) => ({
  order_id: `SO-${4100 + m * 100 + i}`, customer: of(CUSTOMERS), market: of(["Germany", "France", "Poland", "Spain"]), channel: of(["web", "store", "partner"]), placed: day(month, i * 5), amount_eur: Math.round(4000 + rnd() * 90000) / 100, status: rnd() < 0.15 ? "refunded" : "paid",
}))]));
const base = Object.fromEntries(["EU", "US"].map((region) => [region, Array.from({ length: 11 }, (_, i) => ({ month: `2026-${String(i + 1).padStart(2, "0")}`, gross: Math.round(80000 + rnd() * 60000), refunds: Math.round(2000 + rnd() * 9000) }))]));
export const revenue = (region, without) => base[region].map((r) => ({ month: r.month, revenue_usd: without ? r.gross - r.refunds : r.gross }));
export const tickets = Array.from({ length: 42 }, (_, i) => ({ ticket: `T-${900 + i}`, product: of(["Atlas", "Beacon", "Cove"]), priority: of(["high", "normal", "low"]), state: rnd() < 0.45 ? "open" : "closed", opened: day(of(["2026-10", "2026-11", "2026-12"]), Math.floor(rnd() * 28)) }));
export const stock = Array.from({ length: 24 }, (_, i) => ({ sku: `K${300 + i}`, item: `${of(["Oak", "Linen", "Brass", "Clay"])} ${["lamp", "tray", "bowl", "hook", "frame", "stool"][i % 6]} ${i + 1}`, on_hand: Math.floor(rnd() * 90), reorder_at: 15 + Math.floor(rnd() * 25) }));
export const products = Array.from({ length: 10 }, (_, i) => ({ product: `${["Acorn", "Alder", "Amber", "Anise", "Apple", "Arbor", "Arrow", "Ash", "Aspen", "Aster"][i]} chair`, sold: 100 + Math.floor(rnd() * 900) }));
export const phones = Object.fromEntries(CUSTOMERS.map((c, i) => [c, `+44 20 7946 0${String(110 + i * 7)}`]));
