import { convertToModelMessages, createUIMessageStreamResponse, isStepCount, streamText, toUIMessageStream, type LanguageModel, type UIMessage } from "ai";
import { z } from "zod";

/** Stands in for your database. */
const revenue = async (year: number) => ({
  currency: "USD",
  total: 1482000,
  months: [
    { month: `${year}-04`, revenue: 471000 },
    { month: `${year}-05`, revenue: 489000 },
    { month: `${year}-06`, revenue: 522000 },
  ],
});

/** Answers a POST from useChat. Pass the model of any provider the AI SDK supports. */
export async function answer(request: Request, model: LanguageModel): Promise<Response> {
  const { messages } = (await request.json()) as { messages: UIMessage[] };
  const result = streamText({
    model,
    messages: await convertToModelMessages(messages),
    // One step to call the tool, and one to write about what it returned.
    stopWhen: isStepCount(3),
    tools: {
      getRevenue: {
        description: "Revenue by month for the second quarter of a year",
        inputSchema: z.object({ year: z.number() }),
        execute: ({ year }: { year: number }) => revenue(year),
      },
    },
  });
  return createUIMessageStreamResponse({ stream: toUIMessageStream({ stream: result.stream }) });
}
