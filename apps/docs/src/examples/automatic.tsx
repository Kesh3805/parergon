import { ParergonMessage, ParergonProvider, type DataDescriptor } from "@parergon/react";

const result = {
  total: 1482000,
  months: [
    { month: "2026-01", revenue: 398000 },
    { month: "2026-02", revenue: 421000 },
    { month: "2026-03", revenue: 446000 },
    { month: "2026-04", revenue: 471000 },
    { month: "2026-05", revenue: 489000 },
    { month: "2026-06", revenue: 522000 },
  ],
};

const provenance = { source: "Finance export", asOf: "2026-06-30" };
const descriptors: DataDescriptor[] = [
  { path: "/total", kind: "metric", label: "Second-quarter revenue", unit: "USD", provenance },
  {
    path: "/months",
    kind: "series",
    label: "Revenue by month",
    unit: "USD",
    time: { field: "month", grain: "month" },
    measures: ["revenue"],
    provenance,
  },
];

export default function Automatic() {
  return (
    <ParergonProvider>
      <ParergonMessage message="Revenue has risen every month this year." data={result} descriptors={descriptors} />
    </ParergonProvider>
  );
}
