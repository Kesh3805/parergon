/**
 * One small server: the page through Vite, and /api/chat on the AI SDK's own transport.
 *
 * The app looks its figures up. The model is told what they are called, and plans how to show them. The plan is
 * checked here, and the answer goes out as a UI message: text, the app's data, and the plan.
 */
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { defaultCatalog } from "@parergon/react";
import { insightSet, workSet } from "@parergon/react/extras";
import { checkPlan, promptFor, questionFor, readPlan, retryFor, type Plan } from "@parergon/react/prompt";
import { createUIMessageStream, generateText, pipeUIMessageStreamToResponse, type ModelMessage } from "ai";
import { createServer } from "node:http";
import { createServer as createVite } from "vite";
import { lookUp, NOTES } from "./src/data.ts";
import type { ShopMessage } from "./src/message.ts";

const catalog = { ...defaultCatalog, ...insightSet, ...workSet };
const google = createGoogleGenerativeAI({ apiKey: process.env["GEMINI_API_KEY"], ...(process.env["GEMINI_URL"] ? { baseURL: process.env["GEMINI_URL"] } : {}) });
const RULES = promptFor(catalog, { about: "You answer questions about a small shop for the people who run it." });

/** Asks, and asks once more with what was wrong. A plan that is wrong twice is not sent. */
async function planFor(question: string, data: object): Promise<Extract<Plan, { ok: true }> | undefined> {
  const messages: ModelMessage[] = [{ role: "user", content: questionFor({ question, data, notes: NOTES, today: new Date().toISOString().slice(0, 10) }) }];
  for (let tries = 0; tries < 2; tries++) {
    const { text } = await generateText({ model: google("gemini-3.5-flash-lite"), instructions: RULES, messages, abortSignal: AbortSignal.timeout(30_000) });
    const plan = readPlan(text);
    const problems = plan.ok ? (plan.surface ? checkPlan(plan.surface, catalog, { data, notes: NOTES }) : []) : [plan.problem];
    if (plan.ok && problems.length === 0) return plan;
    console.warn(`Asked again:\n${problems.join("\n")}`);
    messages.push({ role: "assistant", content: text || "{}" }, { role: "user", content: retryFor(problems) });
  }
  return undefined;
}

const vite = await createVite({ server: { middlewareMode: true } });
const port = Number(process.env["PORT"] ?? 5190);
createServer(async (request, response) => {
  if (request.method !== "POST" || request.url !== "/api/chat") return vite.middlewares(request, response);
  let body = "";
  for await (const chunk of request) if ((body += chunk).length > 100_000) return response.writeHead(413).end();
  let question: string | undefined;
  try {
    const { messages } = JSON.parse(body) as { messages: ShopMessage[] };
    question = messages.at(-1)?.parts.flatMap((p) => (p.type === "text" ? [p.text] : [])).join("\n").trim();
  } catch {
    // Not a chat request. Answered below.
  }
  if (!question || question.length > 1000) return response.writeHead(400).end();
  const asked = question;

  const stream = createUIMessageStream<ShopMessage>({
    execute: async ({ writer }) => {
      writer.write({ type: "start" });
      // The shape a plan points into must be the shape the page has: `fromUIMessage` puts a part named "shop" at /data/shop.
      const shop = await lookUp();
      const plan = await planFor(asked, { data: { shop } });
      writer.write({ type: "data-shop", data: shop });
      if (plan?.surface) writer.write({ type: "data-plan", data: plan.surface });
      writer.write({ type: "text-start", id: "text" });
      writer.write({ type: "text-delta", id: "text", delta: plan ? (plan.text ?? "") : "I could not work out a good way to answer that. Try asking it another way." });
      writer.write({ type: "text-end", id: "text" });
      writer.write({ type: "finish" });
    },
    // An error from a provider can repeat what was sent to it.
    onError: () => "The model did not answer. Try again in a moment.",
  });
  await pipeUIMessageStreamToResponse({ response, stream });
}).listen(port, "127.0.0.1", () => console.log(`http://localhost:${port}`));
