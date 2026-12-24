/**
 * GET /api/live says whether questions can be answered. POST /api/ask answers one. It takes a question and nothing
 * else: the rules, the model and the data are fixed here, so the key cannot be put to another use. /mcp is in mcp.ts.
 */
import type { Budget } from "./budget.js";
import { answer, MODEL } from "./gemini.js";
import { mcp, type McpEnv } from "./mcp.js";

export interface Env extends McpEnv {
  readonly GEMINI_API_KEY?: string;
  readonly PACE: RateLimit;
  /** How many answers a minute may be read twice. The key allows 15 calls a minute, and people waiting for a first answer come before a second look at someone else's. */
  readonly READS: RateLimit;
  readonly BUDGET: DurableObjectNamespace<Budget>;
}

export const MAX_QUESTION = 300;
const MAX_BODY = 2_000;

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { "cache-control": "no-store", "x-content-type-options": "nosniff", ...headers } });
const no = (status: number, error: string, headers?: Record<string, string>) => json({ error }, status, headers);

async function questionIn(request: Request): Promise<string | undefined> {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) return undefined;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY) return undefined;
    const { question } = JSON.parse(text) as { question?: unknown };
    if (typeof question !== "string") return undefined;
    const asked = question.replace(/\s+/g, " ").trim();
    return asked.length > 0 && asked.length <= MAX_QUESTION ? asked : undefined;
  } catch {
    return undefined;
  }
}

/** What is not there now may be in a moment, when a deploy has reached every server. So nobody may keep this answer. */
async function missing(request: Request, env: Env): Promise<Response> {
  const page = await env.ASSETS.fetch(new URL("/404", request.url));
  return new Response(request.method === "HEAD" ? null : page.body, { status: 404, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" } });
}

export async function handle(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname === "/mcp") return mcp(request, env);
  if (!url.pathname.startsWith("/api/")) {
    const found = await env.ASSETS.fetch(request);
    return found.status === 404 ? missing(request, env) : found;
  }
  if (url.pathname === "/api/live") return request.method === "GET" ? json({ live: Boolean(env.GEMINI_API_KEY), model: MODEL }) : no(405, "method", { allow: "GET" });
  if (url.pathname !== "/api/ask") return no(404, "not found");
  if (request.method !== "POST") return no(405, "method", { allow: "POST" });
  // Other sites cannot spend this one's answers from their visitors' browsers.
  if (request.headers.get("origin") !== url.origin) return no(403, "origin");
  if (!/^application\/json\b/i.test(request.headers.get("content-type") ?? "")) return no(415, "type");
  if (!env.GEMINI_API_KEY) return no(503, "off");

  const address = request.headers.get("cf-connecting-ip") ?? "unknown";
  if (!(await env.PACE.limit({ key: address })).success) return no(429, "pace", { "retry-after": "60" });
  const question = await questionIn(request);
  if (question === undefined) return no(400, "question");
  const budget = env.BUDGET.getByName("site");
  const left = await budget.take(address);
  if (left !== "ok") return no(429, left);

  const said = await answer(question, env.GEMINI_API_KEY, new Date().toISOString().slice(0, 10), async () => (await budget.mayRead()) && (await env.READS.limit({ key: "site" })).success);
  if (said === "busy") return no(503, said);
  if (said === "spent") return no(429, "site");
  if (said === "failed" || said === "refused") return no(502, said);
  return json(said);
}
