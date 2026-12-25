/**
 * An answer for an app that brings its own components. Only a table has to be given: everything automatic
 * layout can choose, apart from a container, can be said as one, with the same figures.
 */
import { structuralEqual } from "../json/equal.js";
import type { Frame, FrameNode } from "../stream/frame.js";
import { formatField, humanize } from "./format.js";

/** What automatic layout may choose, so what must be drawable with a table alone. */
export const CONTAINERS = ["Stack", "Row", "Grid", "Card", "Section"] as const;
export const AS_TABLE = ["Kpi", "KeyValue", "LineChart", "BarChart", "DonutChart", "Checklist", "Timeline"] as const;

type Column = { readonly key: string; readonly label: string; readonly unit?: string | undefined; readonly align?: "end" };

/** The props of the types in `AS_TABLE`, which have passed their own checks by now. */
interface Said {
  readonly [name: string]: unknown;
  readonly unit?: string;
  readonly title?: string;
  readonly label: string;
  readonly value: string;
  readonly deltaLabel?: string;
  readonly fields?: readonly Column[];
  readonly labelKey: string;
  readonly doneKey?: string;
  readonly dateKey: string;
  readonly labels?: readonly string[];
  readonly x: string;
  readonly xLabel?: string;
  readonly y: readonly string[];
}

/** The same figures as a table's props. */
export function asTable({ type, props, bindings, ...rest }: FrameNode): FrameNode {
  const p = props as unknown as Said;
  const column = (key: string, label: string | undefined, more?: object): Column => ({ key, label: label ?? humanize(key), ...more });
  const figure = { unit: p.unit, align: "end" };
  let rows: unknown = p.data ?? p.items;
  let columns: Column[];
  if (type === "Kpi") {
    rows = [{ value: p.value ?? null, delta: p.delta ?? null }];
    columns = [column("value", "Value", figure), ...(p.delta === undefined ? [] : [column("delta", p.deltaLabel ?? "Change", { align: "end" })])];
  } else if (type === "KeyValue") {
    // Each fact has a unit of its own, and a table's column has one, so these are written out here.
    const record = rows as { readonly [key: string]: unknown } | undefined;
    const fields = p.fields ?? Object.keys(record ?? {}).map((key) => column(key, undefined));
    rows = record && fields.map((f) => ({ name: f.label, value: formatField(f.key, record[f.key], f.unit) }));
    columns = [column("name", "Name"), column("value", "Value")];
  } else if (type === "DonutChart") columns = [column(p.label, undefined), column(p.value, undefined, figure)];
  else if (type === "Checklist" || type === "Timeline") columns = [column(p.labelKey, undefined), column(p.doneKey ?? p.dateKey, undefined)];
  else columns = [column(p.x, p.xLabel), ...p.y.map((key, i) => column(key, p.labels?.[i], figure))];
  return {
    ...rest,
    type: "Table",
    props: { caption: p.title ?? p.label ?? "", rows, columns, ...(p.selectKey === undefined ? {} : { selectKey: p.selectKey, defaultSelected: p.defaultSelected }) },
    bindings: bindings.map((b) => ({ ...b, propPointer: b.propPointer.replace(/^\/(data|items|value)(?=\/|$)/, "/rows") })),
  } as FrameNode;
}

/**
 * Layout puts a chart over a table of the same rows. Where the chart would be a table too, the rows are said
 * once, under the chart's name, but only when that table has every row and field the chart would have shown.
 * Gives the table that stands for a chart, among its siblings.
 */
export function twinOf(frame: Frame, siblings: readonly string[], id: string, drawn: (type: string) => boolean): string | undefined {
  const chart = frame.nodes[id];
  if (!chart || chart.status !== "ok" || drawn(chart.type) || !/Chart$/.test(chart.type)) return undefined;
  const { rows, columns } = asTable(chart).props as { readonly rows: unknown; readonly columns: readonly Column[] };
  return siblings.find((other) => {
    const table = frame.nodes[other];
    if (table?.type !== "Table" || table.status !== "ok" || !structuralEqual(table.props["rows"], rows)) return false;
    const there = table.props["columns"] as readonly Column[];
    return columns.every((c) => there.some((t) => t.key === c.key && t.unit === c.unit));
  });
}
