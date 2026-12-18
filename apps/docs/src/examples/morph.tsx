import { ParergonExperience } from "@parergon/react/experience";
import { ParergonChart, type ChartSpec } from "@parergon/react/viz";
import { useMemo, useState } from "react";

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"];
const years = {
  "This year": [1180, 1340, 1295, 1520, 1610, 1745],
  "Last year": [1020, 1105, 1240, 1190, 1330, 1415],
};
type Year = keyof typeof years;

export default function Morph() {
  const [mark, setMark] = useState<"bar" | "line">("bar");
  const [year, setYear] = useState<Year>("This year");
  const spec = useMemo<ChartSpec>(
    () => ({
      id: "orders",
      title: `Orders by month, ${year.toLowerCase()}`,
      mark,
      x: { key: "month", label: "Month", semantic: "category" },
      series: [{ id: "orders", key: "orders", label: "Orders", semantic: "count" }],
      // Each row names its observation, so a bar can become the point it stands for.
      datum: { key: "id" },
    }),
    [mark, year],
  );
  // The same months either year: new values for the same observations slide to their new places.
  const rows = useMemo(() => months.map((month, i) => ({ id: month.toLowerCase(), month, orders: years[year][i] })), [year]);
  return (
    <ParergonExperience profile="balanced">
      <div className="choose" role="group" aria-label="Show as">
        {(["bar", "line"] as const).map((m) => (
          <button key={m} type="button" aria-pressed={m === mark} onClick={() => setMark(m)}>
            {m === "bar" ? "Bars" : "Line"}
          </button>
        ))}
      </div>{" "}
      <div className="choose" role="group" aria-label="Year">
        {(Object.keys(years) as Year[]).map((y) => (
          <button key={y} type="button" aria-pressed={y === year} onClick={() => setYear(y)}>
            {y}
          </button>
        ))}
      </div>
      <ParergonChart spec={spec} data={rows} />
    </ParergonExperience>
  );
}
