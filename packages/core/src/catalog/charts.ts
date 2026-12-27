/**
 * The catalog's charts as geometry: ticks, paths, bars, slices, labels and the words that stand for
 * them, with no framework in it. A renderer draws what this returns. The numbers match the React
 * renderer's charts, and a test there holds them equal, so a chart reads the same in every renderer.
 */
import { evenly, farthest, formatCell, formatDate, formatLabel, formatNumber, formatPoint, rowsOf } from "./format.js";

export const MAX_CHART_POINTS = 500;
export const CHART_WIDTH = 640;
const SERIES = 6;
const TICKS = 3;
const MAX_LABELLED = 8;
const CHAR = 6.6;
/** A label's width, by its letters' shapes: "Enterprise" is narrower than "MMMMMMMMMM". */
const wide = (t: string) => [...t].reduce((w, c) => w + (/[ijlfrt.,'| ]/.test(c) ? 4 : /[A-Zmw]/.test(c) ? 8 : /[\u1100-\u11ff\u2e80-\uffef\u{1f000}-\u{3ffff}]/u.test(c) ? 12 : 6), 0);
/** A name shortened to the room it has, ending in "…", which takes a letter's room. One pass, however long the name is. */
const fit = (t: string, room: number): string => {
  let w = 0;
  const kept = [...t].filter((c) => (w += wide(c)) + 6 <= room);
  return w > room ? `${kept.join("")}…` : t;
};
const MAX_COUNTED = 7;
const POINTS = 64;

type Row = Record<string, unknown>;

/** Round tick values whose range always contains min and max. */
export function niceTicks(min: number, max: number, count = 5): number[] {
  if (min === max) {
    const d = min === 0 ? 1 : Math.abs(min) * 0.1;
    min -= d;
    max += d;
  }
  const step0 = (max - min) / Math.max(1, count);
  const mag = 10 ** Math.floor(Math.log10(step0));
  const err = step0 / mag;
  const step = (err >= 7.5 ? 10 : err >= 3.5 ? 5 : err >= 1.5 ? 2 : 1) * mag;
  const first = Math.floor(min / step + 1e-9);
  const last = Math.ceil(max / step - 1e-9);
  return Array.from({ length: last - first + 1 }, (_, i) => Number(((first + i) * step).toPrecision(12)));
}

const isValue = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const numbers = (rows: Row[], keys: readonly string[]): number[] => rows.flatMap((r) => keys.map((k) => r[k]).filter(isValue));

/** The height a chart is drawn at for a width: square with its parts beside it, else short on a phone. */
export const chartHeight = (width: number, square = false): number => (square ? width : width < 480 ? 200 : 260);

export interface XYProps {
  readonly title: string;
  readonly data: unknown;
  readonly x: string;
  readonly y: readonly string[];
  readonly unit?: string | undefined;
  readonly labels?: readonly string[] | undefined;
  readonly xLabel?: string | undefined;
}

/** A table that stands for the chart, and why, when a chart would mislead. */
export interface ChartTable {
  readonly caption: string;
  readonly head: readonly { readonly key: string; readonly text: string; readonly end: boolean }[];
  readonly rows: readonly (readonly string[])[];
  readonly numeric: readonly (readonly boolean[])[];
  readonly why?: string | undefined;
}

export interface Reading {
  readonly series: number;
  readonly name: string;
  readonly text: string;
  readonly y?: number;
}

export interface Readout {
  readonly xs: readonly number[];
  readonly at: readonly string[];
  readonly items: readonly (readonly Reading[])[];
  readonly bottom: number;
  readonly labelled: boolean;
  /** The value the latest one leaves out, for one line. */
  readonly far?: string | undefined;
}

export interface Axis {
  readonly ticks: readonly { readonly y: number; readonly text?: string | undefined; readonly base: boolean }[];
  readonly left: number;
  readonly right: number;
  readonly labels: readonly { readonly x: number; readonly text: string; readonly anchor: "start" | "middle" | "end"; readonly key: string }[];
  readonly labelY: number;
}

export type ChartShape =
  | { readonly kind: "table"; readonly table: ChartTable }
  | {
      readonly kind: "line" | "bar" | "donut";
      readonly title: string;
      readonly summary: string;
      readonly table: ChartTable;
      readonly height: number;
      readonly axis?: Axis;
      readonly lines?: readonly { readonly series: number; readonly d: string; readonly dots: readonly { readonly key: string; readonly x: number; readonly y: number }[] }[];
      readonly bars?: readonly { readonly key: string; readonly series: number; readonly index: number; readonly x: number; readonly y: number; readonly width: number; readonly height: number; readonly negative: boolean; readonly at: number }[];
      readonly barLabels?: readonly { readonly x: number; readonly y: number; readonly text: string; readonly none: boolean }[];
      readonly slices?: readonly { readonly series: number; readonly d: string }[];
      readonly total?: { readonly x: number; readonly y: number; readonly text: string; readonly size: number };
      readonly parts?: readonly { readonly name: string; readonly value: string; readonly share: string }[];
      readonly readout?: Readout;
      /** "latest" shows the last reading at rest; "hover" only under the pointer. */
      readonly rest: "latest" | "hover";
    };

/** `unit` is one for every figure, or one for each column. */
export function chartTable(rows: Row[], columns: readonly string[], caption: string, unit?: string | { readonly [column: string]: string | undefined }, headers?: readonly string[], why?: string): ChartTable {
  const unitOf = (c: string) => (typeof unit === "object" ? unit[c] : unit);
  const ends = columns.map((c) => evenly(rows.map((r) => r[c]), unitOf(c)));
  return {
    caption,
    why,
    head: columns.map((c, i) => ({ key: c, text: headers?.[i] ?? c, end: i > 0 && rows.some((r) => typeof r[c] === "number") })),
    rows: rows.map((r) => columns.map((c, j) => (j === 0 ? formatPoint(r[c]) : formatCell(r[c], unitOf(c)) + ends[j]!(r[c])))),
    numeric: rows.map((r) => columns.map((c) => typeof r[c] === "number")),
  };
}

function scales(width: number, height: number, ticks: readonly number[], unit: string | undefined, bare = false) {
  let text = ticks.map((t) => formatNumber(t, unit, true));
  if (new Set(text).size < text.length) text = ticks.map((t) => formatNumber(t, unit));
  const left = bare ? 0 : Math.ceil(Math.max(...text.map(wide))) + 8;
  const right = width - (bare ? 0 : 4);
  const top = bare ? 24 : 8;
  const bottom = height - 26;
  // The value of a bar that goes down stands under it, over the names.
  const floor = bottom - (bare && ticks[0]! < 0 ? 20 : 0);
  const lo = ticks[0]!;
  const hi = ticks[ticks.length - 1]!;
  return { text, left, right, top, bottom, bare, y: (v: number) => floor - ((v - lo) / (hi - lo || 1)) * (floor - top) };
}
type Scales = ReturnType<typeof scales>;

function axis(ticks: readonly number[], s: Scales, labels: readonly { readonly x: number; readonly text: string; readonly count?: number | undefined }[], all = false): Axis {
  labels = labels.map((l) => ({ ...l, text: fit(l.text, s.right - s.left) }));
  const widest = Math.max(1, ...labels.map((l) => wide(l.text))) + 14;
  const room = Math.max(1, Math.floor((s.right - s.left) / widest));
  const step = all ? 1 : Math.ceil(labels.length / room);
  const counts = new Set(labels.map((l) => l.count));
  const every =
    labels.length > MAX_COUNTED && counts.size === labels.length && [...counts].every(Number.isInteger)
      ? [1, 2, 5, 10, 20, 25, 50, 100, 200, 500].find((n) => {
          const hits = [...counts].filter((c) => c! % n === 0).length;
          return hits > 2 && hits <= Math.min(room, MAX_COUNTED);
        })
      : undefined;
  const shown = every ? labels.filter((l) => l.count! % every === 0) : labels.filter((_, i) => (labels.length - 1 - i) % step === 0);
  return {
    left: s.left,
    right: s.right,
    labelY: s.bottom + 19,
    ticks: ticks.flatMap((t, i) => (s.bare && t !== 0 ? [] : [{ y: s.y(t), text: s.bare ? undefined : s.text[i], base: t === 0 }])),
    labels: shown.map((l) => {
      const half = wide(l.text) / 2;
      const anchor = l.x - half < 0 ? "start" : l.x + half > s.right + 4 ? "end" : "middle";
      return { x: anchor === "end" ? s.right + 4 : l.x, text: l.text, anchor, key: every ? l.text : String(l.x) };
    }),
  };
}

const seriesNames = (p: XYProps) => p.y.map((k, i) => p.labels?.[i] ?? k);
const xyTable = (p: XYProps, rows: Row[], why?: string) => chartTable(rows, [p.x, ...p.y], p.title, p.unit, [p.xLabel ?? p.x, ...seriesNames(p)], why);

function summarize(kind: string, rows: Row[], x: string, y: readonly string[], unit: string | undefined, names: readonly string[] = y): string {
  if (rows.length === 0) return `${kind} with no data`;
  const parts = y.map((k, i) => {
    const vals = numbers(rows, [k]);
    const name = names[i] ?? k;
    if (vals.length === 0) return `${name}: no values`;
    const gaps = rows.length - vals.length;
    return `${name} from ${formatNumber(vals[0]!, unit)} to ${formatNumber(vals[vals.length - 1]!, unit)}, min ${formatNumber(Math.min(...vals), unit)}, max ${formatNumber(Math.max(...vals), unit)}${gaps > 0 ? `, ${gaps} missing` : ""}`;
  });
  return `${kind}, ${rows.length} points from ${formatPoint(rows[0]![x])} to ${formatPoint(rows[rows.length - 1]![x])}. ${parts.join("; ")}.`;
}

function shortDates(values: readonly unknown[]): (value: unknown) => string {
  const years = new Set(values.map((v) => String(v).slice(0, 4)));
  return (value) => formatDate(value, years.size > 1) ?? formatPoint(value);
}

const readAt = (p: XYProps, row: Row) => `${typeof row[p.x] === "number" && p.xLabel ? `${p.xLabel} ` : ""}${formatPoint(row[p.x])}`;
const readItems = (p: XYProps, row: Row, y?: (v: number) => number): Reading[] =>
  p.y.map((key, series) => {
    const v = row[key];
    return { series, name: seriesNames(p)[series]!, text: isValue(v) ? formatNumber(v, p.unit) : "No value", ...(y && isValue(v) ? { y: y(v) } : {}) };
  });

const tooMuch = (p: XYProps, rows: readonly unknown[]): string | undefined => (p.y.length > SERIES ? `${p.y.length} lines would be too many to tell apart` : rows.length * p.y.length > MAX_CHART_POINTS ? "there are too many points to draw" : undefined);

/** The least and most a scale must hold. A line need not start at zero; bars always do. */
export function lineRange(p: XYProps): readonly [low: number, high: number] {
  const vals = numbers(rowsOf(p.data), p.y);
  if (vals.length === 0) return [0, 1];
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  return [min > max / 2 && min < max ? Math.max(0, min - (max - min) * 0.2) : Math.min(0, min), max];
}
export function barRange(p: XYProps): readonly [low: number, high: number] {
  const vals = numbers(rowsOf(p.data), p.y);
  return [Math.min(0, ...vals), Math.max(0, ...vals)];
}

/**
 * The scale's steps. While a slider is held, give the steps already on show as `held`: they stay as they are,
 * unless values leave them or shrink to less than half. A scale that kept changing would send a falling line upwards.
 */
export function scaleTicks([low, high]: readonly [number, number], held?: readonly number[]): readonly number[] {
  const top = held?.[held.length - 1] ?? 0;
  return held && low >= held[0]! && high <= top && high > top / 2 ? held : niceTicks(low, high, TICKS);
}
/** The scale a line chart reads against: it need not start at zero, a bar chart's always does. */
export const lineTicks = (p: XYProps): readonly number[] => scaleTicks(lineRange(p));
export const barTicks = (p: XYProps): readonly number[] => scaleTicks(barRange(p));

export function lineChart(p: XYProps, width = CHART_WIDTH, ticks = lineTicks(p)): ChartShape {
  const rows = rowsOf(p.data);
  const vals = numbers(rows, p.y);
  const why = tooMuch(p, rows) ?? (rows.length < 2 ? "a line needs two points" : vals.length === 0 ? "there are no values to draw" : undefined);
  const table = xyTable(p, rows, why);
  if (why) return { kind: "table", table };
  const height = chartHeight(width);
  const short = shortDates(rows.map((r) => r[p.x]));
  const s = scales(width, height, ticks, p.unit);
  const inset = 6;
  const xs = rows.map((_, i) => s.left + inset + (i / (rows.length - 1)) * (s.right - s.left - inset * 2));
  const lines = p.y.map((key, si) => {
    let d = "";
    let pen = false;
    let drawn = 0;
    const end = rows.reduce((last, r, i) => (isValue(r[key]) ? i : last), -1);
    const dots: { key: string; x: number; y: number }[] = [];
    rows.forEach((r, i) => {
      const v = r[key];
      if (!isValue(v)) {
        pen = false; // A missing value is a gap, never a line across it.
        return;
      }
      const alone = !pen && !isValue(rows[i + 1]?.[key]);
      d += `${pen ? "L" : "M"}${xs[i]!.toFixed(1)},${s.y(v).toFixed(1)}`;
      pen = true;
      drawn++;
      if (alone || i === end) dots.push({ key: i === end ? "end" : String(i), x: xs[i]!, y: s.y(v) });
    });
    const tail = d.slice(Math.max(d.lastIndexOf("L"), d.lastIndexOf("M")) + 1);
    if (tail) d += `L${tail}`.repeat(POINTS - (drawn % POINTS));
    return { series: si, d, dots };
  });
  return {
    kind: "line",
    title: p.title,
    summary: summarize("Line chart", rows, p.x, p.y, p.unit, seriesNames(p)),
    table,
    height,
    rest: "latest",
    axis: axis(ticks, s, rows.map((r, i) => ({ x: xs[i]!, text: short(r[p.x]), count: isValue(r[p.x]) ? (r[p.x] as number) : undefined }))),
    lines,
    readout: { xs, at: rows.map((r) => readAt(p, r)), items: rows.map((r) => readItems(p, r, s.y)), bottom: s.bottom, labelled: false, far: p.y.length === 1 ? farthest(rows, p.x, p.y[0]!, p.unit) : undefined },
  };
}

export function barChart(p: XYProps, width = CHART_WIDTH, ticks = barTicks(p)): ChartShape {
  const rows = rowsOf(p.data);
  const why = tooMuch(p, rows) ?? (rows.length === 0 ? "there is nothing to draw" : undefined);
  const table = xyTable(p, rows, why);
  if (why) return { kind: "table", table };
  const height = chartHeight(width);
  const short = shortDates(rows.map((r) => r[p.x]));
  const only = p.y.length === 1 && rows.length <= MAX_LABELLED ? rows.map((r) => r[p.y[0]!]) : [];
  const end = evenly(only, p.unit);
  const label = [false, true].map((cut) => only.map((v) => (isValue(v) ? formatNumber(v, p.unit, cut) + (cut ? "" : end(v)) : "No value")));
  const texts = label.find((l) => l.length > 0 && Math.max(...l.map((t) => t.length)) * (CHAR + 1) < width / rows.length) ?? [];
  const labelled = texts.length > 0;
  const s = scales(width, height, ticks, p.unit, labelled);
  const band = (s.right - s.left) / rows.length;
  const gap = 2;
  const bar = Math.max(1, Math.min(48, (band * 0.64) / p.y.length - gap));
  const group = (bar + gap) * p.y.length - gap;
  const xs = rows.map((_, i) => s.left + band * (i + 0.5));
  const room = band - 14;
  const full = rows.map((r) => short(r[p.x]));
  const dated = rows.every((r) => formatDate(r[p.x]) !== undefined || typeof r[p.x] === "number");
  // Names that only just fit stand closer together, rather than lose their ends.
  const close = !dated && full.every((t) => wide(t) <= band - 4);
  const names = close || dated || room < 26 ? full : full.map((t) => fit(t, room));
  const cut = names.some((n, i) => n !== full[i]);
  const bars = rows.flatMap((r, i) =>
    p.y.flatMap((key, si) => {
      const v = r[key];
      if (!isValue(v)) return [];
      return [{ key: `${i}-${key}`, series: si, index: i, x: xs[i]! - group / 2 + (bar + gap) * si, y: s.y(Math.max(0, v)), width: bar, height: Math.max(Math.abs(s.y(v) - s.y(0)), 0.5), negative: v < 0, at: rows.length > 1 ? i / (rows.length - 1) : 0 }];
    }),
  );
  return {
    kind: "bar",
    title: p.title,
    summary: summarize("Bar chart", rows, p.x, p.y, p.unit, seriesNames(p)),
    table,
    height,
    rest: "hover",
    axis: axis(ticks, s, names.map((text, i) => ({ x: xs[i]!, text })), close),
    bars,
    barLabels: labelled
      ? texts.map((t, i) => {
          const v = only[i];
          return { x: xs[i]!, y: isValue(v) && v < 0 ? s.y(v) + 16 : s.y(isValue(v) ? v : 0) - 7, text: t, none: !isValue(v) };
        })
      : [],
    readout: { xs, at: rows.map((r) => readAt(p, r)), items: rows.map((r) => readItems(p, r)), bottom: s.bottom, labelled: labelled && !cut },
  };
}

export interface DonutProps {
  readonly title: string;
  readonly data: unknown;
  readonly label: string;
  readonly value: string;
  readonly unit?: string | undefined;
}

export function donutChart(p: DonutProps, width = CHART_WIDTH): ChartShape {
  const rows = rowsOf(p.data);
  const vals = rows.map((r) => r[p.value]);
  const valid = vals.every((v) => isValue(v) && v >= 0) && rows.length > 0 && rows.length <= SERIES;
  const total = valid ? (vals as number[]).reduce((a, b) => a + b, 0) : 0;
  const why = valid && total > 0 ? undefined : rows.length > SERIES ? "there are too many parts to tell apart" : "these are not parts of a whole";
  const table = chartTable(rows, [p.label, p.value], p.title, p.unit, undefined, why);
  // Never force a pie when parts don't form a whole.
  if (why) return { kind: "table", table };
  const n = vals as number[];
  const names = rows.map((r) => formatLabel(r[p.label]));
  const tenths = n.map((v) => ((100 * v) / total).toFixed(1));
  const shares = tenths.map((v) => `${tenths.every((t) => t.endsWith(".0")) ? v.slice(0, -2) : v}%`);
  const height = chartHeight(width, true);
  const cx = width / 2;
  const cy = height / 2;
  const r = height / 2 - 1;
  const inner = r * 0.78;
  const air = n.filter((v) => v > 0).length > 1 ? 1.5 / (2 * Math.PI * r) : 0;
  const pt = (turn: number, rr: number) => `${(cx + rr * Math.sin(turn * 2 * Math.PI)).toFixed(2)},${(cy - rr * Math.cos(turn * 2 * Math.PI)).toFixed(2)}`;
  const arc = (from: number, to: number, rr: number, sweep: 0 | 1) => `A${rr},${rr} 0 0 ${sweep} ${pt((from + to) / 2, rr)}A${rr},${rr} 0 0 ${sweep} ${pt(to, rr)}`;
  let turn = 0;
  const slices = n.flatMap((v, i) => {
    const start = turn;
    const end = (turn += v / total);
    if (v === 0) return [];
    const trim = Math.min(air, (end - start) / 4);
    const from = start + trim;
    const to = end - trim;
    return [{ series: i, d: `M${pt(from, r)}${arc(from, to, r, 1)}L${pt(to, inner)}${arc(to, from, inner, 0)}Z` }];
  });
  return {
    kind: "donut",
    title: p.title,
    summary: `Donut chart, total ${formatNumber(total, p.unit)}: ${names.map((name, i) => `${name} ${shares[i]}`).join(", ")}.`,
    table,
    height,
    rest: "hover",
    slices,
    total: { x: cx, y: cy, text: formatNumber(total, p.unit, true), size: Math.round(width * 0.15) },
    parts: names.map((name, i) => ({ name, value: formatNumber(n[i]!, p.unit, true), share: shares[i]! })),
  };
}

export interface SparklineShape {
  readonly label: string;
  /** Under two values there is no line: the words stand alone. */
  readonly text?: string;
  readonly d?: string;
  readonly end?: number;
  readonly said?: string;
  readonly value?: string;
}

export function sparkline(p: { readonly label: string; readonly data: unknown; readonly y: string; readonly unit?: string | undefined }): SparklineShape {
  const vals = numbers(rowsOf(p.data), [p.y]);
  if (vals.length < 2) return { label: p.label, text: `${p.label}: ${vals.length === 1 ? formatNumber(vals[0]!, p.unit) : "—"}` };
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const yOf = (v: number) => 22 - ((v - lo) / (hi - lo || 1)) * 20;
  return {
    label: p.label,
    d: vals.map((v, i) => `${i === 0 ? "M" : "L"}${((i / (vals.length - 1)) * 100).toFixed(1)},${yOf(v).toFixed(1)}`).join(""),
    end: Number(yOf(vals[vals.length - 1]!).toFixed(1)),
    said: `${p.label}: ${formatNumber(vals[0]!, p.unit)} to ${formatNumber(vals[vals.length - 1]!, p.unit)}`,
    value: formatNumber(vals[vals.length - 1]!, p.unit),
  };
}
