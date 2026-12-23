import { useChat } from "@ai-sdk/react";
import { fromUIMessage } from "@parergon/core/adapters";
import { ParergonMessage, ParergonProvider } from "@parergon/react";
import { toolDescriptors, type ToolDescriptions } from "@parergon/react/describe";
import "@parergon/react/styles.css";
import type { UIMessage } from "ai";
import { useState } from "react";

// Only the tools named here may put figures on screen. "auto" works the layout out from what the tool returned.
const tools: ToolDescriptions = { getRevenue: "auto" };

export function Reply({ message }: { readonly message: UIMessage }) {
  const read = fromUIMessage(message, { trustedTools: Object.keys(tools) });
  return <ParergonMessage message={read} descriptors={toolDescriptors(read, tools)} />;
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
