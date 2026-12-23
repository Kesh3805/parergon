import { defaultCatalog, type JsonValue, type StreamEvent } from "@parergon/react";
import { answerWith, checkPlan, promptFor, questionFor, type Say } from "@parergon/react/prompt";

const rules = promptFor(defaultCatalog);

/**
 * The events of one answer. `say(rules, turns, signal)` is your own call to any model, and returns its reply as text.
 * The model is told what the fields of `data` are called, and not what they hold.
 */
export async function* answer(messageId: string, question: string, say: Say, data: JsonValue): AsyncGenerator<StreamEvent> {
  let seq = 0;
  const from = () => ({ v: 1, messageId, streamId: "server", seq: seq++ }) as const;
  yield { ...from(), type: "message.start", data };
  // A plan that breaks a rule goes back once with the reasons. If it is wrong again, it is not sent.
  const said = await answerWith(say, { rules, question: questionFor({ question, data }), check: (surface) => checkPlan(surface, defaultCatalog, { data }) }).catch(() => undefined);
  const found = said?.ok ? said : undefined;
  if (found?.text) yield { ...from(), type: "text.delta", partId: "text", delta: found.text };
  if (found?.surface) yield { ...from(), type: "surface.snapshot", surface: found.surface };
  yield { ...from(), type: "message.end", status: found ? "complete" : "error" };
}
