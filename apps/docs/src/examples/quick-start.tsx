import { ParergonMessage, ParergonProvider, type DataDescriptor } from "@parergon/react";
import "@parergon/react/styles.css";

// What your server already knows. No model has touched it.
const result = { total: 1482000, change: 217000 };

const descriptors: DataDescriptor[] = [
  {
    path: "/total",
    kind: "metric",
    label: "Second-quarter revenue",
    unit: "USD",
    provenance: { source: "Finance export", asOf: "2026-06-30" },
  },
];

export default function Answer() {
  return (
    <ParergonProvider onDiagnostic={(d) => console.warn(d.code, d.message)}>
      <ParergonMessage
        message="The second quarter was the **strongest so far**."
        data={result}
        descriptors={descriptors}
      />
    </ParergonProvider>
  );
}
