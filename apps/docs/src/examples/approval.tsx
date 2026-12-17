import { useState } from "react";
import { ParergonMessage, ParergonProvider, type HostAction } from "@parergon/react";
import { agentPacks } from "@parergon/react/agents";

// Your app wrote this down when its agent asked. The model only says where it is.
const asked = {
  id: "req-318",
  action: "Refund order FH-20418",
  target: "Ana Duarte, card ending 4402",
  by: "Support agent",
  why: "The parcel was lost and the carrier confirmed it.",
  amount: 239.82,
  currency: "USD",
  effects: ["Sends the money back to the card", "Closes the support request"],
  undo: false,
  status: "pending",
};

const id = { path: "/request/id" };
const surface = {
  id: "ask",
  revision: 0,
  rootId: "ask",
  nodes: {
    ask: {
      id: "ask",
      type: "Approval",
      props: {
        data: { path: "/request" },
        onApprove: { action: "answer_request", payload: { id, answer: "approve" } },
        onDecline: { action: "answer_request", payload: { id, answer: "decline" } },
      },
    },
  },
};

export default function Approval() {
  const [request, setRequest] = useState(asked);
  const actions: Record<string, HostAction> = {
    answer_request: {
      handler: (payload) => {
        const { id, answer } = payload as { id: string; answer: string };
        // On your server: is it still open, and may this person answer it? Only then act, and write down the outcome.
        if (id !== request.id || request.status !== "pending") throw new Error("This was already answered.");
        setRequest({ ...request, status: answer === "approve" ? "approved" : "declined" });
      },
    },
  };
  return (
    <ParergonProvider registry={agentPacks.approvals.catalog} actions={actions}>
      <ParergonMessage message={{ id: "refund", parts: [{ type: "surface", id: "ask", surface }] }} data={{ request }} />
    </ParergonProvider>
  );
}
