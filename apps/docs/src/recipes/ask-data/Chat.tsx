import { useChat } from "@ai-sdk/react";
import { AskPart } from "@parergon/react/ask";
import "@parergon/react/styles.css";
import "@parergon/react/ask.css";
import { useState } from "react";

export function Chat() {
  const chat = useChat(); // Posts to /api/chat.
  const [text, setText] = useState("");
  return (
    <main>
      {chat.messages.map((message) => (
        <div key={message.id} className={message.role}>
          {message.parts.map((part, i) =>
            // An answer finds its rows in the chat, and the next question is about what it was changed to.
            part.type === "text" ? <p key={i}>{part.text}</p> : <AskPart key={i} part={part} chat={chat} />,
          )}
        </div>
      ))}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (!text.trim() || chat.status !== "ready") return;
          void chat.sendMessage({ text });
          setText("");
        }}
      >
        <input aria-label="Question" value={text} onChange={(event) => setText(event.target.value)} />
        <button disabled={chat.status !== "ready"}>Ask</button>
      </form>
    </main>
  );
}
