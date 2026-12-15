/**
 * First-party SVG charts (ADR-013): small, deterministic, accessible. Every chart has a text
 * summary (role="img" label) and a data-table fallback (PRD §7). Over the point budget, the table
 * replaces the chart.
 */
import { useId, type ReactNode } from "react";
import { formatCell, formatNumber, rowsOf } from "../catalog/format.js";
import type { ComponentRenderProps } from "../types.js";

export const MAX_CHART_POINTS = 500;
const W = 640;
const H = 280;
const PAD = { top: 16, right: 16, bottom: 36, left: 56 };
const SERIES = 6;

export function niceTicks(min: number, max: number, count = 5): number[] {
  if (min === max) {
    const d = min === 0 ? 1 : Math.abs(min) * 0.1;
    min -= d;
    max += d;
  }
  const span = max - min;
  const step0 = span / Math.max(1, count);
  const mag = 10 ** Math.floor(Math.log10(step0));
  const err = step0 / mag;
  const step = (err >= 7.5 ? 10 : err >= 3.5 ? 5 : err >= 1.5 ? 2 : 1) * mag;
  const start = Math.floor(min / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= max + step * 0.5 && ticks.length < 20; v += step) ticks.push(Number(v.toFixed(10)));
  return ticks;
}

function numbers(rows: Record<string, unknown>[], keys: readonly string[]): number[] {
  const out: number[] = [];
  for (const r of rows) for (const k of keys) if (typeof r[k] === "number" && Number.isFinite(r[k])) out.push(r[k] as number);
  return out;
}

