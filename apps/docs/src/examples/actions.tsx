import { ParergonMessage, ParergonProvider, s, type HostAction, type NormalizedMessageInput } from "@parergon/react";

const actions: Record<string, HostAction> = {
  change_seats: {
    schema: s.object({ seats: s.number() }),
    confirm: (payload) => `Change to ${payload?.["seats"]} seats?`,
    handler: async (payload, { actionId }) => {
      // Your server decides. actionId is unique per attempt, so a retry can be told from a repeat.
      await new Promise((done) => setTimeout(done, 700));
      console.log("sent", actionId, payload);
      return { message: `Changed to ${payload?.["seats"]} seats.` };
    },
  },
};

const message: NormalizedMessageInput = {
  id: "seats",
  parts: [
    {
      type: "surface",
      id: "seats",
      surface: {
        id: "seats",
        revision: 0,
        rootId: "form",
        nodes: {
          form: { id: "form", type: "Form", props: { submitLabel: "Change seats", onSubmit: { action: "change_seats", payload: { seats: { state: "seats" } } } }, children: ["seats"] },
          seats: { id: "seats", type: "Stepper", props: { label: "Seats", stateKey: "seats", min: 1, max: 50, defaultValue: 12 } },
        },
      },
    },
  ],
};

export default function Actions() {
  return (
    <ParergonProvider actions={actions}>
      <ParergonMessage message={message} />
    </ParergonProvider>
  );
}
