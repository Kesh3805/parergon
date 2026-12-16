import type { JsonValue, StreamEvent } from "@parergon/react";
import { componentList } from "./component-list";

/** Your model call: a prompt in, its reply out. Any provider will do. */
type Ask = (prompt: string) => Promise<string>;

const prompt = (question: string, shape: string) => `Answer the question with JSON and nothing else:
{ "text": "one or two sentences in Markdown", "surface": { "id": "main", "revision": 0, "rootId": "...", "nodes": { "<id>": { "id": "<id>", "type": "...", "props": {}, "children": [] } } } }

Never type a figure into a prop that must bind. Point at the data: { "path": "/months", "pipe": [{ "sum": "revenue" }] }

Components:
${componentList()}

Data, by name and type:
${shape}

Question: ${question}`;

/** The events of one answer. The data comes from you; the model only wrote what is inside `plan`. */
export async function* answer(messageId: string, question: string, ask: Ask, data: JsonValue, shape: string): AsyncGenerator<StreamEvent> {
  let seq = 0;
  const from = () => ({ v: 1, messageId, streamId: "server", seq: seq++ }) as const;
  yield { ...from(), type: "message.start", data };
  try {
    const plan = JSON.parse(await ask(prompt(question, shape))) as { text?: unknown; surface?: never };
    if (typeof plan.text === "string") yield { ...from(), type: "text.delta", partId: "text", delta: plan.text };
    // Wrapped here, so nothing the model wrote can be an event of its own. The store checks the rest.
    if (plan.surface) yield { ...from(), type: "surface.snapshot", surface: plan.surface };
    yield { ...from(), type: "message.end" };
  } catch {
    yield { ...from(), type: "message.end", status: "error" };
  }
}

/** One event per line, as `follow` in transport.ts reads them. */
export const lines = (events: AsyncGenerator<StreamEvent>) =>
  new ReadableStream<string>({
    async pull(to) {
      const { done, value } = await events.next();
      if (done) to.close();
      else to.enqueue(`${JSON.stringify(value)}\n`);
    },
  }).pipeThrough(new TextEncoderStream());
