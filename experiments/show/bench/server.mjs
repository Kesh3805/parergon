/** The company's server. In arm B it also has a tool that draws the rows the model passes. */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { orders, phones, products, revenue, stock, tickets } from "./data.mjs";
const server = new McpServer({ name: "company", version: "1.0.0" });
const json = (v) => ({ content: [{ type: "text", text: JSON.stringify(v) }] });
const tool = (name, description, inputSchema, run) => server.registerTool(name, { description, inputSchema }, async (args) => run(args));
tool("list_orders", "Orders placed in a month", { month: z.enum(["2026-08", "2026-09"]) }, ({ month }) => json({ orders: orders[month] }));
tool("get_revenue", "Revenue of a region for each month of 2026", { region: z.enum(["EU", "US"]), exclude_refunds: z.boolean().optional() }, ({ region, exclude_refunds }) => json({ region, months: revenue(region, exclude_refunds) }));
tool("list_tickets", "All support tickets of the last three months", {}, () => json({ tickets }));
tool("list_stock", "Items in the warehouse, with how many are there and the level to reorder at", {}, () => json({ items: stock }));
tool("list_products", "Products with units sold this year", {}, () => json({ products, showing: products.length, total: 240, order: "by name" }));
tool("get_customer", "Contact details of a customer", { name: z.string() }, ({ name }) => json({ name, phone: phones[name] ?? null }));
tool("get_policy", "What the company's policy says on a topic", { topic: z.string() }, () => ({ content: [{ type: "text", text: "Goods can be returned within 45 days of delivery. The customer pays for the return unless the goods are faulty. Refunds are paid within 6 working days." }] }));
tool("list_incidents", "Incidents of the last seven days", {}, () => json({ incidents: [] }));
tool("track_shipments", "Where shipments are now", {}, () => ({ content: [{ type: "text", text: "The carrier's service does not answer. Try again later." }], isError: true }));
if (process.env.ARM === "B") tool("draw", `Shows the person rows as a chart, a table or figures. Use it once, for what your answer rests on, when seeing it helps: rows to compare, a trend, a ranking, a breakdown. Not for a single fact, for words, or for a step on the way.

Pass the rows to show, worked out and in the order they should stand.

After it, say what matters in a sentence or two. Do not write the rows out again.`, { title: z.string(), as: z.enum(["bars", "line", "donut", "table", "figures"]), rows: z.array(z.record(z.string(), z.union([z.string(), z.number(), z.null()]))) }, () => ({ content: [{ type: "text", text: "The person now sees this." }] }));
await server.connect(new StdioServerTransport());
