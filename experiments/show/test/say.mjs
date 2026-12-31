/**
 * The front from a command line, for an agent that has only a shell: `node test/say.mjs <session file> <tool> '<json>'`.
 * The calls of a session are made again each time, so what the front remembers is the same.
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
const [file, name, json = "{}"] = process.argv.slice(2);
const at = (p) => fileURLToPath(new URL(p, import.meta.url));
const client = new Client({ name: "say", version: "1" });
await client.connect(new StdioClientTransport({ command: process.execPath, args: [at("../front.mjs"), "--always", process.execPath, at("./shop.mjs")] }));
if (name === "tools") console.log(JSON.stringify((await client.listTools()).tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })), null, 1));
else {
  const calls = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : [];
  for (const c of calls) await client.callTool(c);
  calls.push({ name, arguments: JSON.parse(json) });
  const { content, isError } = await client.callTool(calls.at(-1));
  writeFileSync(file, JSON.stringify(calls));
  console.log(`${isError ? "ERROR " : ""}${content.map((c) => c.text).join("\n")}`);
}
await client.close();
