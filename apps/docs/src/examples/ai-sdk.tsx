import { fromUIMessage } from "@parergon/core/adapters";
import { ParergonMessage, ParergonProvider, type DataDescriptor } from "@parergon/react";

// A UIMessage, as useChat() gives it to you.
const uiMessage = {
  id: "m1",
  role: "assistant",
  parts: [
    { type: "tool-getRevenue", toolCallId: "c1", state: "output-available", input: {}, output: { total: 1482000 } },
    { type: "text", text: "Revenue came to **$1.48M**." },
  ],
};

const descriptors: DataDescriptor[] = [{ path: "/tools/c1/total", kind: "metric", label: "Revenue", unit: "USD" }];

export default function AiSdk() {
  // Only the tools you name here may put figures on screen.
  const message = fromUIMessage(uiMessage, { trustedTools: ["getRevenue"] });
  return (
    <ParergonProvider>
      <ParergonMessage message={message} descriptors={descriptors} />
    </ParergonProvider>
  );
}
