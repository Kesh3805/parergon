import { ParergonExperience } from "@parergon/react/experience";
import { ParergonChart, type ChartSpec } from "@parergon/react/viz";
import { useMemo, useState } from "react";

// Each row names its observation (datum), so a bar can become the point it stands for.
const rows = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"].map((month, i) => ({
  id: month.toLowerCase(),
  month,
  orders: [1180, 1340, 1295, 1520, 1610, 1745][i],
}));

export default function Morph() {
  const [mark, setMark] = useState<"bar" | "line">("bar");
  const spec = useMemo<ChartSpec>(
    () => ({
      id: "orders",
      title: "Orders by month",
      mark,
      x: { key: "month", label: "Month", semantic: "category" },
      series: [{ id: "orders", key: "orders", label: "Orders", semantic: "count" }],
      datum: { key: "id" },
    }),
    [mark],
  );
  return (
    <ParergonExperience profile="balanced">
      <div className="choose" role="group" aria-label="Show as">
        {(["bar", "line"] as const).map((m) => (
          <button key={m} type="button" aria-pressed={m === mark} onClick={() => setMark(m)}>
            {m === "bar" ? "Bars" : "Line"}
          </button>
        ))}
      </div>
      <ParergonChart spec={spec} data={rows} />
    </ParergonExperience>
  );
}
