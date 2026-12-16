/** Names what an answer is made of, for its wall label: "3 KPIs, a line chart and a table, with text". */
import type { Message } from "@parergon/core";
import type { Answer } from "./conversations";

const NAMES: Record<string, string> = {
  Total: "total to take apart",
  Kpi: "KPI",
  LineChart: "line chart",
  BarChart: "bar chart",
  DonutChart: "donut chart",
  Table: "table",
  KeyValue: "record",
  Checklist: "checklist",
  Form: "form",
  Slider: "slider",
  Select: "select",
  Segmented: "switcher",
  Choices: "set of choices",
  Ranking: "ranking",
  Quiz: "quiz",
  Flight: "boarding pass",
  Stay: "booking",
  Forecast: "forecast",
  Design: "card of its own design",
  CodeBlock: "code block",
  Callout: "note",
  Citation: "citation",
};

export function materials(message: Message, answer: Answer): string {
  const counts = new Map<string, number>();
  for (const part of message.parts)
    if (part.type === "surface")
      for (const node of Object.values(part.surface.nodes)) {
        const name = NAMES[node.type];
        if (name) counts.set(name, (counts.get(name) ?? 0) + 1);
      }
  if (counts.size) {
    const list = new Intl.ListFormat("en").format([...counts].map(([name, n]) => (n === 1 ? `a ${name}` : `${n} ${name}s`)));
    return `Text with ${list}`;
  }
  // Tool output carries no interface: the engine composes it from what the host described.
  return answer.descriptors?.length && message.status !== "streaming" ? `Text, with interface composed from ${answer.descriptors.length} described values` : "Text";
}
