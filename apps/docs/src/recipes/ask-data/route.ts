import { createDesk } from "@parergon/core/ask";
import { convertToModelMessages, createUIMessageStreamResponse, isStepCount, jsonSchema, streamText, tool, toUIMessageStream, type LanguageModel, type UIMessage } from "ai";
import { z } from "zod";

/** Stands in for your database. However many rows it gives, the model reads about the same. */
const listOrders = async () => ({
  currency: "EUR",
  orders: [
    { order: 1, placed_on: "2026-10-03", market: "Germany", paid: 420, refund: 0 },
    { order: 2, placed_on: "2026-10-19", market: "Spain", paid: 180, refund: 180 },
    { order: 3, placed_on: "2026-11-08", market: "Germany", paid: 510, refund: 0 },
    { order: 4, placed_on: "2026-11-21", market: "Spain", paid: 260, refund: 0 },
  ],
});

const textOf = (m: UIMessage) => m.parts.map((p) => (p.type === "text" ? p.text : "")).join("");

/** Answers a POST from useChat. Pass the model of any provider the AI SDK supports. */
export async function answer(request: Request, model: LanguageModel, today = new Date().toISOString().slice(0, 10)): Promise<Response> {
  const { messages } = (await request.json()) as { messages: UIMessage[] };
  // One desk for each request. It holds the results the model may ask about, and the questions an answer is held to.
  const desk = createDesk({ questions: messages.filter((m) => m.role === "user").map(textOf), today });
  const tools = {
    // The model sees which fields there are and some of what they hold. The rows go to your page.
    list_orders: tool({ description: "Every order.", inputSchema: z.object({}), execute: listOrders, toModelOutput: desk.shows("orders") }),
    answer: tool({ ...desk.tool, inputSchema: jsonSchema(desk.tool.inputSchema) }),
  };
  const result = streamText({
    model,
    instructions: "For a question about the shop's data, look the data up if it is not here yet, then call answer. For anything else, reply in a sentence.",
    messages: await convertToModelMessages(messages, { tools }),
    tools,
    stopWhen: [desk.done, isStepCount(6)],
    prepareStep: desk.again,
  });
  return createUIMessageStreamResponse({ stream: toUIMessageStream({ stream: result.stream }) });
}
