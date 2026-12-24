import { beforeEach, describe, expect, it, vi } from "vitest";
import { handle, type Env } from "../src/api.js";
import { forget, MAX_BODY, TOOLS } from "../src/mcp.js";

const SITE = "https://parergon.example";
const MODERN = "2026-07-28";
const FILES: Record<string, unknown> = {
  "/agents/docs.json": [
    { page: "Streaming", section: "When events are lost", url: "https://x/docs/streaming/#when", text: "A gap waits. Call store.resync with the message." },
    { page: "Charts", section: "", url: "https://x/docs/charts/", text: `A chart is described once. ${"More about it. ".repeat(200)}` },
    { page: "Theming", section: "Events", url: "https://x/docs/theming/", text: "Colours." },
  ],
  "/agents/components.json": { Kpi: { type: "Kpi", use: "One number", props: [], example: {} } },
  "/agents/recipes.json": [{ id: "tool-result", version: "1.0.0", title: "Draw a tool result", use: "Start here", steps: [], files: { "Answer.tsx": "code" } }],
};
let allowed = true;
const env = {
  ASSETS: { fetch: async (request: Request) => (FILES[new URL(request.url).pathname] ? Response.json(FILES[new URL(request.url).pathname]) : new Response("", { status: 404 })) },
  MCP: { limit: async () => ({ success: allowed }) },
} as unknown as Env;

const post = (body: unknown, headers: Record<string, string> = {}) => handle(new Request(`${SITE}/mcp`, { method: "POST", headers: { "content-type": "application/json", accept: "application/json, text/event-stream", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) }), env);
const meta = { "io.modelcontextprotocol/protocolVersion": MODERN, "io.modelcontextprotocol/clientCapabilities": {} };
const modern = (method: string, params: object = {}, headers: Record<string, string> = {}) =>
  post({ jsonrpc: "2.0", id: 1, method, params: { ...params, _meta: meta } }, { "mcp-protocol-version": MODERN, "mcp-method": method, ...("name" in params ? { "mcp-name": String(params.name) } : {}), ...headers });
type Said = { result: { isError?: boolean; content: { text: string }[]; structuredContent: Record<string, never> & { [k: string]: unknown } }; error: { code: number; data?: unknown } };
const call = async (name: string, args: object) => ((await (await modern("tools/call", { name, arguments: args })).json()) as Said).result;
const code = async (response: Response) => [response.status, ((await response.json()) as Said).error.code];

