import { ParergonChart, VizGroup, useVizHighlight, type ChartSpec } from "@parergon/react/viz";

// Each field says what it is. Nothing is guessed from how a number looks.
const spec: ChartSpec = {
  id: "revenue",
  title: "Revenue against plan",
  mark: "line",
  x: { key: "month", label: "Month", semantic: "time" },
  series: [
    { id: "actual", key: "revenue", label: "Revenue", semantic: "money", unit: "USD" },
    { id: "plan", key: "plan", label: "Plan", semantic: "money", unit: "USD" },
  ],
};
const rows = ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06"].map((month, i) => ({
  month,
  revenue: [398000, 421000, 446000, 471000, 489000, 522000][i],
  plan: [400000, 415000, 430000, 445000, 460000, 475000][i],
}));

function Phrase({ id, children }: { id: string; children: string }) {
  return (
    <span className="prg-viz-phrase" tabIndex={0} {...useVizHighlight([id])}>
      {children}
    </span>
  );
}

export default function Charts() {
  return (
    <VizGroup>
      <p>
        <Phrase id="actual">Revenue</Phrase> passed <Phrase id="plan">the plan</Phrase> in February and stayed ahead.
      </p>
      <ParergonChart spec={spec} data={rows} />
    </VizGroup>
  );
}
