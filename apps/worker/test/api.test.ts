import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handle, MAX_QUESTION, type Env } from "../src/api.js";

const SITE = "https://parergon.example";
const KEY = "test-key-not-real";
const gemini = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
let pace = true;
let reads = true;
let early = true;
let budget: "ok" | "visitor" | "site" = "ok";
const take = vi.fn(async () => budget);
const env = (more: Partial<Env> = {}) =>
  ({ ASSETS: { fetch: async () => new Response("page") }, MCP: { limit: async () => ({ success: true }) }, GEMINI_API_KEY: KEY, PACE: { limit: async () => ({ success: pace }) }, READS: { limit: async () => ({ success: reads }) }, BUDGET: { getByName: () => ({ take, mayRead: async () => early }) }, ...more }) as unknown as Env;
const reply = (plan: unknown, status = 200) => new Response(JSON.stringify(status === 200 ? { candidates: [{ content: { parts: [{ text: JSON.stringify(plan) }] } }] } : { error: { message: KEY } }), { status });
const ask = (body: unknown, headers: Record<string, string> = {}, more?: Partial<Env>) =>
  handle(new Request(`${SITE}/api/ask`, { method: "POST", headers: { origin: SITE, "content-type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) }), env(more));
const good = { text: "Revenue by month.", show: { type: "LineChart", props: { title: "Revenue by month", data: { path: "/months" }, x: "month", y: ["revenue"], unit: "USD" } } };

beforeEach(() => {
  pace = true;
  reads = true;
  early = true;
  budget = "ok";
  take.mockClear();
  gemini.mockReset();
  vi.stubGlobal("fetch", gemini);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => vi.unstubAllGlobals());

describe("an answer", () => {
  it("is a plan that passed the checks, and the key goes only to Google", async () => {
    gemini.mockResolvedValueOnce(reply(good)).mockResolvedValueOnce(reply(null, 429));
    const response = await ask({ question: "  How is\n revenue?  " });
    const text = await response.text();
    expect(response.status).toBe(200);
    expect(JSON.parse(text)).toMatchObject({ text: good.text, surface: { id: "live", rootId: "show" }, mended: false, reading: "none" });
    expect(text).not.toContain(KEY);
    const [url, init] = gemini.mock.calls[0]!;
    expect(url).not.toContain(KEY);
    expect(new URL(url).host).toBe("generativelanguage.googleapis.com");
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe(KEY);
    // The model is told what the data is called, and none of its figures.
    expect(init.body).toContain("Question: How is revenue?");
    expect(init.body).not.toMatch(/118400|207948|Trail 40/);
  });

  it("is asked for once more with what was wrong, and is not shown when it is wrong twice", async () => {
    const bad = { text: "Here.", show: { type: "Kpi", props: { label: "Revenue", value: 5 } } };
    gemini.mockResolvedValueOnce(reply(bad)).mockResolvedValueOnce(reply(good)).mockResolvedValueOnce(reply({ faults: [] }));
    expect(await (await ask({ question: "q" })).json()).toMatchObject({ mended: true });
    expect(gemini.mock.calls[1]![1].body).toContain("That answer cannot be shown");
    gemini.mockReset();
    gemini.mockImplementation(async () => reply(bad));
    const refused = await ask({ question: "q" });
    expect([refused.status, await refused.json()]).toEqual([502, { error: "refused" }]);
    expect(gemini).toHaveBeenCalledTimes(2);
  });

  it("is read again before it is shown, and changed when the reader is right", async () => {
    const better = { ...good, text: "Revenue by month, January to June." };
    gemini.mockResolvedValueOnce(reply(good)).mockResolvedValueOnce(reply({ faults: [{ kind: "period", fault: "It does not say which months." }] })).mockResolvedValueOnce(reply(better));
    const response = await ask({ question: "q" });
    expect(await response.json()).toMatchObject({ text: better.text, mended: false, reading: "changed" });
    expect(gemini).toHaveBeenCalledTimes(3);
    // The reader hears no figure either.
    expect(gemini.mock.calls[1]![1].body).not.toMatch(/118400|207948/);
  });

  it("is shown after the checks alone when the second readings of this minute or day are used up", async () => {
    reads = false;
    gemini.mockResolvedValueOnce(reply(good));
    expect(await (await ask({ question: "q" })).json()).toMatchObject({ text: good.text, reading: "none" });
    expect(gemini).toHaveBeenCalledTimes(1);
    [reads, early] = [true, false];
    gemini.mockResolvedValueOnce(reply(good));
    expect(await (await ask({ question: "q" })).json()).toMatchObject({ reading: "none" });
    expect(gemini).toHaveBeenCalledTimes(2);
  });

  it("says that today's answers are used up when the key has no calls left today, and not when it is a busy minute", async () => {
    const limit = (quotaId: string) => new Response(JSON.stringify({ error: { details: [{ violations: [{ quotaId }] }] } }), { status: 429 });
    gemini.mockResolvedValueOnce(limit("GenerateRequestsPerDayPerProjectPerModel-FreeTier")).mockResolvedValueOnce(limit("GenerateRequestsPerMinutePerProjectPerModel-FreeTier"));
    const spent = await ask({ question: "q" });
    expect([spent.status, await spent.json()]).toEqual([429, { error: "site" }]);
    const busy = await ask({ question: "q" });
    expect([busy.status, await busy.json()]).toEqual([503, { error: "busy" }]);
  });

  it("gets over one failure at Google's end, and never repeats Google's words", async () => {
    gemini.mockResolvedValueOnce(reply(null, 503)).mockResolvedValueOnce(reply(good));
    expect((await ask({ question: "q" })).status).toBe(200);
    gemini.mockImplementation(async () => reply(null, 400));
    const failed = await ask({ question: "q" });
    expect([failed.status, await failed.text()]).toEqual([502, `{"error":"failed"}`]);
  });
});

describe("what is turned away before a model is asked", () => {
  it.each([
    ["another site", { question: "q" }, { origin: "https://other.example" }, 403],
    ["a form", "question=q", { "content-type": "application/x-www-form-urlencoded" }, 415],
    ["no question", {}, {}, 400],
    ["a question that is not text", { question: { a: 1 } }, {}, 400],
    ["an empty question", { question: "  " }, {}, 400],
    ["a long question", { question: "a".repeat(MAX_QUESTION + 1) }, {}, 400],
    ["a long body", { question: "q", more: "a".repeat(5000) }, {}, 400],
    ["broken JSON", "{", {}, 400],
  ])("%s", async (_, body, headers, status) => {
    expect((await ask(body, headers as Record<string, string>)).status).toBe(status);
    expect(gemini).not.toHaveBeenCalled();
    expect(take).not.toHaveBeenCalled();
  });

  it("too many at once, too many in a day, and a site with no key", async () => {
    pace = false;
    expect(await (await ask({ question: "q" })).json()).toEqual({ error: "pace" });
    pace = true;
    for (budget of ["visitor", "site"] as const) {
      const response = await ask({ question: "q" });
      expect([response.status, await response.json()]).toEqual([429, { error: budget }]);
    }
    expect((await handle(new Request(`${SITE}/api/ask`, { method: "POST", headers: { origin: SITE, "content-type": "application/json" }, body: `{"question":"q"}` }), { ...env(), GEMINI_API_KEY: undefined } as unknown as Env)).status).toBe(503);
    expect(gemini).not.toHaveBeenCalled();
  });

  it("other methods and addresses", async () => {
    expect((await handle(new Request(`${SITE}/api/ask`), env())).status).toBe(405);
    expect((await handle(new Request(`${SITE}/api/other`), env())).status).toBe(404);
    expect(await (await handle(new Request(`${SITE}/docs/`), env())).text()).toBe("page");
    expect(await (await handle(new Request(`${SITE}/api/live`), env())).json()).toMatchObject({ live: true });
  });

  it("lets nobody keep the news that a file is missing, as a deploy may be about to bring it", async () => {
    const ASSETS = { fetch: async (at: Request | URL) => (new URL(at instanceof URL ? at : at.url).pathname === "/404" ? new Response("no such page") : new Response(null, { status: 404, headers: { "cache-control": "public, max-age=31536000, immutable" } })) };
    const gone = await handle(new Request(`${SITE}/studio/files/index-new.css`), env({ ASSETS } as never));
    expect([gone.status, gone.headers.get("cache-control"), await gone.text()]).toEqual([404, "no-store", "no such page"]);
    expect((await handle(new Request(`${SITE}/docs/`), env())).status).toBe(200);
  });
});
