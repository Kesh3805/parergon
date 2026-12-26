/**
 * POST /mcp: four tools that read, over the Model Context Protocol. It keeps no session and nothing it is sent.
 *
 * It speaks 2026-07-28, where each request says its version, and the two versions before it, which open with
 * `initialize`. What the tools answer with is made with the site: /agents/*.json. Only checking a message is done here.
 */
import { DEFAULT_LIMITS, normalizeMessage, type Diagnostic, type JsonValue } from "@parergon/core";
import { registryFromCatalog } from "@parergon/react";
import { checkPlan } from "@parergon/react/prompt";
import { version } from "../../../packages/react/package.json";
import { CODES } from "../../docs/src/codes.js";
import { everything } from "../../studio/src/everything.js";

export interface McpEnv {
  readonly ASSETS: Fetcher;
  /** Requests a minute from one address. */
  readonly MCP: RateLimit;
}

export const MAX_BODY = 64_000;
const MAX_QUERY = 200;
const MODERN = "2026-07-28";
const LEGACY = ["2025-11-25", "2025-06-18"];
const META = "io.modelcontextprotocol/";
const HOUR = 3_600_000;

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);

/* Tools ------------------------------------------------------------------------------------------ */

const text = (max: number, description: string) => ({ type: "string", minLength: 1, maxLength: max, description });
const tool = (name: string, title: string, description: string, properties: Json, required: readonly string[]) => ({
  name,
  title,
  description,
  inputSchema: { type: "object", properties, required, additionalProperties: false },
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
});
export const TOOLS = [
  tool("search_docs", "Search the docs", "Finds the parts of the Parergon docs that hold the words you give, and returns their text and address. Use a few plain words, such as `stream events` or `chart became a table`.", { query: text(MAX_QUERY, "Words to look for"), limit: { type: "integer", minimum: 1, maximum: 10, description: "How many parts to return. 5 when left out" } }, ["query"]),
  tool("get_component", "Get a component", "The props, rules and a working example of one component, such as `Kpi`, `LineChart` or `Table`. An unknown name returns the list of names.", { name: text(64, "The component's type, as a plan names it") }, ["name"]),
  tool("validate_message", "Check a message", "Checks a Parergon message as the engine would before drawing it. Returns each problem with its code, its place and how to fix it. It knows the components Parergon ships; one of your own is reported as `component.unknown`. Nothing is stored. Send made-up data of the right shape and not private figures.", { message: { type: "object", description: "`{ id, parts, data? }`. A part is `{ type: \"text\", id, text }` or `{ type: \"surface\", id, surface: { id, revision, rootId, nodes } }`" }, data: { description: "The data the plan points into, when it is not in `message.data`" }, actions: { type: "array", items: { type: "string", maxLength: 64 }, maxItems: 100, description: "Names of the actions your app registers" } }, ["message"]),
  tool("get_recipe", "Get a recipe", "The code and steps of one tested way to put Parergon in an app. Without an `id`, the list of recipes and when to use each.", { id: text(64, "The recipe's id") }, []),
];

class ToolError extends Error {}

interface Section {
  readonly page: string;
  readonly section: string;
  readonly url: string;
  readonly text: string;
}
/** Read once for each copy of the Worker. A deploy starts new copies, so this cannot outlive the site it came from. */
const kept = new Map<string, unknown>();
async function made<T>(env: McpEnv, name: string): Promise<T> {
  if (!kept.has(name)) {
    const response = await env.ASSETS.fetch(new Request(`https://site/agents/${name}.json`));
    if (!response.ok) throw new ToolError("This could not be read just now. Try again in a moment.");
    kept.set(name, await response.json());
  }
  return kept.get(name) as T;
}
export const forget = () => kept.clear();

const COMMON = new Set("a an and are as at be by can do does for from get how i in into is it my of on or so that the this to use what when which why with you your".split(" "));
const EXCERPT = 1_500;

async function searchDocs(env: McpEnv, { query, limit = 5 }: Json) {
  if (typeof query !== "string" || !query.trim() || query.length > MAX_QUERY) throw new ToolError(`\`query\` has to be 1 to ${MAX_QUERY} characters.`);
  if (typeof limit !== "number" || !Number.isInteger(limit) || limit < 1 || limit > 10) throw new ToolError("`limit` has to be a whole number from 1 to 10.");
  const all = [...new Set(query.toLowerCase().match(/[\p{L}\p{N}_.@/-]+/gu) ?? [])];
  const words = all.filter((w) => !COMMON.has(w)).length ? all.filter((w) => !COMMON.has(w)) : all;
  const results = (await made<Section[]>(env, "docs"))
    .map((s) => {
      const [title, body] = [`${s.page} ${s.section}`.toLowerCase(), s.text.toLowerCase()];
      const found = words.filter((w) => title.includes(w) || body.includes(w));
      // Having all of the words counts for most, then having them in the title.
      return { s, score: found.length * 10 + found.filter((w) => title.includes(w)).length * 6 + found.reduce((n, w) => n + Math.min(3, body.split(w).length - 1), 0) };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ s }) => ({ page: s.page, ...(s.section ? { section: s.section } : {}), url: s.url, text: s.text.length > EXCERPT ? `${s.text.slice(0, EXCERPT)}…` : s.text }));
  return { results, ...(results.length ? {} : { note: "Nothing holds these words. Try fewer, or read https://parergon.ostriumlabs.org/llms.txt." }) };
}

