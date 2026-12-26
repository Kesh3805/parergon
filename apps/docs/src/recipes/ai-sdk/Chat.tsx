import { useChat } from "@ai-sdk/react";
import { fromUIMessage } from "@parergon/react/adapters";
import { ParergonMessage, ParergonProvider } from "@parergon/react";
import { readTools, type ToolDescriptions } from "@parergon/react/describe";
import "@parergon/react/styles.css";
import type { UIMessage } from "ai";
import { useState } from "react";

// Only the tools named here may put figures on screen. The layout is worked out from what the tool returned.
// The units are said because whole numbers beside "USD" could be dollars or cents.
const tools: ToolDescriptions = { getRevenue: { "/total": { unit: "USD" }, "/months/*/revenue": { unit: "USD" } } };

export function Reply({ message }: { readonly message: UIMessage }) {
  const trusted = fromUIMessage(message, { trustedTools: Object.keys(tools) });
  const read = readTools(trusted, tools, (problem, tool) => console.warn(tool, problem.path, problem.reason));
  return <ParergonMessage message={read.message} descriptors={read.descriptors} />;
}

export function Chat() {
  const { messages, sendMessage, status } = useChat(); // Posts to /api/chat.
  const [text, setText] = useState("");
  return (
    <ParergonProvider>
      {messages.map((m) => (m.role === "user" ? <h2 key={m.id}>{m.parts.map((p) => (p.type === "text" ? p.text : ""))}</h2> : <Reply key={m.id} message={m} />))}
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