beforeEach(() => {
  allowed = true;
  forget();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("the protocol, 2026-07-28", () => {
  it("says what it is and lists its tools, with how long to keep the answer", async () => {
    expect(await (await modern("server/discover")).json()).toMatchObject({ id: 1, result: { resultType: "complete", supportedVersions: [MODERN], capabilities: { tools: {} }, cacheScope: "public", ttlMs: expect.any(Number), _meta: { "io.modelcontextprotocol/serverInfo": { name: "parergon" } } } });
    const { result } = (await (await modern("tools/list")).json()) as { result: { tools: typeof TOOLS; ttlMs: number } };
    expect(result.tools.map((t) => t.name)).toEqual(["search_docs", "get_component", "validate_message", "get_recipe"]);
    expect(result.tools.every((t) => t.annotations.readOnlyHint && t.inputSchema.type === "object")).toBe(true);
  });

  it("refuses headers that do not match the body, and versions it does not know", async () => {
    expect(await code(await modern("tools/list", {}, { "mcp-method": "tools/call" }))).toEqual([400, -32020]);
    expect(await code(await modern("tools/call", { name: "get_recipe" }, { "mcp-name": "search_docs" }))).toEqual([400, -32020]);
    expect(await code(await modern("tools/list", {}, { "mcp-protocol-version": "2025-11-25" }))).toEqual([400, -32020]);
    expect((await modern("tools/call", { name: "get_recipe" }, { "mcp-name": `=?base64?${btoa("get_recipe")}?=` })).status).toBe(200);
    const future = await post({ jsonrpc: "2.0", id: 1, method: "tools/list", params: { _meta: { ...meta, "io.modelcontextprotocol/protocolVersion": "2031-01-01" } } }, { "mcp-protocol-version": "2031-01-01", "mcp-method": "tools/list" });
    expect(future.status).toBe(400);
    expect(await future.json()).toMatchObject({ error: { code: -32022, data: { supported: [MODERN], requested: "2031-01-01" } } });
    expect(await code(await post({ jsonrpc: "2.0", id: 1, method: "tools/list" }, { "mcp-protocol-version": MODERN }))).toEqual([400, -32602]);
    expect(await code(await modern("resources/list"))).toEqual([404, -32601]);
    expect(await code(await modern("tools/call", { name: "delete_all" }))).toEqual([200, -32602]);
  });
});

describe("the protocol before it", () => {
  it("answers initialize without a session, then lists and calls", async () => {
    const response = await post({ jsonrpc: "2.0", id: "a", method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } } });
    expect(response.headers.get("mcp-session-id")).toBeNull();
    expect(await response.json()).toMatchObject({ id: "a", result: { protocolVersion: "2025-06-18", serverInfo: { name: "parergon" }, capabilities: { tools: {} } } });
    const done = await post({ jsonrpc: "2.0", method: "notifications/initialized" }, { "mcp-protocol-version": "2025-06-18" });
    expect([done.status, await done.text()]).toEqual([202, ""]);
    const listed = (await (await post({ jsonrpc: "2.0", id: 2, method: "tools/list" }, { "mcp-protocol-version": "2025-06-18" })).json()) as { result: object };
    expect(listed.result).not.toHaveProperty("resultType");
    expect(await (await post({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "get_recipe", arguments: {} } })).json()).toMatchObject({ result: { structuredContent: { recipes: [{ id: "tool-result" }] } } });
    expect(await (await post({ jsonrpc: "2.0", id: 4, method: "ping" })).json()).toEqual({ jsonrpc: "2.0", id: 4, result: {} });
  });

  it("offers the newest version it has to a client that asks for another", async () =>
    expect(await (await post({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2024-11-05" } })).json()).toMatchObject({ result: { protocolVersion: "2025-11-25" } }));
});

describe("what it will not take", () => {
  it("is told apart by status", async () => {
    const send = (init: RequestInit) => handle(new Request(`${SITE}/mcp`, init), env);
    const get = await send({ method: "GET" });
    expect([get.status, get.headers.get("allow")]).toEqual([405, "POST"]);
    expect((await modern("tools/list", {}, { origin: "https://elsewhere.example" })).status).toBe(403);
    expect((await modern("tools/list", {}, { origin: SITE })).status).toBe(200);
    expect((await send({ method: "POST", headers: { "content-type": "text/plain" }, body: "{}" })).status).toBe(415);
    expect(await code(await post("{"))).toEqual([400, -32700]);
    expect(await code(await post([{ jsonrpc: "2.0", id: 1, method: "ping" }]))).toEqual([400, -32600]);
    expect(await code(await post("null"))).toEqual([400, -32600]);
    expect((await post(`"${"x".repeat(MAX_BODY)}"`)).status).toBe(413);
    allowed = false;
    const slow = await modern("tools/list");
    expect([slow.status, slow.headers.get("retry-after")]).toEqual([429, "60"]);
  });

  it("stops reading a body that is longer than it said", async () => {
    let sent = 0;
    const body = new ReadableStream<Uint8Array>({ pull: (to) => void (sent++, to.enqueue(new Uint8Array(16_000).fill(32))) });
    const response = await handle(new Request(`${SITE}/mcp`, { method: "POST", headers: { "content-type": "application/json" }, body, duplex: "half" } as RequestInit), env);
    expect(response.status).toBe(413);
    expect(sent).toBeLessThan(10);
  });
});

describe("the tools", () => {
  it("search finds the part with the words, and shortens a long one", async () => {
    const { structuredContent } = await call("search_docs", { query: "What to do when events are lost?" });
    expect(structuredContent["results"]).toMatchObject([{ section: "When events are lost" }, { page: "Theming" }]);
    const [long] = (await call("search_docs", { query: "chart", limit: 1 })).structuredContent["results"] as unknown as { text: string }[];
    expect(long!.text.length).toBeLessThan(1_510);
    expect((await call("search_docs", { query: "zebra" })).structuredContent).toMatchObject({ results: [], note: expect.any(String) });
  });

  it("a component is found in any case, and a wrong name gets the right ones", async () => {
    expect((await call("get_component", { name: "kpi" })).structuredContent).toMatchObject({ type: "Kpi" });
    const wrong = await call("get_component", { name: "constructor" });
    expect(wrong.isError).toBe(true);
    expect(wrong.content[0]!.text).toContain("LineChart");
  });

  it("a recipe comes with its code", async () => {
    expect((await call("get_recipe", { id: "tool-result" })).structuredContent).toMatchObject({ files: { "Answer.tsx": "code" } });
    expect((await call("get_recipe", { id: "nope" })).isError).toBe(true);
  });

  const message = (value: unknown) => ({ id: "m", parts: [{ type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: "k", nodes: { k: { id: "k", type: "Kpi", props: { label: "Revenue", unit: "USD", value } } } } }] });
  it("a message is checked as the engine would, with the fix beside each problem", async () => {
    expect((await call("validate_message", { message: message({ path: "/revenue" }), data: { revenue: 5 } })).structuredContent).toEqual({ ok: true, problems: [], doubts: [] });
    const typed = await call("validate_message", { message: message(9_000_000) });
    expect(typed.structuredContent).toMatchObject({ ok: false });
    expect(typed.structuredContent["problems"]).toContainEqual(expect.objectContaining({ code: "binding.required", nodeId: "k", prop: "value", fix: expect.stringContaining("path") }));
    const lost = (await call("validate_message", { message: message({ path: "/reveneu" }), data: { revenue: 5 } })).structuredContent;
    expect(lost).toMatchObject({ ok: false, problems: [] });
    expect(lost["doubts"]).not.toEqual([]);
  });

  it("knows an action only when it is told of it", async () => {
    const button = { id: "m", parts: [{ type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: "b", nodes: { b: { id: "b", type: "Button", props: { label: "Refund", onPress: { action: "refund" } } } } } }] };
    expect((await call("validate_message", { message: button })).structuredContent["problems"]).toContainEqual(expect.objectContaining({ code: "action.unknown" }));
    expect((await call("validate_message", { message: button, actions: ["refund"] })).structuredContent).toMatchObject({ ok: true });
  });

  it("odd input is an answer and not a crash", async () => {
    const deep = JSON.parse(`${'{"a":'.repeat(3_000)}1${"}".repeat(3_000)}`) as object;
    for (const [name, args] of [
      ["search_docs", {}],
      ["search_docs", { query: "x".repeat(201) }],
      ["search_docs", { query: "x", limit: 1e9 }],
      ["get_component", { name: 5 }],
      ["get_recipe", { id: "x", more: true }],
      ["validate_message", { message: "text" }],
      ["validate_message", { message: {}, actions: [1] }],
    ] as const)
      expect((await call(name, args)).isError, JSON.stringify(args).slice(0, 60)).toBe(true);
    for (const bad of [{}, { id: "m", parts: [null] }, { id: "m", parts: [{ type: "surface", id: "s", surface: { id: "s", nodes: { __proto__: 1 } } }] }, message(deep)])
      expect((await call("validate_message", { message: bad })).structuredContent, JSON.stringify(bad).slice(0, 60)).toMatchObject({ ok: false });
    expect((await call("validate_message", { message: { id: "m", parts: [] }, data: deep })).structuredContent).toMatchObject({ ok: false });
  });
});
