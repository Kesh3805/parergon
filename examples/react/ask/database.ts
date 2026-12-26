/** The shop's orders as a table. SQLite is in Node; `query` is the only line that knows which driver it is. */
import { openTable, type Table } from "@parergon/react/ask/sql";
import { DatabaseSync } from "node:sqlite";
import { listOrders, TERMS } from "./src/shop.ts";

const db = new DatabaseSync(":memory:");
db.exec("CREATE TABLE orders (order_id INTEGER, shop_id INTEGER, placed_at TEXT, market TEXT, channel TEXT, category TEXT, amount REAL, refund REAL)");
const put = db.prepare("INSERT INTO orders VALUES (?, 1, ?, ?, ?, ?, ?, ?)");
for (const o of (await listOrders()).orders) put.run(o.order, o.placed_at, o.market, o.channel, o.category, o.amount, o.refund);

const orders: Table = {
  name: "orders",
  columns: {
    order_id: { is: "id" },
    placed_at: { is: "date" },
    market: { is: "name" },
    channel: { is: "name" },
    category: { is: "name" },
    amount: { is: "figure", unit: "EUR", about: "Paid by the customer, before refunds" },
    refund: { is: "figure", unit: "EUR" },
  },
  terms: TERMS,
};

/** For whoever is asking. Take `shop_id` from your session, never from the request. */
export const openOrders = () => openTable({ table: orders, dialect: "sqlite", only: { shop_id: 1 }, today: "2026-12-01", query: (sql, params) => db.prepare(sql).all(...params) });
