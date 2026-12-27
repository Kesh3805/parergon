import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { DefaultChatTransport, readUIMessageStream, simulateReadableStream, type UIMessage } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { RECIPES } from "../src/recipes";
import { Chat, Reply } from "../src/recipes/ai-sdk/Chat";
import { answer as route } from "../src/recipes/ai-sdk/route";
import { AskPart } from "@parergon/react/ask";
import { Chat as AskChat } from "../src/recipes/ask-data/Chat";
import { answer as askRoute } from "../src/recipes/ask-data/route";
import { Answer as Planned, receive } from "../src/recipes/model-plan/Answer";
import { answer } from "../src/recipes/model-plan/server";
import { Room } from "../src/recipes/own-component/Seats";
import { Answer } from "../src/recipes/tool-result/Answer";
import { Parts } from "../src/recipes/your-chat/Parts";
import { ParergonProvider } from "@parergon/react";

const months = [
  { month: "2026-04", revenue: 471000.5 },
  { month: "2026-05", revenue: 489000 },
  { month: "2026-06", revenue: 522000 },
];

describe("tool-result", () => {
  it("draws the total and a chart from the result alone", () => {
    const html = renderToString(<Answer text="Revenue rose every month." result={{ currency: "USD", total: 1482000.5, months }} />);
    expect(html).toContain("Revenue rose every month.");
    expect(html).toContain("$1,482,000.50");
    expect(html).toMatch(/aria-label="Line chart/);
  });
});

describe("your-chat", () => {
  const draw = (tool: object) => renderToString(<Parts message={{ id: "m", role: "assistant", parts: [{ type: "text", text: "Before." }, { type: "tool-getRevenue", toolCallId: "c", input: {}, ...tool }, { type: "text", text: "After." }] } as never} />);
  const done = (output: unknown, more = {}) => draw({ state: "output-available", output, ...more });

  it("draws a result between an app's own words", () => {
    const html = done({ currency: "USD", months });
    expect(html).toMatch(/aria-label="Line chart/);
    expect(html.indexOf("Before.")).toBeLessThan(html.indexOf("Line chart"));
    expect(html.indexOf("Line chart")).toBeLessThan(html.indexOf("After."));
  });

  it("leaves words, waiting and errors to the app", () => {
    expect(done("Nothing sold.")).toContain("Nothing sold.");
    expect(done({ months }, { preliminary: true })).toContain("Looking up revenue");
    expect(draw({ state: "output-error", errorText: "No access." })).toContain("No access.");
  });
});

const usage = { inputTokens: { total: 1, noCache: 1, cacheRead: undefined, cacheWrite: undefined }, outputTokens: { total: 1, text: 1, reasoning: undefined } };
const step = (chunks: object[], reason: "tool-calls" | "stop") => ({ stream: simulateReadableStream({ chunks: [...chunks, { type: "finish", finishReason: { unified: reason, raw: undefined }, usage }] as never[] }) });

describe("ai-sdk", () => {
  it("goes from the model's tool call, through the route, to a figure and a chart", async () => {
    const steps = [
      step([{ type: "tool-call", toolCallId: "c1", toolName: "getRevenue", input: '{"year":2026}' }], "tool-calls"),
      step([{ type: "text-start", id: "t" }, { type: "text-delta", id: "t", delta: "The second quarter went well." }, { type: "text-end", id: "t" }], "stop"),
    ];
    const model = new MockLanguageModelV4({ doStream: async () => steps.shift()! });
    // The transport useChat itself uses, with the network left out.
    const transport = new DefaultChatTransport({ api: "http://app.test/api/chat", fetch: (url, init) => route(new Request(url as string, init as RequestInit), model) });
    const asked: UIMessage = { id: "u1", role: "user", parts: [{ type: "text", text: "How was the second quarter?" }] };
    const stream = await transport.sendMessages({ trigger: "submit-message", chatId: "c", messageId: undefined, messages: [asked], abortSignal: undefined });
    let last: UIMessage | undefined;
    for await (const message of readUIMessageStream({ stream })) last = message;
    const html = renderToString(
      <ParergonProvider>
        <Reply message={last!} />
      </ParergonProvider>,
    );
    expect(html).toContain("The second quarter went well.");
    expect(html).toContain("$1,482,000");
    expect(html).toMatch(/aria-label="Line chart/);
  });

  it("leaves out the result of a tool that is not named", () => {
    const message = { id: "m", role: "assistant", parts: [{ type: "tool-other", toolCallId: "c", state: "output-available", input: {}, output: { total: 4242 } }] } as unknown as UIMessage;
    expect(renderToString(<ParergonProvider><Reply message={message} /></ParergonProvider>)).not.toMatch(/4,?242/);
  });

  it("draws an empty chat", () => expect(renderToString(<Chat />)).toContain("Ask"));
});

describe("ask-data", () => {
  it("sends the model the fields and not the rows, and answers from the rows", async () => {
    const call = (id: string, name: string, input: object) => step([{ type: "tool-call", toolCallId: id, toolName: name, input: JSON.stringify(input) }], "tool-calls");
    const ask = { over: "/orders/orders", want: "rank", how: "sum", by: "market", order: "desc", where: [{ field: "placed_on", during: { from: "2026-11-01", to: "2026-11-30" } }] };
    const steps = [call("c1", "list_orders", {}), call("c2", "answer", { ...ask, of: "paid", called: "net sales" }), call("c3", "answer", { ...ask, of: { minus: ["paid", "refund"] }, called: "net sales" })];
    const model = new MockLanguageModelV4({ doStream: async () => steps.shift()! });
    const transport = new DefaultChatTransport({ api: "http://app.test/api/chat", fetch: (url, init) => askRoute(new Request(url as string, init as RequestInit), model, "2026-12-01") });
    const asked: UIMessage = { id: "u1", role: "user", parts: [{ type: "text", text: "Net sales by market last month?" }] };
    const stream = await transport.sendMessages({ trigger: "submit-message", chatId: "c", messageId: undefined, messages: [asked], abortSignal: undefined });
    let last: UIMessage | undefined;
    for await (const message of readUIMessageStream({ stream })) last = message;
    const html = renderToString(<>{last!.parts.map((p, i) => <AskPart key={i} part={p} chat={{ messages: [asked, last!], setMessages: () => {}, status: "ready" }} />)}</>);
    expect(html).toContain("Germany is highest at €510, then Spain at €260");
    expect(html.match(/class="prg-message prg-ask"/g)).toHaveLength(1); // The refused one is not drawn.
    // Its first answer went back with the reason, and no prompt had the list of orders in it.
    const prompts = model.doStreamCalls.map((c) => JSON.stringify(c.prompt));
    expect(prompts).toHaveLength(3);
    expect(prompts[2]).toContain('says \\"net\\"');
    expect(prompts.join()).not.toContain('order\\":1');
  });
});

it("ask-data draws an empty chat", () => expect(renderToString(<AskChat />)).toContain("Question"));

describe("model-plan", () => {
  const plan = (value: unknown) => JSON.stringify({ text: "Here is the quarter.", show: { type: "Kpi", props: { label: "Revenue so far", unit: "USD", value } } });
  const run = async (id: string, value: unknown) => {
    const say = vi.fn(async (rules: string) => (rules.startsWith("You read an answer") ? '{"faults":[]}' : plan(value)));
    for await (const event of answer(id, "How was the quarter?", say, { months })) receive(JSON.parse(JSON.stringify(event)));
    return { html: renderToString(<Planned id={id} />), say };
  };

  it("draws what the model planned, with the figure from the data", async () => {
    const { html, say } = await run("good", { path: "/months", pipe: [{ sum: "revenue" }] });
    expect(html).toContain("$1,482,000");
    // The model never saw a figure.
    expect(JSON.stringify(say.mock.calls)).not.toMatch(/471000|489000|522000/);
  });

  it("does not show a figure the model typed", async () => {
    const { html, say } = await run("typed", 9_000_000);
    expect(html).not.toContain("9,000,000");
    expect(say).toHaveBeenCalledTimes(2);
  });
});

describe("own-component", () => {
  const room = (taken: unknown) => ({ id: "room", parts: [{ type: "surface" as const, id: "room", surface: { id: "room", revision: 0, rootId: "seats", nodes: { seats: { id: "seats", type: "Seats", props: { label: "Friday workshop", taken, of: { path: "/capacity" } } } } } }] });
  it("is filled from the data, and refuses a typed figure", () => {
    const text = (taken: unknown) => renderToString(<Room message={room(taken)} data={{ taken: 21, capacity: 24 }} />).replace(/<!-- -->/g, "");
    expect(text({ path: "/taken" })).toContain("Friday workshop: 21 of 24 taken");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(text(23)).not.toContain("23 of 24");
  });
});

describe("the list", () => {
  const at = (path: string) => new URL(`../src/recipes/${path}`, import.meta.url);
  it("names every recipe and every file there is", () => {
    const folders = readdirSync(at("."), { withFileTypes: true }).filter((e) => e.isDirectory());
    expect(RECIPES.map((r) => [r.id, [...r.files].sort()]).sort()).toEqual(folders.map((f) => [f.name, readdirSync(at(f.name)).sort()]).sort());
  });

  it("says the versions it was tested with", () => {
    const { devDependencies } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { devDependencies: Record<string, string> };
    for (const r of RECIPES) for (const [name, version] of Object.entries(r.testedWith ?? {})) expect(devDependencies[name], name).toBe(version);
  });

  // A recipe changed? Raise its version and run `vitest -u`. The snapshot is kept by version, so that one version means one text.
  it.each(RECIPES)("$id has a new version when it changes", ({ version, title: _, ...recipe }) => {
    const code = recipe.files.map((f) => readFileSync(at(`${recipe.id}/${f}`), "utf8").replace(/\r/g, ""));
    expect(createHash("sha256").update(JSON.stringify([recipe, code])).digest("hex").slice(0, 16)).toMatchSnapshot(`${recipe.id}@${version}`);
  });
});
