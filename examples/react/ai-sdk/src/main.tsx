import { useChat } from "@ai-sdk/react";
import { fromUIMessage } from "@parergon/react/adapters";
import { defaultCatalog, ParergonMessage, ParergonProvider } from "@parergon/react";
import { insightSet, workSet } from "@parergon/react/extras";
import "@parergon/react/extras.css";
import "@parergon/react/styles.css";
import { useState } from "react";
import { createRoot } from "react-dom/client";
import type { ShopMessage } from "./message.ts";
import "./page.css";

const catalog = { ...defaultCatalog, ...insightSet, ...workSet };

/** The text and the data as the adapter reads them, and the plan beside them. The engine checks the plan again as it draws. */
function answerOf(message: ShopMessage) {
  // Only "shop" is named, so only it is data. The plan is not, and cannot bring a figure with it.
  const read = fromUIMessage(message, { trustedTools: ["shop"] });
  const plan = message.parts.find((p) => p.type === "data-plan");
  return plan ? { ...read, parts: [...read.parts, { type: "surface" as const, id: plan.data.id, surface: plan.data }] } : read;
}

function Chat() {
  const { messages, sendMessage, status, error } = useChat<ShopMessage>();
  const [text, setText] = useState("");
  const busy = status === "submitted" || status === "streaming";
  return (
    <main>
      <h1>Ask about the shop</h1>
      {messages.map((m) => (m.role === "user" ? <h2 key={m.id}>{m.parts.map((p) => (p.type === "text" ? p.text : ""))}</h2> : <ParergonMessage key={m.id} message={answerOf(m)} />))}
      <p role="status">{status === "submitted" ? "Planning an answer…" : ""}</p>
      {error ? <p role="alert">{error.message}</p> : null}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!text.trim() || busy) return;
          void sendMessage({ text });
          setText("");
        }}
      >
        <input aria-label="Question" value={text} onChange={(e) => setText(e.target.value)} placeholder="How is revenue moving?" />
        <button disabled={busy}>Ask</button>
      </form>
    </main>
  );
}

createRoot(document.getElementById("root")!).render(
  <ParergonProvider registry={catalog}>
    <Chat />
  </ParergonProvider>,
);
