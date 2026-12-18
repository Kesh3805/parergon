import { ParergonChart, type ChartSpec } from "@parergon/react/viz";
import { ParergonGrid, type AskContext, type FieldSpec } from "@parergon/react/grid";
import { useState } from "react";

// Twenty thousand made-up stores. Only the rows in view are ever in the page.
const regions = ["North", "South", "East", "West", "Central"];
const stores = Array.from({ length: 20_000 }, (_, i) => ({
  store: `Store ${String(i + 1).padStart(5, "0")}`,
  region: regions[i % 5]!,
  revenue: 40_000 + ((i * 7919) % 160_000),
  margin: 8 + ((i * 31) % 220) / 10,
}));
const fields: FieldSpec[] = [
  { key: "store", label: "Store", semantic: "category" },
  { key: "region", label: "Region", semantic: "category" },
  { key: "revenue", label: "Revenue", semantic: "money", unit: "USD" },
  { key: "margin", label: "Margin", semantic: "percent" },
];

const spec: ChartSpec = {
  id: "weekly",
  title: "Orders by week",
  mark: "area",
  x: { key: "week", label: "Week", semantic: "time" },
  series: [{ id: "orders", key: "orders", label: "Orders", semantic: "count" }],
};
const weeks = Array.from({ length: 26 }, (_, i) => ({
  week: new Date(Date.UTC(2026, 0, 5 + i * 7)).toISOString().slice(0, 10),
  orders: Math.round(1200 + i * 18 + Math.sin(i / 2) * 140 + (i === 17 ? -420 : 0)),
}));

export default function Workspace() {
  // No model is called here: the question is shown so you can see what would be sent.
  const [ask, setAsk] = useState<AskContext | null>(null);
  return (
    <div className="stack">
      <ParergonChart spec={spec} data={weeks} onAsk={setAsk} />
      <ParergonGrid id="stores" title="Stores" fields={fields} data={stores} onAsk={setAsk} />
      {ask ? (
        <div className="asked" role="status">
          <p>
            <b>The question:</b> {ask.draft}
          </p>
          <pre>{ask.context}</pre>
        </div>
      ) : null}
    </div>
  );
}
