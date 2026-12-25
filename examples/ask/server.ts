/**
 * One small server: the page through Vite, and /api/chat.
 *
 * It is an ordinary chat with tools. The desk adds two things: the model is shown what a result holds instead of its
 * rows, and it answers through one more tool. There is no code here for any question.
 *
 * With `--database` the orders are a table, and no tool looks them up: a question is one query for a line per group.
 */
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createDesk } from "@parergon/core/ask";
import { convertToModelMessages, isStepCount, jsonSchema, pipeUIMessageStreamToResponse, streamText, tool, toUIMessageStream, type UIMessage } from "ai";
import { createServer } from "node:http";
import { createServer as createVite } from "vite";
import { z } from "zod";
import { openOrders } from "./database.ts";
import { listOrders, listStock, TERMS } from "./src/shop.ts";

const google = createGoogleGenerativeAI({ apiKey: process.env["GEMINI_API_KEY"], ...(process.env["GEMINI_URL"] ? { baseURL: process.env["GEMINI_URL"] } : {}) });
const model = google(process.env["MODEL"] ?? "gemini-3.5-flash-lite");
const questionsIn = (messages: readonly UIMessage[]) => messages.filter((m) => m.role === "user").map((m) => m.parts.map((p) => (p.type === "text" ? p.text : "")).join(""));

/** An error from a provider can repeat what was sent to it. */
const onError = () => "The model did not answer. Try again in a moment.";
const inDatabase = process.argv.includes("--database");
const INSTRUCTIONS = "You help the people who run a small outdoor shop. For a question about its data, look the data up if it is not here yet, then call answer. For anything else, reply in a sentence.";

async function answerFromTable(messages: UIMessage[]) {
  const desk = createDesk({ questions: questionsIn(messages), today: "2026-12-01", tables: [await openOrders()] });
  const tools = { answer: tool({ ...desk.tool, inputSchema: jsonSchema(desk.tool.inputSchema) }) };
  const result = streamText({ model, instructions: `${INSTRUCTIONS}\n\n${desk.about}`, messages: await convertToModelMessages(messages, { tools }), tools, stopWhen: [desk.done, isStepCount(6)], prepareStep: desk.again });
  return { steps: result.steps, stream: toUIMessageStream({ stream: result.stream, onError }) };
}

async function answer(messages: UIMessage[]) {
  const desk = createDesk({ questions: questionsIn(messages), today: "2026-12-01", terms: TERMS });
  const tools = {
    list_orders: tool({ description: "Every order since January 2025.", inputSchema: z.object({}), execute: listOrders, toModelOutput: desk.shows("orders") }),
    list_stock: tool({ description: "What is in stock now, and when more could arrive.", inputSchema: z.object({}), execute: listStock, toModelOutput: desk.shows("stock") }),
    answer: tool({ ...desk.tool, inputSchema: jsonSchema(desk.tool.inputSchema) }),
  };
  const result = streamText({
    model,
    instructions: INSTRUCTIONS,
    messages: await convertToModelMessages(messages, { tools }),
    tools,
    stopWhen: [desk.done, isStepCount(6)],
    prepareStep: desk.again,
  });
  return { steps: result.steps, stream: toUIMessageStream({ stream: result.stream, onError }) };
}

const vite = await createVite({ server: { middlewareMode: true } });
const port = Number(process.env["PORT"] ?? 5191);
createServer(async (request, response) => {
  if (request.method !== "POST" || (request.url !== "/api/chat" && request.url !== "/api/ask")) return vite.middlewares(request, response);
  let body = "";
  for await (const chunk of request) if ((body += chunk).length > 4_000_000) return response.writeHead(413).end();
  // A button under an answer. Its ask is a question like any other, and is checked like one.
  if (request.url === "/api/ask") {
    try {
      const { question, ask } = JSON.parse(body) as { question: unknown; ask: unknown };
      const found = await (await openOrders()).answer(String(question), ask);
      return response.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(found));
    } catch {
      return response.writeHead(400).end();
    }
  }
  let messages: UIMessage[];
  try {
    ({ messages } = JSON.parse(body) as { messages: UIMessage[] });
    if (!questionsIn(messages).at(-1)?.trim()) throw new Error("No question");
  } catch {
    return response.writeHead(400).end();
  }
  const result = await (inDatabase ? answerFromTable(messages) : answer(messages));
  if (process.env["LOG"]) void Promise.resolve(result.steps).then((steps) => console.log(JSON.stringify({ asked: questionsIn(messages).at(-1), steps: steps.length, in: steps.map((s) => s.usage.inputTokens), out: steps.map((s) => s.usage.outputTokens), calls: steps.flatMap((s) => s.toolCalls.map((c) => [c.toolName, c.input])) })), () => {});
  await pipeUIMessageStreamToResponse({ response, stream: result.stream });
}).listen(port, "127.0.0.1", () => console.log(`http://localhost:${port}`));
