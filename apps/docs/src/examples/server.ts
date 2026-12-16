import { defaultCatalog, type JsonValue, type StreamEvent } from "@parergon/react";
import { checkPlan, promptFor, questionFor, readPlan, retryFor } from "@parergon/react/prompt";

/** Your model call: what was said so far, and back comes its reply. Any provider will do. */
type Turn = { role: "system" | "user" | "assistant"; content: string };
type Ask = (turns: readonly Turn[]) => Promise<string>;

const system = promptFor(defaultCatalog);

/** A plan that passes the checks, with one more try when the first does not. */
async function plan(question: string, ask: Ask, data: JsonValue) {
  const turns: Turn[] = [{ role: "system", content: system }, { role: "user", content: questionFor({ question, data }) }];
  for (let tries = 0; tries < 2; tries++) {
    const reply = await ask(turns);
    const read = readPlan(reply);
    const problems = !read.ok ? [read.problem] : read.surface ? checkPlan(read.surface, defaultCatalog, { data }) : [];
    if (read.ok && problems.length === 0) return read;
    turns.push({ role: "assistant", content: reply }, { role: "user", content: retryFor(problems) });
  }
  return undefined;
}

/** The events of one answer. The data comes from you; the model only wrote what is inside the plan. */
export async function* answer(messageId: string, question: string, ask: Ask, data: JsonValue): AsyncGenerator<StreamEvent> {
  let seq = 0;
  const from = () => ({ v: 1, messageId, streamId: "server", seq: seq++ }) as const;
  yield { ...from(), type: "message.start", data };
  const found = await plan(question, ask, data).catch(() => undefined);
  if (found?.text) yield { ...from(), type: "text.delta", partId: "text", delta: found.text };
  // Wrapped here, so nothing the model wrote can be an event of its own. The store still checks all of it.
  if (found?.surface) yield { ...from(), type: "surface.snapshot", surface: found.surface };
  yield { ...from(), type: "message.end", status: found ? "complete" : "error" };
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
