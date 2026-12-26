import { fromUIMessage } from "@parergon/react/adapters";
import { ParergonMessage, ParergonProvider } from "@parergon/react";
import { toolDescriptors, type ToolDescriptions } from "@parergon/react/describe";

// A UIMessage, as useChat() gives it to you.
const uiMessage = {
  id: "m1",
  role: "assistant",
  parts: [
    { type: "tool-getRevenue", toolCallId: "c1", state: "output-available", input: {}, output: { total: 1482000 } },
    { type: "text", text: "Revenue came to **$1.48M**." },
  ],
};

// What each tool returns, with paths from its own output. Write "auto" to have it worked out.
const tools: ToolDescriptions = {
  getRevenue: [{ path: "/total", kind: "metric", label: "Revenue", unit: "USD" }],
};

export default function AiSdk() {
  // Only the tools you name here may put figures on screen.
  const message = fromUIMessage(uiMessage, { trustedTools: Object.keys(tools) });
  return (
    <ParergonProvider>
      <ParergonMessage message={message} descriptors={toolDescriptors(message, tools)} />
    </ParergonProvider>
  );
}
