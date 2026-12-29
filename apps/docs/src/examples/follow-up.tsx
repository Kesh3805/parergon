import { changesForModel, ParergonMessage, ParergonProvider, type NormalizedMessageInput, type ReaderChange } from "@parergon/react";
import { useState } from "react";

const message: NormalizedMessageInput = {
  id: "offer",
  parts: [
    { type: "text", id: "words", text: "For **12 seats** I would take the Team plan, paid by the month. Change it if your team is larger." },
    {
      type: "surface",
      id: "offer",
      surface: {
        id: "offer",
        revision: 0,
        rootId: "card",
        nodes: {
          card: { id: "card", type: "Card", props: {}, children: ["seats", "total"] },
          seats: { id: "seats", type: "Slider", props: { label: "Seats", stateKey: "seats", min: 1, max: 60, defaultValue: 12 } },
          total: { id: "total", type: "Calculation", props: { label: "Each month", stateKey: "total", how: "multiply", unit: "USD", terms: [{ label: "Seats", value: { state: "seats" } }, { label: "Price of a seat", value: { path: "/seat_usd" }, unit: "USD" }] } },
        },
      },
    },
  ],
};

export default function FollowUp() {
  const [changes, setChanges] = useState<readonly ReaderChange[]>([]);
  const said = changesForModel(changes, { includeFigures: true });
  return (
    <ParergonProvider>
      <ParergonMessage message={message} data={{ seat_usd: 18 }} onChange={setChanges} />
      <p className="console" role="status">
        {said === "" ? "Nothing was changed, so the model is told nothing more. Move the slider." : "Sent with the next question:"}
      </p>
      {said === "" ? null : <pre className="console">{said}</pre>}
    </ParergonProvider>
  );
}
