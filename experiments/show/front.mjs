#!/usr/bin/env node
/**
 * Stands in front of a server of the Model Context Protocol: `node front.mjs npx -y some-server --its-options`, or
 * `node front.mjs https://example.com/mcp` for one that needs no sign-in.
 * Every line goes through as it came. Three things are added: a tool, the page it is drawn on, and a memory of results.
 */
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { createShow, describe, VIEW } from "./src/show.mjs";

const UI = "io.modelcontextprotocol/ui";
const PAGE = "text/html;profile=mcp-app";
const args = process.argv.slice(2);
/** For a chat app that shows such pages and does not say so. */
const always = args[0] === "--always" && !!args.shift();
if (!args.length) {
  process.stderr.write("Say which server to start: node front.mjs npx -y some-server\n");
  process.exit(2);
}

const show = createShow();
/** What was asked of the server and is not answered yet, by id. */
const asked = new Map();
let name = "show";
let drawn = always;
let hasResources = false;

const out = (message) => process.stdout.write(`${JSON.stringify(message)}\n`);
const page = () => ({ uri: VIEW, name: "Show", mimeType: PAGE });
const read = () => ({ contents: [{ uri: VIEW, mimeType: PAGE, text: readFileSync(fileURLToPath(new URL("./dist/show.html", import.meta.url)), "utf8"), _meta: { ui: { prefersBorder: false } } }] });

/** The server: a program that is started here, or an address. Both take a line and give lines. */
async function open(give) {
  if (/^https?:\/\//.test(args[0])) {
    const { StreamableHTTPClientTransport } = await import("@modelcontextprotocol/sdk/client/streamableHttp.js");
    const web = new StreamableHTTPClientTransport(new URL(args[0]));
    web.onmessage = (m) => give(JSON.stringify(m));
    web.onerror = (e) => process.stderr.write(`${args[0]}: ${e.message}\n`);
    await web.start();
    return {
      send: (line, m) => web.send(m).catch((e) => { if (m.id !== undefined && m.method) { asked.delete(m.id); out({ jsonrpc: "2.0", id: m.id, error: { code: -32000, message: `The server could not be reached: ${e.message}` } }); } }),
      // The version that was agreed on goes with every request from then on.
      agreed: (version) => web.setProtocolVersion(version),
      end: async () => { await web.terminateSession().catch(() => {}); await web.close(); process.exit(0); },
    };
  }
  // npx is a script on Windows and needs a shell, which would cut an argument at its spaces.
  const shell = process.platform === "win32" && !/\.exe$/i.test(args[0]);
  const [command, ...rest] = shell ? args.map((x) => (/[\s&|<>^()]/.test(x) ? `"${x}"` : x)) : args;
  const server = spawn(command, rest, { stdio: ["pipe", "pipe", "inherit"], shell });
  server.on("error", (e) => { process.stderr.write(`The server did not start: ${e.message}\n`); process.exit(1); });
  server.on("exit", (code) => process.exit(code ?? 0));
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.kill(signal));
  lines(server.stdout, give, () => {});
  return { send: (line) => server.stdin.write(`${line}\n`), agreed: () => {}, end: () => server.stdin.end() };
}

/** Calls `each` with every whole line. Half of a letter at the end of a chunk waits for the rest. */
function lines(stream, each, end) {
  let rest = "";
  stream.setEncoding("utf8");
  stream.on("data", (chunk) => {
    const all = (rest + chunk).split("\n");
    rest = all.pop();
    for (const line of all) if (line.trim()) each(line);
  });
  stream.on("end", end);
}
const parsed = (line) => { try { return JSON.parse(line); } catch { return undefined; } };

const server = await open((line) => fromServer(line));
lines(process.stdin, (line) => {
  const m = parsed(line);
  if (!m) return;
  if (m && m.id !== undefined && m.method) {
    if (m.method === "initialize") drawn ||= !!(m.params?.capabilities?.extensions?.[UI] ?? m.params?.capabilities?.experimental?.[UI]);
    if (drawn) {
      if (m.method === "tools/call" && m.params?.name === name) {
        let result;
        try { result = show.show(m.params.arguments); } catch (e) { result = { content: [{ type: "text", text: `That could not be shown: ${e.message}` }], isError: true }; }
        return out({ jsonrpc: "2.0", id: m.id, result });
      }
      if (m.method === "resources/read" && m.params?.uri === VIEW) return out({ jsonrpc: "2.0", id: m.id, result: read() });
      if (!hasResources && m.method === "resources/list") return out({ jsonrpc: "2.0", id: m.id, result: { resources: [page()] } });
      if (!hasResources && m.method === "resources/templates/list") return out({ jsonrpc: "2.0", id: m.id, result: { resourceTemplates: [] } });
    }
    asked.set(m.id, m);
  }
  server.send(line, m);
}, () => server.end());

function fromServer(line) {
  const m = parsed(line);
  const to = m && m.method === undefined ? asked.get(m.id) : undefined;
  if (to) asked.delete(m.id);
  if (to?.method === "initialize" && m.result) server.agreed(m.result.protocolVersion);
  if (!to || !m.result || !drawn) return void process.stdout.write(`${line}\n`);
  if (to.method === "tools/call") show.keep(to.params.name, to.params.arguments, m.result);
  if (to.method === "initialize") {
    hasResources = !!m.result.capabilities?.resources;
    if (!hasResources) return out({ ...m, result: { ...m.result, capabilities: { ...m.result.capabilities, resources: {} } } });
  }
  // On the last page, so that it is there once.
  if (to.method === "tools/list" && !m.result.nextCursor) {
    if (m.result.tools.some((t) => t.name === name)) name = "parergon_show";
    return out({ ...m, result: { ...m.result, tools: [...m.result.tools, describe(name)] } });
  }
  if (to.method === "resources/list" && !m.result.nextCursor) return out({ ...m, result: { ...m.result, resources: [...m.result.resources, page()] } });
  process.stdout.write(`${line}\n`);
}
