import { ToolAnswer } from "@parergon/react/tool-answer";
import "@parergon/react/tool-answer.css";
import type { UIMessage } from "ai";

/** The parts of one message. Only the results of tools named here are drawn. */
export function Parts({ message }: { readonly message: UIMessage }) {
  return message.parts.map((part, i) => {
    if (part.type === "text") return <p key={i}>{part.text}</p>;
    if (part.type !== "tool-getRevenue" || !("state" in part)) return null;
    if (part.state === "output-error") return <p key={i} role="alert">{part.errorText}</p>;
    if (part.state !== "output-available" || part.preliminary) return <p key={i}>Looking up revenue…</p>;
    return <ToolAnswer key={i} result={part.output} amounts="whole" fallback={<p>{String(part.output)}</p>} />;
  });
}
