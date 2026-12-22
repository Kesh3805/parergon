import { useState } from "react";
import { defaultCatalog, ParergonMessage, ParergonProvider } from "@parergon/react";
import { gateCatalog, GateProvider, type ExecuteReply, type ExecuteRequest, type GatedActions, type Plan } from "@parergon/react/gate";

/** Stands in for your server. The order, the plans and the answers live there, and so do the checks. */
function pretendServer() {
  const order = { version: 1, refunded: 0, paid: 239.82 };
  const plans = new Map<string, Plan>();
  const answers = new Map<string, ExecuteReply>();
  return {
    prepare(): Plan | { refused: string } {
      // First: may this person refund this order?
      if (order.refunded > 0) return { refused: "This order was already refunded." };
      const now = Date.now();
      const plan: Plan = {
        id: crypto.randomUUID(),
        title: "Refund order FH-20418",
        target: "Ana Duarte, card ending 4402",
        changes: [
          { field: "Refunded", before: 0, after: order.paid, unit: "USD" },
          { field: "Order status", before: "Paid", after: "Refunded" },
        ],
        effects: ["Emails Ana a receipt"],
        undo: false,
        fingerprint: `order-v${order.version}`,
        sentAt: new Date(now).toISOString(),
        expiresAt: new Date(now + 5 * 60_000).toISOString(),
      };
      plans.set(plan.id, plan);
      return plan;
    },
    execute({ planId, key }: ExecuteRequest): ExecuteReply {
      // The key comes first: the same approval always gets the same answer.
      const before = answers.get(key);
      if (before) return before;
      const plan = plans.get(planId);
      let answer: ExecuteReply = { status: "failed", reason: "There is no such plan." };
      if (plan && Date.now() >= Date.parse(plan.expiresAt)) answer = { status: "expired" };
      else if (plan && plan.fingerprint !== `order-v${order.version}`) answer = { status: "changed", reason: "The order was edited after you saw it" };
      else if (plan) {
        order.refunded = order.paid;
        order.version++;
        answer = { status: "done", message: `Refunded $${order.refunded} to the card ending 4402.` };
      }
      answers.set(key, answer);
      return answer;
    },
    edit() {
      order.paid = 199;
      order.version++;
    },
  };
}

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const labels = { refund_order: { label: "Refund an order" } };
// Once, outside your components.
const catalog = { ...defaultCatalog, ...gateCatalog(labels) };

// The model names the action and points at the order. It cannot write what will change.
const surface = {
  id: "refund",
  revision: 0,
  rootId: "ask",
  nodes: { ask: { id: "ask", type: "GatedAction", props: { action: "refund_order", input: { path: "/order/id" } } } },
};

export default function Gated() {
  const [server] = useState(pretendServer);
  const [loseReply, setLoseReply] = useState(false);
  const actions: GatedActions = {
    refund_order: {
      ...labels.refund_order,
      prepare: () => wait(500).then(server.prepare),
      execute: async (request) => {
        const reply = server.execute(request);
        await wait(700);
        // It was done, and nobody heard. Sending it again gives the same answer.
        if (loseReply && request.try === 1) throw new Error("The connection was lost");
        return reply;
      },
    },
  };
  return (
    <GateProvider actions={actions}>
      <div className="choose" role="group" aria-label="The first reply">
        {[false, true].map((lose) => (
          <button key={String(lose)} type="button" aria-pressed={lose === loseReply} onClick={() => setLoseReply(lose)}>
            {lose ? "Reply lost" : "Reply arrives"}
          </button>
        ))}
      </div>
      <ParergonProvider registry={catalog}>
        <ParergonMessage message={{ id: "refund", parts: [{ type: "surface", id: "refund", surface }] }} data={{ order: { id: "FH-20418" } }} />
      </ParergonProvider>
      <button type="button" className="replay" onClick={server.edit}>
        Edit the order meanwhile
      </button>
    </GateProvider>
  );
}
