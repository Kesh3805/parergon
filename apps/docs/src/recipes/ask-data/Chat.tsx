import { useChat } from "@ai-sdk/react";
import { ParergonMessage, ParergonProvider } from "@parergon/react";
import { AskAnswer, resultOf, type Ask, type DeskAnswer } from "@parergon/react/ask";
import "@parergon/react/ask.css";
import "@parergon/react/styles.css";
import type { UIMessage } from "ai";
import { useState } from "react";

type Part = UIMessage["parts"][number];
const answerIn = (p: Part) => (p.type === "tool-answer" && "output" in p && p.state === "output-available" ? (p.output as DeskAnswer) : undefined);

/** Whether a reply has anything to see. An ask that was sent back has not. */
const says = (m: UIMessage) => m.parts.some((p) => (p.type === "text" ? p.text.trim() : "message" in (answerIn(p) ?? {})));

export function Reply({ message, all, onChange }: { readonly message: UIMessage; readonly all: readonly UIMessage[]; readonly onChange?: (call: string, ask: Ask) => void }) {
  return message.parts.map((p, i) => {
    const answer = answerIn(p);
    // `resultOf` finds the rows the answer was worked out from, so it can be changed here with no model.
    if (answer && "toolCallId" in p) return <AskAnswer key={i} answer={answer} data={"source" in answer ? resultOf(all, answer.source) : undefined} onChange={(ask) => onChange?.(p.toolCallId, ask)} />;
    return p.type === "text" && p.text.trim() ? <ParergonMessage key={i} id={`${message.id}-${i}`} message={p.text} streaming={p.state === "streaming"} /> : null;
  });
}

export function Chat() {
  const { messages, setMessages, sendMessage, status } = useChat(); // Posts to /api/chat.
  const [text, setText] = useState("");
  // The next question is about what is on the page, so the message keeps what an answer was changed to.
  const keep = (call: string, now: Ask) =>
    setMessages((all) => all.map((m) => ({ ...m, parts: m.parts.map((p) => ("toolCallId" in p && p.toolCallId === call && "output" in p ? ({ ...p, output: { ...(p.output as object), now } } as Part) : p)) })));
  return (
    <ParergonProvider>
      {messages.map((m) => (m.role === "user" ? <h2 key={m.id}>{m.parts.map((p) => (p.type === "text" ? p.text : ""))}</h2> : <Reply key={m.id} message={m} all={messages} onChange={keep} />))}
      <p role="status">{status !== "ready" ? "Working it out" : messages.at(-1)?.role === "assistant" && !says(messages.at(-1)!) ? "No answer came of that. Try asking it another way." : ""}</p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!text.trim() || status !== "ready") return;
          void sendMessage({ text });
          setText("");
        }}
      >
        <input aria-label="Question" value={text} onChange={(e) => setText(e.target.value)} />
        <button disabled={status !== "ready"}>Ask</button>
      </form>
    </ParergonProvider>
  );
}