async function getComponent(env: McpEnv, { name }: Json) {
  if (typeof name !== "string" || !name || name.length > 64) throw new ToolError("`name` has to be 1 to 64 characters.");
  const type = Object.keys(everything).find((t) => t.toLowerCase() === name.toLowerCase());
  if (!type) throw new ToolError(`There is no component of that name. These are: ${Object.keys(everything).join(", ")}.`);
  return (await made<Record<string, Json>>(env, "components"))[type]!;
}

async function getRecipe(env: McpEnv, { id }: Json) {
  if (id !== undefined && (typeof id !== "string" || !id || id.length > 64)) throw new ToolError("`id` has to be 1 to 64 characters.");
  const recipes = await made<(Json & { id: string })[]>(env, "recipes");
  if (id === undefined) return { recipes: recipes.map(({ id, version, title, use }) => ({ id, version, title, use })) };
  const found = recipes.find((r) => r.id === id);
  if (!found) throw new ToolError(`There is no recipe of that name. These are: ${recipes.map((r) => r.id).join(", ")}.`);
  return found;
}

const registry = registryFromCatalog(everything);
const MAX_PROBLEMS = 50;

function validateMessage({ message, data, actions }: Json) {
  if (!isObject(message)) throw new ToolError("`message` has to be an object: { id, parts, data? }.");
  if (actions !== undefined && !(Array.isArray(actions) && actions.length <= 100 && actions.every((a) => typeof a === "string" && a.length <= 64))) throw new ToolError("`actions` has to be a list of at most 100 names.");
  const policy = { actions: (actions ?? []) as string[] };
  const result = normalizeMessage(data === undefined ? message : { ...message, data }, { limits: DEFAULT_LIMITS, registry, policy });
  const told = ({ code, severity, message: said, surfaceId, nodeId, prop, pointer }: Diagnostic) => ({ code, severity, message: said, ...(surfaceId ? { surfaceId } : {}), ...(nodeId ? { nodeId } : {}), ...(prop ? { prop } : {}), ...(pointer ? { pointer } : {}), fix: CODES[code].fix });
  const problems = result.diagnostics.slice(0, MAX_PROBLEMS).map(told);
  // What the engine would draw and should not: a path to nothing, a field the rows do not have, a unit they are not in.
  const doubts = result.ok ? result.message.parts.flatMap((p) => (p.type === "surface" ? checkPlan(p.surface, everything, { data: result.message.data as JsonValue | undefined, policy }) : [])).slice(0, MAX_PROBLEMS) : [];
  return { ok: result.ok && !problems.some((p) => p.severity === "error") && doubts.length === 0, problems, doubts };
}

