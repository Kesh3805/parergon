/** Stands in for your database: two years of orders, far more than belongs in a prompt. Made up. */
import type { Terms } from "@parergon/react/ask/server";
const pick = <T,>(list: readonly T[], n: number): T => list[n % list.length]!;
const mixed = (i: number) => ((i + 11) * 7919) % 9973;

export async function listOrders() {
  return {
    currency: "EUR",
    orders: Array.from({ length: 4000 }, (_, i) => {
      const r = mixed(i);
      const day = new Date(Date.UTC(2025, 0, 1 + Math.floor((i / 4000) * 700)));
      const amount = 18 + (r % 140) + (day.getUTCMonth() >= 10 ? 26 : 0);
      return { order: 10_001 + i, placed_at: day.toISOString().slice(0, 10), market: pick(["Germany", "Germany", "France", "Spain", "Italy", "Poland"], r), channel: pick(["Web", "Web", "App", "Shop"], r + i), category: pick(["Packs", "Clothing", "Shoes", "Tents"], r >> 3), amount, refund: r % 29 === 0 ? amount : 0 };
    }),
  };
}

export async function listStock() {
  return {
    products: [
      { product: "Trail backpack", category: "Packs", on_hand: 34, reorder_level: 40, days_to_arrive: 12 },
      { product: "Rain shell", category: "Clothing", on_hand: 12, reorder_level: 25, days_to_arrive: 21 },
      { product: "Wool socks", category: "Clothing", on_hand: 260, reorder_level: 80, days_to_arrive: 7 },
      { product: "Ridge boots", category: "Shoes", on_hand: 51, reorder_level: 30, days_to_arrive: 30 },
      { product: "Two-person tent", category: "Tents", on_hand: 9, reorder_level: 10, days_to_arrive: 45 },
    ],
  };
}

/** What the shop means by its own words. "Sales" alone could be either, so the person is asked which. */
export const TERMS: Terms = {
  "net sales": { of: { minus: ["amount", "refund"] } },
  "gross sales": { of: "amount" },
  sales: { readings: ["net sales", "gross sales"], also: ["revenue"] },
  "big order": { where: [{ field: "amount", atLeast: 150 }] },
};
