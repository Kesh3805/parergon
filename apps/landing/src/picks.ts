/** Six results an app might have, and why each is drawn as it is. The choice and the facts behind it are the engine's. */
import { compose, MAX_BREAKDOWN_CATEGORIES, type ManifestEntry } from "@parergon/core";
import type { DataDescriptor, JsonValue } from "@parergon/react";

const months = [412000, 398000, 455000, 471000, 489000, 522000].map((revenue, i) => ({ month: `2026-0${i + 1}`, revenue }));
const series = (path: string): DataDescriptor => ({ path, kind: "series", label: "Revenue", unit: "USD", time: { field: "month", grain: "month" }, measures: ["revenue"] });

export const RESULTS = {
  one: { label: "One figure", data: { total: 2747000 }, says: { path: "/total", kind: "metric", label: "Revenue", unit: "USD" } },
  months: { label: "Six months", data: { months }, says: series("/months") },
  mixed: { label: "Months out of order", data: { months: [3, 0, 5, 1, 4, 2].map((i) => months[i]!) }, says: series("/months") },
  regions: { label: "Three regions", data: { regions: [{ region: "West", revenue: 1061000 }, { region: "North", revenue: 955000 }, { region: "South", revenue: 731000 }] }, says: { path: "/regions", kind: "table", label: "Revenue by region", unit: "USD" } },
  stores: { label: "Eight stores", data: { stores: Object.entries({ Leeds: 184, York: 121, Bath: 97, Derby: 88, Truro: 74, Exeter: 69, Lincoln: 52, Ely: 31 }).map(([store, n]) => ({ store, revenue: n * 1000 })) }, says: { path: "/stores", kind: "table", label: "Revenue by store", unit: "USD" } },
  tasks: { label: "A to-do list", data: { tasks: [{ task: "Count the stock", done: true }, { task: "Close the books", done: true }, { task: "Send the report", done: false }] }, says: { path: "/tasks", kind: "list", label: "Month end" } },
} satisfies Record<string, { label: string; data: JsonValue; says: DataDescriptor }>;
export type Result = keyof typeof RESULTS;

const NAMES: Record<string, string> = { Kpi: "a figure", LineChart: "a line chart", BarChart: "bars", DonutChart: "a donut", Table: "a table", Checklist: "a checklist" };

/** What the engine saw, in words. Each line is a fact from its own reading of the data. */
function seen(e: ManifestEntry): string {
  const rows = `${e.rowCount} rows`;
  if (e.kind === "metric") return "One number with a unit.";
  if (e.time) return e.time.ordered ? `${rows}, dates in order, one unit. That is a trend.` : `${rows} with dates out of order. A line would mislead.`;
  if (e.kind === "list") return "Each item is done or not done.";
  return e.rowCount! <= MAX_BREAKDOWN_CATEGORIES ? `${rows}, one figure each. Few enough to be parts of a whole.` : `${rows}, one figure each. Too many for slices.`;
}

export function choiceFor(result: Result) {
  const { data, says } = RESULTS[result];
  const { surface, manifest } = compose({ messageId: result, data, descriptors: [says] });
  const drawn = Object.values(surface!.nodes).flatMap((n) => NAMES[n.type] ?? []);
  return { drawn: drawn.join(" and "), why: seen(manifest.entries[0]!) };
}
