/**
 * What the templates show, worked out in plain functions: number words, row cells, value states.
 * Each matches what the React renderer shows for the same node, so an answer reads the same in both.
 */
import { ChangeDetectionStrategy, Component, computed, input } from "@angular/core";
import { cellsOf, factOf, formatNumber, headOf, isLong, isTotal, maxOf, rowsOf, STATE_LABEL, markOf, stackable, stateOf, titleOf } from "@parergon/core/catalog";
import type { FrameNode } from "@parergon/core";

export const ICONS = {
  up: "M4.5 11.5l7-7M5.5 4.5h6v6",
  down: "M4.5 4.5l7 7M11.5 5.5v6h-6",
  flat: "M3.5 8h9",
  plus: "M3.5 8h9M8 3.5v9",
  check: "M4 8.4l2.7 2.7L12 5.4",
  cross: "M5 5l6 6M11 5l-6 6",
  info: "M8 14A6 6 0 108 2a6 6 0 000 12zM8 7.5v3.5M8 5v.01",
  success: "M8 14A6 6 0 108 2a6 6 0 000 12zM5.5 8.2l1.8 1.8 3.2-3.8",
  warning: "M8 2.5l6 11H2zM8 6.5v3.2M8 11.6v.01",
  danger: "M8 14A6 6 0 108 2a6 6 0 000 12zM8 4.8v3.8M8 11v.01",
  table: "M2.5 3.5h11v9h-11zM2.5 6.5h11M6.5 6.5v6",
  todo: "M8 14A6 6 0 108 2a6 6 0 000 12z",
} as const;

/** One of the marks above, on the svg element itself. Always beside words, never instead of them. */
@Component({
  selector: "svg[prgIcon]",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "prg-icon", "[attr.data-icon]": "name()", viewBox: "0 0 16 16", width: "16", height: "16", fill: "none", stroke: "currentColor", "stroke-width": "1.5", "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true" },
  template: `<svg:path [attr.d]="d()" />`,
})
export class PrgIcon {
  readonly name = input.required<keyof typeof ICONS>({ alias: "prgIcon" });
  protected readonly d = computed(() => ICONS[this.name()]);
}

/** A figure as it is set: the number, and a unit written after it, which is set smaller. */
export function figure(value: number, unit: string | undefined): { readonly value: number; readonly number: string; readonly unit?: string } {
  const [number = "", ...rest] = formatNumber(value, unit).split(" ");
  return rest.length ? { value, number, unit: rest.join(" ") } : { value, number };
}

/** A figure, or the words for why there is none: "No value" is not "Not available". */
export interface Shown {
  readonly state: string;
  readonly value?: number;
  readonly number?: string;
  readonly unit?: string;
  readonly label?: string;
}

export function shown(value: unknown, node: FrameNode, pointer: string, unit: string | undefined, streaming: boolean): Shown {
  const state = stateOf(node, pointer);
  if (state !== "present" || typeof value !== "number") {
    const label = state === "present" ? STATE_LABEL.null : STATE_LABEL[state === "missing" && streaming ? "loading" : state];
    return { state, label };
  }
  return { state, ...figure(value, unit) };
}

export function kpi(node: FrameNode, streaming: boolean) {
  const p = node.props as { label: string; value?: number | null; unit?: string; delta?: number | null; deltaLabel?: string; goodWhen?: "up" | "down" };
  const delta = typeof p.delta === "number" && stateOf(node, "/delta") === "present" ? p.delta : undefined;
  const direction = delta === undefined || delta === 0 ? "flat" : delta > 0 ? "up" : "down";
  // Up is not always good: without goodWhen the change is shown, and not judged.
  const tone = direction === "flat" || !p.goodWhen ? undefined : direction === p.goodWhen ? "good" : "bad";
  return {
    label: p.label,
    value: shown(p.value, node, "/value", p.unit, streaming),
    delta: delta === undefined ? undefined : { direction, tone, text: formatNumber(Math.abs(delta), p.unit), said: direction === "up" ? " increase" : direction === "down" ? " decrease" : " no change", context: p.deltaLabel },
  };
}

interface Column {
  readonly key: string;
  readonly label: string;
  readonly unit?: string;
  readonly align?: "start" | "end";
  /** Said once, over each group. */
  readonly group?: boolean;
}

export function table(node: FrameNode) {
  const p = node.props as { caption: string; rows?: unknown; columns: Column[]; rowKey?: string; groupBy?: string };
  const rows = rowsOf(p.rows);
  const state = stateOf(node, "/rows");
  const by = p.columns.length > 1 ? p.columns.find((c) => c.key === p.groupBy) : undefined;
  const own = (c: Column) => c !== by && !(by && c.group);
  const columns = p.columns.filter(own);
  const said = p.columns.filter((c) => c !== by && !own(c));
  const cell = cellsOf(rows, p.columns, p.rowKey);
  const title = titleOf(columns);
  const cells = rows.map((r) => columns.map((c, j) => {
    const text = cell(c, r);
    return { key: c.key, name: j === title ? null : c.label, title: j === title, align: c.align ?? (typeof r[c.key] === "number" ? "end" : "start"), text, long: isLong(text), mark: markOf(c.key, r[c.key]) };
  }));
  return {
    how: stackable(cells),
    caption: p.caption,
    head: columns.map((c) => ({ key: c.key, label: c.label, align: c.align ?? (rows.some((r) => typeof r[c.key] === "number") ? "end" : "start") })),
    rows: rows.map((r, i) => ({
      key: p.rowKey && (typeof r[p.rowKey] === "string" || typeof r[p.rowKey] === "number") ? String(r[p.rowKey]) : String(i),
      // What picking this row puts in shared state: its key, when it has one.
      pick: p.rowKey && (typeof r[p.rowKey] === "string" || typeof r[p.rowKey] === "number") ? String(r[p.rowKey]) : undefined,
      head: headOf(rows, i, by, said),
      total: columns[0] !== undefined && isTotal(cell(columns[0], r), i === rows.length - 1),
      cells: cells[i]!,
    })),
    empty: state === "present" ? "No rows" : STATE_LABEL[state],
  };
}

export function keyValue(node: FrameNode) {
  const p = node.props as { title?: string; data: unknown; fields?: Column[] };
  const record = p.data && typeof p.data === "object" && !Array.isArray(p.data) ? (p.data as Record<string, unknown>) : {};
  const fields = p.fields ?? Object.keys(record).map((key) => ({ key, label: key }) as Column);
  return { title: p.title, rows: fields.map((f) => ({ key: f.key, label: f.label, ...factOf(f.key, record[f.key], f.unit) })) };
}

export function progress(node: FrameNode, streaming: boolean) {
  const p = node.props as { label: string; value?: number | null; max?: number; unit?: string };
  const max = maxOf(p.max, node);
  const value = max && typeof p.value === "number" ? Math.min(Math.max(p.value, 0), max) : undefined;
  const of = p.max && value !== undefined;
  return { label: p.label, max, value, shown: shown(p.value, node, "/value", of ? undefined : p.unit, streaming), of: of ? ` of ${formatNumber(p.max!, p.unit)}` : "" };
}

export const columns = (node: FrameNode): number => Math.min(Math.max(Math.round((node.props["columns"] as number | undefined) ?? 0), 0), 6);
