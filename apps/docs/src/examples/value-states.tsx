import { ParergonMessage, ParergonProvider, type NormalizedMessageInput } from "@parergon/react";

const kpi = (id: string, label: string) => ({ id, type: "Kpi", props: { label, value: { path: `/${id}` } } });

const message: NormalizedMessageInput = {
  id: "states",
  parts: [
    {
      type: "surface",
      id: "states",
      surface: {
        id: "states",
        revision: 0,
        rootId: "grid",
        nodes: {
          grid: { id: "grid", type: "Grid", props: { columns: 3 }, children: ["refunds", "target", "returns", "salary", "forecast"] },
          refunds: kpi("refunds", "Refunds"),
          target: kpi("target", "Target"),
          returns: kpi("returns", "Returns"),
          salary: kpi("salary", "Average salary"),
          forecast: kpi("forecast", "Forecast"),
        },
      },
    },
  ],
};

export default function ValueStates() {
  return (
    <ParergonProvider>
      <ParergonMessage
        message={message}
        data={{ refunds: 0, target: null, salary: 84000 /* "returns" is not here at all */ }}
        annotations={{ "/salary": "suppressed", "/forecast": "loading" }}
      />
    </ParergonProvider>
  );
}
