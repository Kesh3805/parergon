/** A server we did not write, through the front: `node host/real.mjs <url or command...>` lists its tools. With TOOL and ARGS, calls one and shows all of it. */
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
const what = process.argv.slice(2);
const client = new Client({ name: "real", version: "1" }, { capabilities: { extensions: { "io.modelcontextprotocol/ui": { mimeTypes: ["text/html;profile=mcp-app"] } } } });
await client.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL("../front.mjs", import.meta.url)), ...what], stderr: "ignore" }));
const { tools } = await client.listTools();
console.log(what.join(" "), tools.length, "tools:", tools.filter((t) => process.env.LIST || !process.env.TOOL).map((t) => `${t.name}(${Object.keys(t.inputSchema.properties ?? {}).slice(0, 5)})`).join(", ").slice(0, 700));
if (process.env.TOOL) {
  const r = await client.callTool({ name: process.env.TOOL, arguments: JSON.parse(process.env.ARGS ?? "{}") });
  console.log("RESULT", JSON.stringify(r).length, "chars", JSON.stringify(r).slice(0, 500));
  const s = await client.callTool({ name: "show", arguments: { tool: process.env.TOOL, ...(process.env.FIELDS ? { fields: process.env.FIELDS.split(",") } : {}), ...(process.env.ASK ? { ask: JSON.parse(process.env.ASK) } : {}) } });
  if (process.env.OUT && !s.isError) (await import("node:fs")).writeFileSync(process.env.OUT, JSON.stringify({ question: process.env.Q, result: s }));
  console.log("SHOW", s.isError ? "refused" : "shown", s.content[0].text.slice(0, 1500));
}
await client.close();
