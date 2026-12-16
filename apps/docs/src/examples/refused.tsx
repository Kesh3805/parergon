import { ParergonMessage, ParergonProvider, type Diagnostic, type NormalizedMessageInput } from "@parergon/react";
import { useState } from "react";

const surface = (id: string, label: string, value: unknown) => ({
  type: "surface" as const,
  id,
  surface: { id, revision: 0, rootId: "kpi", nodes: { kpi: { id: "kpi", type: "Kpi", props: { label, unit: "USD", value } } } },
});

const message: NormalizedMessageInput = {
  id: "refused",
  parts: [
    surface("real", "Revenue, from your data", { path: "/revenue" }),
    surface("invented", "Revenue, typed by the model", 9999999),
  ],
};

export default function Refused() {
  const [reasons, setReasons] = useState<Diagnostic[]>([]);
  return (
    <ParergonProvider onDiagnostic={(d) => setReasons((all) => [...all, d])}>
      <ParergonMessage message={message} data={{ revenue: 1482000 }} />
      {reasons.map((d) => (
        <p key={d.code} className="console">
          <code>{d.code}</code> {d.message}
        </p>
      ))}
    </ParergonProvider>
  );
}
