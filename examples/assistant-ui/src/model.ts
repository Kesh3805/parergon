import type { ChatModelAdapter } from "@assistant-ui/react";

/** A scripted stand-in for a model and its tools. It calls no service and needs no key. */
const scripts = [
  {
    ask: /sales|month/i,
    say: "Here are sales for the last six months.",
    toolName: "get_sales",
    result: {
      currency: "USD",
      months: [
        { month: "2026-06", sales: 38240.5 },
        { month: "2026-07", sales: 41980.25 },
        { month: "2026-08", sales: 40115.75 },
        { month: "2026-09", sales: 46870.4 },
        { month: "2026-10", sales: 52310.9 },
        { month: "2026-11", sales: 61455.6 },
      ],
    },
  },
  {
    ask: /plan/i,
    say: "These are the three plans side by side.",
    toolName: "compare_plans",
    result: {
      currency: "USD",
      plans: [
        { plan: "Starter", price_per_month: 9.5, seats: 3, storage_gb: 20 },
        { plan: "Team", price_per_month: 29.5, seats: 10, storage_gb: 200 },
        { plan: "Business", price_per_month: 79.5, seats: 50, storage_gb: 1000 },
      ],
    },
  },
  { ask: /stock/i, say: "I tried the warehouse.", toolName: "get_stock", result: "The warehouse did not answer in time.", isError: true },
];

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

export const scripted: ChatModelAdapter = {
  async *run({ messages, abortSignal }) {
    const question = messages.at(-1)?.content.map((p) => (p.type === "text" ? p.text : "")).join("") ?? "";
    const script = scripts.find((s) => s.ask.test(question));
    const words = (script?.say ?? "This script only knows about sales, plans and stock.").split(" ");

    let text = "";
    for (const word of words) {
      await wait(40);
      if (abortSignal.aborted) return;
      text += text ? ` ${word}` : word;
      yield { content: [{ type: "text", text }] };
    }
    if (!script) return;

    const call = { type: "tool-call", toolCallId: crypto.randomUUID(), toolName: script.toolName, args: {}, argsText: "{}" } as const;
    yield { content: [{ type: "text", text }, call] };
    await wait(500);
    if (abortSignal.aborted) return;
    yield { content: [{ type: "text", text }, { ...call, result: script.result, isError: script.isError }] };
  },
};
