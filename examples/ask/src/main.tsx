import { useChat } from "@ai-sdk/react";
import { ParergonMessage } from "@parergon/react";
import { AskPart, type DeskAnswer, type LoadAnswer } from "@parergon/react/ask";
import "@parergon/react/ask.css";
import "@parergon/react/styles.css";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import "./page.css";

/** For answers worked out in the database: a press goes to the server, which checks it and asks the table. */
const load: LoadAnswer = async (question, ask) => {
  const response = await fetch("/api/ask", { method: "POST", body: JSON.stringify({ question, ask }) });
  if (!response.ok) throw new Error("Not found");
  return response.json() as Promise<DeskAnswer>;
};

function Chat() {
  const chat = useChat();
  const { messages, sendMessage, status, error } = chat;
  const [text, setText] = useState("");
  const busy = status === "submitted" || status === "streaming";
  return (
    <main>
      <h1>Ask the shop</h1>
      {messages.map((m) =>
        m.role === "user" ? (
          <h2 key={m.id}>{m.parts.map((p) => (p.type === "text" ? p.text : ""))}</h2>
        ) : (
          <article key={m.id}>
            {m.parts.map((p, i) => (p.type !== "text" ? <AskPart key={i} part={p} chat={chat} load={load} /> : p.text.trim() ? <ParergonMessage key={i} id={`${m.id}-${i}`} message={p.text} streaming={p.state === "streaming"} /> : null))}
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
