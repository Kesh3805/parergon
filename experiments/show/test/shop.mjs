/** A server that knows nothing of any of this: tools, and no pages. */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
const server = new McpServer({ name: "shop", version: "1.0.0" });
const rows = (region) => ["Bakery", "Cafe", "Deli", "Florist"].flatMap((customer, i) => ["2026-10-04", "2026-11-09", "2026-12-12"].map((date, m) => ({ id: `INV-${region}-${i}${m}`, customer, date, status: ["paid", "overdue", "draft"][(i + m) % 3], amount_usd: 100.5 * (i + 1) * (m + 1) * (region === "EU" ? 1 : 2) })));
const json = (v) => ({ content: [{ type: "text", text: JSON.stringify(v) }] });
server.registerTool("list_invoices", { description: "Invoices of a region", inputSchema: { region: z.enum(["EU", "US"]) } }, async ({ region }) => json({ invoices: rows(region) }));
server.registerTool("get_note", { description: "A note", inputSchema: {} }, async () => ({ content: [{ type: "text", text: "Closed on Monday. Ring the bell — twice." }] }));
server.registerTool("break", { description: "Fails", inputSchema: {} }, async () => ({ content: [{ type: "text", text: "Down" }], isError: true }));
await server.connect(new StdioServerTransport());
