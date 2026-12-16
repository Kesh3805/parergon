import { ParergonMessage, ParergonProvider, type NormalizedMessageInput } from "@parergon/react";

const sales = [
  { quarter: "Q1", region: "North", revenue: 520000 },
  { quarter: "Q1", region: "West", revenue: 435000 },
  { quarter: "Q1", region: "South", revenue: 310000 },
  { quarter: "Q2", region: "West", revenue: 600000 },
  { quarter: "Q2", region: "North", revenue: 560000 },
  { quarter: "Q2", region: "South", revenue: 322000 },
];

const inQuarter = { filter: { field: "quarter", eq: { state: "quarter" } } };

const message: NormalizedMessageInput = {
  id: "planned",
  parts: [
    {
      type: "surface",
      id: "sales",
      surface: {
        id: "sales",
        revision: 0,
        rootId: "card",
        nodes: {
          card: { id: "card", type: "Card", props: {}, children: ["quarter", "total", "regions"] },
          quarter: { id: "quarter", type: "Segmented", props: { label: "Quarter", stateKey: "quarter", options: ["Q1", "Q2"], defaultValue: "Q2" } },
          total: { id: "total", type: "Kpi", props: { label: "Revenue", unit: "USD", value: { path: "/sales", pipe: [inQuarter, { sum: "revenue" }] } } },
          regions: { id: "regions", type: "Ranking", props: { title: "By region", label: "region", value: "revenue", unit: "USD", data: { path: "/sales", pipe: [inQuarter] } } },
        },
      },
    },
  ],
};

export default function Planned() {
  return (
    <ParergonProvider>
      <ParergonMessage message={message} data={{ sales }} />
    </ParergonProvider>
  );
}
