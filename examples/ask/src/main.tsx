import { useChat } from "@ai-sdk/react";
import { ParergonMessage } from "@parergon/react";
import { AskAnswer, resultOf, type Ask, type DeskAnswer } from "@parergon/react/ask";
import "@parergon/react/ask.css";
import "@parergon/react/styles.css";
import type { UIMessage } from "ai";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import "./page.css";

type Part = UIMessage["parts"][number];
const answerIn = (p: Part) => (p.type === "tool-answer" && "output" in p && p.state === "output-available" ? (p.output as DeskAnswer) : undefined);

function Chat() {
  const { messages, setMessages, sendMessage, status, error } = useChat();
  const [text, setText] = useState("");
  const busy = status === "submitted" || status === "streaming";
  // The next question is about what is on the page, so the message keeps what an answer was changed to.
  const keep = (id: string, ask: Ask) =>
    setMessages((all) => all.map((m) => ({ ...m, parts: m.parts.map((p) => ("toolCallId" in p && p.toolCallId === id && "output" in p ? ({ ...p, output: { ...(p.output as object), now: ask } } as Part) : p)) })));
  return (
    <main>
      <h1>Ask the shop</h1>
      {messages.map((m) =>
        m.role === "user" ? (
          <h2 key={m.id}>{m.parts.map((p) => (p.type === "text" ? p.text : ""))}</h2>
        ) : (
          <article key={m.id}>
            {m.parts.map((p, i) => {
              const answer = answerIn(p);
              if (answer && "toolCallId" in p) return <AskAnswer key={i} answer={answer} data={"source" in answer ? resultOf(messages, answer.source) : undefined} onChange={(ask) => keep(p.toolCallId, ask)} />;
              return p.type === "text" && p.text.trim() ? <ParergonMessage key={i} id={`${m.id}-${i}`} message={p.text} streaming={p.state === "streaming"} /> : null;
            })}
          </article>
        ),
      )}
      <p className="wait" role="status">{busy ? "Working it out" : ""}</p>
      {error ? <p role="alert">{error.message}</p> : null}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!text.trim() || busy) return;
          void sendMessage({ text });
          setText("");
        }}
      >
        <input aria-label="Question" value={text} onChange={(e) => setText(e.target.value)} placeholder="Which market sold the most last month?" />
        <button disabled={busy}>Ask</button>
      </form>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(<Chat />);