export function DataTable({ rows, columns, caption, unit, headers }: { readonly rows: Record<string, unknown>[]; readonly columns: readonly string[]; readonly caption: string; readonly unit?: string | undefined; readonly headers?: readonly string[] | undefined }) {
  return (
    <div className="prg-scroll" tabIndex={0} role="region" aria-label={caption}>
      <table className="prg-table">
        <caption>{caption}</caption>
        <thead>
          <tr>
            {columns.map((c, i) => (
              <th key={c} scope="col">
                {headers?.[i] ?? c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {columns.map((c, j) => (
                <td key={c} data-numeric={typeof r[c] === "number" || undefined}>
                  {formatCell(r[c], j === 0 ? undefined : unit)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Series identity is never color alone (PRD §14): a legend whenever there are two or more series. */
function Legend({ series }: { readonly series: readonly string[] }) {
  if (series.length < 2) return null;
  return (
    <ul className="prg-legend" aria-label="Legend">
      {series.map((name, i) => (
        <li key={name}>
          <span className="prg-swatch" data-series={i} aria-hidden="true" />
          {name}
        </li>
      ))}
    </ul>
  );
}

function ChartFrame({ title, summary, children, table, series = [] }: { readonly title: string; readonly summary: string; readonly children: ReactNode; readonly table: ReactNode; readonly series?: readonly string[] }) {
  const id = useId();
  return (
    <figure className="prg-chart" aria-labelledby={`${id}-t`}>
      <figcaption id={`${id}-t`} className="prg-chart-title">
        {title}
      </figcaption>
      <Legend series={series} />
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary} preserveAspectRatio="xMidYMid meet">
        {children}
      </svg>
      <details className="prg-chart-data">
        <summary>Show data table</summary>
        {table}
      </details>
    </figure>
  );
}

function Axes({ ticks, y, unit, labels }: { readonly ticks: number[]; readonly y: (v: number) => number; readonly unit: string | undefined; readonly labels: { x: number; text: string }[] }) {
  return (
    <g className="prg-axes" aria-hidden="true">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className="prg-gridline" />
          <text x={PAD.left - 8} y={y(t)} textAnchor="end" dominantBaseline="middle">
            {formatNumber(t, unit, true)}
          </text>
        </g>
      ))}
      {labels.map((l, i) => (
        // Edge labels anchor inward so they are never clipped by the plot bounds.
        <text key={i} x={l.x} y={H - PAD.bottom + 20} textAnchor={l.x <= PAD.left + 1 ? "start" : l.x >= W - PAD.right - 1 ? "end" : "middle"}>
          {l.text}
        </text>
      ))}
    </g>
  );
}

function sampleLabels<T>(items: T[], max = 8): Set<number> {
  const step = Math.max(1, Math.ceil(items.length / max));
  const set = new Set<number>();
  for (let i = 0; i < items.length; i += step) set.add(i);
  set.add(items.length - 1);
  return set;
}

interface XYProps {
  readonly title: string;
  readonly data: unknown;
  readonly x: string;
  readonly y: readonly string[];
  readonly unit?: string;
  /** Display names for the y series, in order (legend, summary, data table). Default: the field names. */
  readonly labels?: readonly string[];
  /** Display name for the x field in the data table. Default: the field name. */
  readonly xLabel?: string;
}

const seriesNames = (p: XYProps) => p.y.map((k, i) => p.labels?.[i] ?? k);
const xyTable = (p: XYProps, rows: Record<string, unknown>[]) => (
  <DataTable rows={rows} columns={[p.x, ...p.y]} headers={[p.xLabel ?? p.x, ...seriesNames(p)]} caption={p.title} unit={p.unit} />
);

function summarize(kind: string, rows: Record<string, unknown>[], x: string, y: readonly string[], unit: string | undefined, names: readonly string[] = y): string {
  if (rows.length === 0) return `${kind} with no data`;
  const parts = y.map((k, i) => {
    const vals = numbers(rows, [k]);
    const name = names[i] ?? k;
    if (vals.length === 0) return `${name}: no values`;
    return `${name} from ${formatNumber(vals[0]!, unit)} to ${formatNumber(vals[vals.length - 1]!, unit)}, min ${formatNumber(Math.min(...vals), unit)}, max ${formatNumber(Math.max(...vals), unit)}`;
  });
  return `${kind}, ${rows.length} points from ${formatCell(rows[0]![x])} to ${formatCell(rows[rows.length - 1]![x])}. ${parts.join("; ")}.`;
}

export function LineChart({ props }: ComponentRenderProps<XYProps & { xKind?: "time" | "category" }>) {
  const rows = rowsOf(props.data);
  const table = xyTable(props, rows);
  // Colours are assigned in fixed order and never cycled: more series than colours → table.
  if (rows.length * props.y.length > MAX_CHART_POINTS || rows.length < 2 || props.y.length > SERIES) return <figure className="prg-chart">{table}</figure>;
  const vals = numbers(rows, props.y);
  const ticks = niceTicks(Math.min(0, ...vals), Math.max(...vals));
  const lo = ticks[0]!;
  const hi = ticks[ticks.length - 1]!;
  const sx = (i: number) => PAD.left + (i / (rows.length - 1)) * (W - PAD.left - PAD.right);
  const sy = (v: number) => H - PAD.bottom - ((v - lo) / (hi - lo || 1)) * (H - PAD.top - PAD.bottom);
  const shown = sampleLabels(rows);
  return (
    <ChartFrame title={props.title} summary={summarize("Line chart", rows, props.x, props.y, props.unit, seriesNames(props))} table={table} series={seriesNames(props)}>
      <Axes ticks={ticks} y={sy} unit={props.unit} labels={rows.flatMap((r, i) => (shown.has(i) ? [{ x: sx(i), text: formatCell(r[props.x]) }] : []))} />
      {props.y.map((key, si) => {
        let d = "";
        rows.forEach((r, i) => {
          const v = r[key];
          if (typeof v !== "number") return;
          d += `${d === "" ? "M" : "L"}${sx(i).toFixed(1)},${sy(v).toFixed(1)}`;
        });
        return <path key={key} d={d} className="prg-series" data-series={si} fill="none" />;
      })}
    </ChartFrame>
  );
}

export function BarChart({ props }: ComponentRenderProps<XYProps>) {
  const rows = rowsOf(props.data);
  const table = xyTable(props, rows);
  if (rows.length * props.y.length > MAX_CHART_POINTS || rows.length === 0 || props.y.length > SERIES) return <figure className="prg-chart">{table}</figure>;
  const vals = numbers(rows, props.y);
  const ticks = niceTicks(Math.min(0, ...vals), Math.max(0, ...vals));
  const lo = ticks[0]!;
  const hi = ticks[ticks.length - 1]!;
  const sy = (v: number) => H - PAD.bottom - ((v - lo) / (hi - lo || 1)) * (H - PAD.top - PAD.bottom);
  const band = (W - PAD.left - PAD.right) / rows.length;
  const bw = (band * 0.7) / props.y.length;
  const shown = sampleLabels(rows, 12);
  return (
    <ChartFrame title={props.title} summary={summarize("Bar chart", rows, props.x, props.y, props.unit, seriesNames(props))} table={table} series={seriesNames(props)}>
      <Axes ticks={ticks} y={sy} unit={props.unit} labels={rows.flatMap((r, i) => (shown.has(i) ? [{ x: PAD.left + band * (i + 0.5), text: formatCell(r[props.x]) }] : []))} />
      {rows.map((r, i) =>
        props.y.map((key, si) => {
          const v = r[key];
          if (typeof v !== "number") return null;
          const top = sy(Math.max(0, v));
          const height = Math.abs(sy(v) - sy(0));
          return <rect key={`${i}-${key}`} x={PAD.left + band * i + band * 0.15 + bw * si} y={top} width={bw} height={Math.max(height, 0.5)} className="prg-bar" data-series={si} />;
        }),
      )}
    </ChartFrame>
  );
}

export function DonutChart({ props }: ComponentRenderProps<{ title: string; data: unknown; label: string; value: string; unit?: string }>) {
  const rows = rowsOf(props.data);
  const table = <DataTable rows={rows} columns={[props.label, props.value]} caption={props.title} unit={props.unit} />;
  const vals = rows.map((r) => r[props.value]);
  const valid = vals.every((v) => typeof v === "number" && v >= 0) && rows.length > 0 && rows.length <= SERIES;
  const total = valid ? (vals as number[]).reduce((a, b) => a + b, 0) : 0;
  // Never force a pie when parts don't form a whole (PRD §8): fall back to the table.
  if (!valid || total <= 0) return <figure className="prg-chart">{table}</figure>;
  const cx = W / 2;
  const cy = H / 2;
  const r = H / 2 - 16;
  const inner = r * 0.6;
  let angle = -Math.PI / 2;
  const summary = `Donut chart, total ${formatNumber(total, props.unit)}: ${rows.map((row, i) => `${formatCell(row[props.label])} ${((100 * (vals[i] as number)) / total).toFixed(1)}%`).join(", ")}.`;
  return (
    <ChartFrame title={props.title} summary={summary} table={table} series={rows.map((r) => formatCell(r[props.label]))}>
      {rows.map((_row, i) => {
        const v = vals[i] as number;
        const sweep = (v / total) * Math.PI * 2;
        const a0 = angle;
        const a1 = angle + Math.min(sweep, Math.PI * 2 - 1e-6);
        angle += sweep;
        const large = a1 - a0 > Math.PI ? 1 : 0;
        const p = (rad: number, rr: number) => `${(cx + rr * Math.cos(rad)).toFixed(2)},${(cy + rr * Math.sin(rad)).toFixed(2)}`;
        const d = `M${p(a0, r)}A${r},${r} 0 ${large} 1 ${p(a1, r)}L${p(a1, inner)}A${inner},${inner} 0 ${large} 0 ${p(a0, inner)}Z`;
        return <path key={i} d={d} className="prg-slice" data-series={i} />;
      })}
      <text x={cx} y={cy} textAnchor="middle" dominantBaseline="middle" className="prg-donut-total" aria-hidden="true">
        {formatNumber(total, props.unit, true)}
      </text>
    </ChartFrame>
  );
}

export function Sparkline({ props }: ComponentRenderProps<{ label: string; data: unknown; y: string; unit?: string }>) {
  const vals = numbers(rowsOf(props.data), [props.y]);
  if (vals.length < 2) return <span className="prg-sparkline">{props.label}: {vals.length === 1 ? formatNumber(vals[0]!, props.unit) : "—"}</span>;
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const d = vals.map((v, i) => `${i === 0 ? "M" : "L"}${((i / (vals.length - 1)) * 100).toFixed(1)},${(22 - ((v - lo) / (hi - lo || 1)) * 20).toFixed(1)}`).join("");
  const label = `${props.label}: ${formatNumber(vals[0]!, props.unit)} to ${formatNumber(vals[vals.length - 1]!, props.unit)}`;
  return (
    <span className="prg-sparkline">
      <span className="prg-sparkline-label">{props.label}</span>
      <svg viewBox="0 0 100 24" width="100" height="24" role="img" aria-label={label}>
        <path d={d} className="prg-series" data-series={0} fill="none" />
      </svg>
    </span>
  );
}