async function call(env: McpEnv, name: string, input: Json): Promise<{ content: { type: "text"; text: string }[]; structuredContent?: Json; isError?: true }> {
  try {
    const { inputSchema } = TOOLS.find((t) => t.name === name)!;
    const extra = Object.keys(input).find((k) => !Object.hasOwn(inputSchema.properties, k));
    if (extra !== undefined) throw new ToolError(`This tool takes ${Object.keys(inputSchema.properties).map((k) => `\`${k}\``).join(", ")} and nothing else.`);
    const said: Json = await (name === "search_docs" ? searchDocs(env, input) : name === "get_component" ? getComponent(env, input) : name === "get_recipe" ? getRecipe(env, input) : validateMessage(input));
    return { content: [{ type: "text", text: JSON.stringify(said) }], structuredContent: said };
  } catch (error) {
    if (!(error instanceof ToolError)) console.error(`mcp ${name}`, error instanceof Error ? error.name : "error");
    return { content: [{ type: "text", text: error instanceof ToolError ? error.message : "The tool failed. Check the shape of what you sent." }], isError: true };
  }
}

/* The protocol ------------------------------------------------------------------------------------- */

const SERVER = { name: "parergon", title: "Parergon", version, websiteUrl: "https://parergon.ostriumlabs.org/agents/" };
const INSTRUCTIONS = "Parergon is a React SDK that draws AI answers as charts, tables, cards and forms. It is an alpha and is not on npm: clone https://github.com/Kesh3805/parergon, run `pnpm install` and `pnpm packs react`, then the `npm install` line it prints in your app. Start with `get_recipe`. Check any message or plan you write with `validate_message`. In charts, tables and KPIs a figure is a pointer into the app's data and is never typed.";

type Id = string | number | null;
const reply = (body: object | null, status = 200, headers: Record<string, string> = {}) =>
  new Response(body && JSON.stringify(body), { status, headers: { ...(body ? { "content-type": "application/json" } : {}), "cache-control": "no-store", "x-content-type-options": "nosniff", ...headers } });
const fault = (status: number, id: Id, code: number, message: string, data?: unknown, headers?: Record<string, string>) => reply({ jsonrpc: "2.0", id, error: { code, message, ...(data === undefined ? {} : { data }) } }, status, headers);

/** Reads no more than it may, whatever the length says. */
async function bodyOf(request: Request): Promise<string | undefined> {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY || !request.body) return undefined;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let [size, said] = [0, ""];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return said + decoder.decode();
    if ((size += value.byteLength) > MAX_BODY) return void (await reader.cancel());
    said += decoder.decode(value, { stream: true });
  }
}

/** A name that cannot be written in a header is sent as =?base64?…?=. */
function headerText(value: string | null): string | undefined {
  const encoded = /^=\?base64\?(.*)\?=$/.exec(value ?? "")?.[1];
  if (encoded === undefined) return value ?? undefined;
  try {
    return new TextDecoder().decode(Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0)));
  } catch {
    return undefined;
  }
}

export async function mcp(request: Request, env: McpEnv): Promise<Response> {
  const origin = request.headers.get("origin");
  if (origin !== null && origin !== new URL(request.url).origin) return fault(403, null, -32600, "Pages of other sites may not call this.");
  if (request.method !== "POST") return fault(405, null, -32600, "Send JSON-RPC by POST. What this is: https://parergon.ostriumlabs.org/agents/", undefined, { allow: "POST" });
  if (!/^application\/json\b/i.test(request.headers.get("content-type") ?? "")) return fault(415, null, -32600, "Content-Type has to be application/json.");
  if (!(await env.MCP.limit({ key: request.headers.get("cf-connecting-ip") ?? "unknown" })).success) return fault(429, null, -32600, "Too many requests. Wait a minute.", undefined, { "retry-after": "60" });

  const said = await bodyOf(request);
  if (said === undefined) return fault(413, null, -32600, `A request may be at most ${MAX_BODY} bytes.`);
  let body: unknown;
  try {
    body = JSON.parse(said);
  } catch {
    return fault(400, null, -32700, "That is not JSON.");
  }
  if (!isObject(body) || body["jsonrpc"] !== "2.0" || typeof body["method"] !== "string") return fault(400, null, -32600, "Send one JSON-RPC 2.0 request at a time.");
  const { method, id } = body;
  if (id !== undefined && typeof id !== "string" && typeof id !== "number") return fault(400, null, -32600, "`id` has to be text or a number.");
  if (id === undefined) return reply(null, 202);
  if (body["params"] !== undefined && !isObject(body["params"])) return fault(400, id, -32602, "`params` has to be an object.");
  const params = (body["params"] ?? {}) as Json;

  const meta = isObject(params["_meta"]) ? params["_meta"] : {};
  const asked = meta[`${META}protocolVersion`];
  const header = request.headers.get("mcp-protocol-version");
  const modern = asked !== undefined || header === MODERN;
  if (modern) {
    if (typeof asked !== "string") return fault(400, id, -32602, `\`_meta\` has to hold ${META}protocolVersion.`);
    if (header !== asked) return fault(400, id, -32020, "MCP-Protocol-Version is not the version in the body.");
  }
  const spoken = modern ? asked : method === "initialize" ? null : header;
  if (typeof spoken === "string" && !(modern ? spoken === MODERN : LEGACY.includes(spoken))) return fault(400, id, -32022, "This version of the protocol is not supported.", { supported: [MODERN], requested: spoken });
  if (modern) {
    if (!isObject(meta[`${META}clientCapabilities`])) return fault(400, id, -32602, `\`_meta\` has to hold ${META}clientCapabilities.`);
    if (request.headers.get("mcp-method") !== method) return fault(400, id, -32020, "Mcp-Method is not the method in the body.");
    if (method === "tools/call" && headerText(request.headers.get("mcp-name")) !== params["name"]) return fault(400, id, -32020, "Mcp-Name is not the name in the body.");
  }

  const extra = modern ? { resultType: "complete" } : {};
  const fresh = modern ? { ttlMs: HOUR, cacheScope: "public" } : {};
  const ok = (result: object) => reply({ jsonrpc: "2.0", id, result: { ...extra, ...result } });
  if (method === "tools/list") return ok({ tools: TOOLS, ...fresh });
  if (method === "tools/call") {
    const { name, arguments: input = {} } = params;
    if (typeof name !== "string" || !TOOLS.some((t) => t.name === name)) return fault(200, id, -32602, "There is no tool of that name.");
    if (!isObject(input)) return fault(200, id, -32602, "`arguments` has to be an object.");
    return ok(await call(env, name, input));
  }
  if (modern && method === "server/discover") return ok({ supportedVersions: [MODERN], capabilities: { tools: {} }, instructions: INSTRUCTIONS, ...fresh, _meta: { [`${META}serverInfo`]: SERVER } });
  if (!modern && method === "ping") return ok({});
  if (!modern && method === "initialize") return ok({ protocolVersion: LEGACY.includes(params["protocolVersion"] as string) ? params["protocolVersion"] : LEGACY[0], capabilities: { tools: {} }, serverInfo: SERVER, instructions: INSTRUCTIONS });
  return fault(modern ? 404 : 200, id, -32601, "This server does not have that method.");
}
