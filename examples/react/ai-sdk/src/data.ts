/** Stands in for your database. Nothing a model writes ever gets in here. */
export const NOTES = "Money is in USD. month is YYYY-MM. In products, stock is how many are left.";

export async function lookUp() {
  return {
    months: [
      { month: "2026-04", revenue: 42100, orders: 611 },
      { month: "2026-05", revenue: 45800, orders: 640 },
      { month: "2026-06", revenue: 43950, orders: 598 },
    ],
    products: [
      { name: "Trail backpack", category: "Packs", sold: 212, stock: 34 },
      { name: "Rain shell", category: "Clothing", sold: 180, stock: 12 },
      { name: "Wool socks", category: "Clothing", sold: 421, stock: 260 },
    ],
  };
}
export type Shop = Awaited<ReturnType<typeof lookUp>>;
