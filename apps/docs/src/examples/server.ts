import { defaultCatalog, type JsonValue, type StreamEvent } from "@parergon/react";
import { answerWith, checkPlan, promptFor, questionFor, type Say } from "@parergon/react/prompt";

const rules = promptFor(defaultCatalog);

/** The events of one answer. The data comes from you; the model only wrote what is inside the plan. */
export async function* answer(messageId: string, question: string, say: Say, data: JsonValue): AsyncGenerator<StreamEvent> {
  let seq = 0;
  const from = () => ({ v: 1, messageId, streamId: "server", seq: seq++ }) as const;
  yield { ...from(), type: "message.start", data };
  // `say` is your model call, with any provider. A plan that breaks a rule goes back once, and one that does not is read again.
  const said = await answerWith(say, { rules, question: questionFor({ question, data }), check: (surface) => checkPlan(surface, defaultCatalog, { data }) }).catch(() => undefined);
  const found = said?.ok ? said : undefined;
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
