import { AssistantRuntimeProvider, ComposerPrimitive, MessagePartPrimitive, MessagePrimitive, ThreadPrimitive, useLocalRuntime } from "@assistant-ui/react";
import "@parergon/react/tool-answer.css";
import { createRoot } from "react-dom/client";
import { scripted } from "./model.ts";
import { ToolResult } from "./ToolResult.tsx";
import "./page.css";

const questions = ["How are sales by month?", "Compare the three plans", "What is in stock?"];

const UserMessage = () => (
  <MessagePrimitive.Root className="user">
    <MessagePrimitive.Parts />
  </MessagePrimitive.Root>
);

const AssistantMessage = () => (
  <MessagePrimitive.Root className="assistant">
    <MessagePrimitive.Parts>
      {({ part }) => {
        if (part.type === "text") return <p><MessagePartPrimitive.Text /></p>;
        // A tool UI registered with assistant-ui wins. Parergon draws the rest.
        if (part.type === "tool-call") return part.toolUI ?? <ToolResult {...part} />;
        return null;
      }}
    </MessagePrimitive.Parts>
  </MessagePrimitive.Root>
);

function Chat() {
  return (
    <AssistantRuntimeProvider runtime={useLocalRuntime(scripted)}>
      <ThreadPrimitive.Root className="thread">
        <ThreadPrimitive.Viewport className="viewport">
          <header>
            <h1>Parergon in assistant-ui</h1>
            <p className="note">Scripted answers. No model, key or network.</p>
          </header>
          <ThreadPrimitive.Messages>{({ message }) => (message.role === "user" ? <UserMessage /> : <AssistantMessage />)}</ThreadPrimitive.Messages>
          <ThreadPrimitive.ViewportFooter className="footer">
            <div className="suggestions">
              {questions.map((q) => (
                <ThreadPrimitive.Suggestion key={q} prompt={q} send>{q}</ThreadPrimitive.Suggestion>
              ))}
            </div>
            <ComposerPrimitive.Root className="composer">
              <ComposerPrimitive.Input aria-label="Question" placeholder="Ask about sales or plans" rows={1} />
              <ComposerPrimitive.Send>Ask</ComposerPrimitive.Send>
            </ComposerPrimitive.Root>
          </ThreadPrimitive.ViewportFooter>
        </ThreadPrimitive.Viewport>
      </ThreadPrimitive.Root>
    </AssistantRuntimeProvider>
  );
}

createRoot(document.getElementById("root")!).render(<Chat />);
