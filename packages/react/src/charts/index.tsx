/**
 * First-party SVG charts (ADR-013): small, deterministic, accessible. Every chart has a text
 * summary (role="img" label) and a data-table fallback (PRD §7). Over the point budget, the table
 * replaces the chart. Charts are drawn at the size they are shown, so labels keep their text size
 * on a phone; the server and the first render assume 640px.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode, type RefObject } from "react";
import { formatCell, formatLabel, formatNumber, rowsOf } from "../catalog/format.js";
import type { ComponentRenderProps } from "../types.js";

export const MAX_CHART_POINTS = 500;
const DEFAULT_WIDTH = 640;
const SERIES = 6;
/** Above this many points the line alone reads better than a dot at each one. */
const MAX_DOTS = 12;
/** Rough width of one 12px character, used to keep labels from colliding. */
const CHAR = 6.8;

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
const numbers = (rows: Record<string, unknown>[], keys: readonly string[]): number[] => rows.flatMap((r) => keys.map((k) => r[k]).filter(isValue));

export function DataTable({ rows, columns, caption, unit, headers }: { readonly rows: Record<string, unknown>[]; readonly columns: readonly string[]; readonly caption: string; readonly unit?: string | undefined; readonly headers?: readonly string[] | undefined }) {
  return (
    <div className="prg-scroll" tabIndex={0} role="region" aria-label={caption}>
      <table className="prg-table">
        <caption>{caption}</caption>
        <thead>
          <tr>
            {columns.map((c, i) => (
              <th key={c} scope="col" data-align={i > 0 && rows.some((r) => typeof r[c] === "number") ? "end" : undefined}>
                {headers?.[i] ?? c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {columns.map((c, j) => (
                <td key={c} data-numeric={(j > 0 && typeof r[c] === "number") || undefined}>
                  {j === 0 ? formatLabel(r[c]) : formatCell(r[c], unit)}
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
function Legend({ series, values }: { readonly series: readonly string[]; readonly values?: readonly string[] | undefined }) {
  if (series.length < 2) return null;
  return (
    <ul className="prg-legend" aria-label="Legend">
      {series.map((name, i) => (
        <li key={i}>
          <span className="prg-swatch" data-series={i} aria-hidden="true" />
          {name}
          {values ? <span className="prg-legend-value">{values[i]}</span> : null}
        </li>
      ))}
    </ul>
  );
}

const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** The width a chart is shown at, measured before it is painted. */
function useWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(DEFAULT_WIDTH);
  useBeforePaint(() => {
    const el = ref.current;
    if (!el) return undefined;
    const measure = () => {
      if (el.clientWidth > 0) setWidth(Math.round(el.clientWidth));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}

interface Readout {
  /** The x position of each point, ascending. */
  readonly xs: readonly number[];
  readonly title: (i: number) => string;
  readonly items: (i: number) => readonly { readonly series: number; readonly name: string; readonly text: string; readonly y?: number }[];
  readonly bottom: number;
}

interface ChartFrameProps {
  readonly title: string;
  readonly summary: string;
  readonly table: ReactNode;
  readonly series?: readonly string[];
  readonly values?: readonly string[];
  readonly draw: (width: number, height: number) => { readonly body: ReactNode; readonly readout?: Readout };
}

function ChartFrame({ title, summary, table, series = [], values, draw }: ChartFrameProps) {
  const id = useId();
  const plot = useRef<HTMLDivElement>(null);
  const width = useWidth(plot);
  const height = width < 480 ? 220 : 280;
  const [active, setActive] = useState<number>();
  // New data glides to its place. A new size does not: the chart must not trail a resizing window.
  useBeforePaint(() => {
    const svg = plot.current?.querySelector("svg");
    if (!svg) return undefined;
    svg.removeAttribute("data-steady");
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => svg.setAttribute("data-steady", ""));
    });
    return () => cancelAnimationFrame(frame);
  }, [width]);
  const { body, readout } = draw(width, height);
  const point = (e: PointerEvent<SVGSVGElement>) => {
    if (!readout) return;
    const box = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * width;
    let best = 0;
    readout.xs.forEach((v, i) => {
      if (Math.abs(v - x) < Math.abs(readout.xs[best]! - x)) best = i;
    });
    setActive(best);
  };
  const at = readout && active !== undefined ? readout.xs[active] : undefined;
  const items = at === undefined ? [] : readout!.items(active!);
  return (
    <figure className="prg-chart" aria-labelledby={`${id}-t`}>
      <figcaption id={`${id}-t`} className="prg-chart-title">
        {title}
      </figcaption>
      <Legend series={series} values={values} />
      <div ref={plot} className="prg-plot">
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={summary} onPointerMove={point} onPointerDown={point} onPointerLeave={() => setActive(undefined)}>
          {at === undefined ? null : <line className="prg-cursor" x1={at} x2={at} y1={8} y2={readout!.bottom} />}
          {body}
          {items.map((item) => (item.y === undefined ? null : <circle key={item.series} className="prg-dot" data-series={item.series} cx={at} cy={item.y} r={5} />))}
        </svg>
        {/* A pointer convenience; the summary and the data table carry the same values. */}
        {at === undefined ? null : (
          <div className="prg-tip" aria-hidden="true" style={at > width / 2 ? { right: `${((width - at) / width) * 100}%`, marginRight: 12 } : { left: `${(at / width) * 100}%`, marginLeft: 12 }}>
            <strong>{readout!.title(active!)}</strong>
            {items.map((item) => (
              <span key={item.series}>
                <span className="prg-swatch" data-series={item.series} />
                {series.length > 1 ? `${item.name} ` : ""}
                <b>{item.text}</b>
              </span>
            ))}
          </div>
        )}
      </div>
      <details className="prg-chart-data">
        <summary>Show data table</summary>
        {table}
      </details>
    </figure>
  );
}

/** Plot area and scales shared by line and bar charts. */
function scales(width: number, height: number, ticks: readonly number[], unit: string | undefined) {
  const text = ticks.map((t) => formatNumber(t, unit, true));
  const left = Math.ceil(Math.max(...text.map((t) => t.length)) * CHAR) + 12;
  const right = width - 12;
  const top = 12;
  const bottom = height - 30;
  const lo = ticks[0]!;
  const hi = ticks[ticks.length - 1]!;
  return { text, left, right, top, bottom, y: (v: number) => bottom - ((v - lo) / (hi - lo || 1)) * (bottom - top) };
}
type Scales = ReturnType<typeof scales>;

/** As many x labels as fit without touching, always including the last. One too long for the plot is cut. */
function Axes({ ticks, s, labels }: { readonly ticks: readonly number[]; readonly s: Scales; readonly labels: readonly { readonly x: number; readonly text: string }[] }) {
  const fits = Math.max(4, Math.floor((s.right - s.left) / CHAR));
  labels = labels.map((l) => (l.text.length > fits ? { ...l, text: `${l.text.slice(0, fits - 1)}…` } : l));
  const widest = Math.max(1, ...labels.map((l) => l.text.length)) * CHAR + 14;
  const step = Math.max(1, Math.ceil((labels.length * widest) / Math.max(1, s.right - s.left)));
  const shown = labels.filter((_, i) => (labels.length - 1 - i) % step === 0);
  return (
    <g className="prg-axes" aria-hidden="true">
      {ticks.map((t, i) => (
        <g key={t}>
          <line x1={s.left} x2={s.right} y1={s.y(t)} y2={s.y(t)} className="prg-gridline" />
          <text x={s.left - 8} y={s.y(t)} textAnchor="end" dominantBaseline="middle">
            {s.text[i]}
          </text>
        </g>
      ))}
      {shown.map((l) => {
        const half = (l.text.length * CHAR) / 2;
        // Edge labels anchor inward so they are never clipped by the chart's edge.
        const anchor = l.x - half < 0 ? "start" : l.x + half > s.right + 12 ? "end" : "middle";
        return (
          <text key={l.x} x={anchor === "end" ? s.right + 12 : l.x} y={s.bottom + 20} textAnchor={anchor}>
            {l.text}
          </text>
        );
      })}
    </g>
  );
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
    const gaps = rows.length - vals.length;
    return `${name} from ${formatNumber(vals[0]!, unit)} to ${formatNumber(vals[vals.length - 1]!, unit)}, min ${formatNumber(Math.min(...vals), unit)}, max ${formatNumber(Math.max(...vals), unit)}${gaps > 0 ? `, ${gaps} missing` : ""}`;
  });
  return `${kind}, ${rows.length} points from ${formatLabel(rows[0]![x])} to ${formatLabel(rows[rows.length - 1]![x])}. ${parts.join("; ")}.`;
}

const readItems = (p: XYProps, row: Record<string, unknown>, y?: (v: number) => number) =>
  p.y.map((key, series) => {
    const v = row[key];
    return { series, name: seriesNames(p)[series]!, text: isValue(v) ? formatNumber(v, p.unit) : "No value", ...(y && isValue(v) ? { y: y(v) } : {}) };
  });

export function LineChart({ props }: ComponentRenderProps<XYProps & { xKind?: "time" | "category" }>) {
  const rows = rowsOf(props.data);
  const table = xyTable(props, rows);
  const vals = numbers(rows, props.y);
  // Colours are assigned in fixed order and never cycled: more series than colours → table.
  if (rows.length * props.y.length > MAX_CHART_POINTS || rows.length < 2 || props.y.length > SERIES || vals.length === 0) return <figure className="prg-chart">{table}</figure>;
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  // A line shows change by position, so it need not start at zero: values that all sit in the top
  // half would otherwise draw as a flat line over empty space. Bars always start at zero.
  const ticks = niceTicks(min > max / 2 && min < max ? Math.max(0, min - (max - min) * 0.2) : Math.min(0, min), max);
  return (
    <ChartFrame
      title={props.title}
      summary={summarize("Line chart", rows, props.x, props.y, props.unit, seriesNames(props))}
      table={table}
      series={seriesNames(props)}
      draw={(width, height) => {
        const s = scales(width, height, ticks, props.unit);
        const inset = 10;
        const xs = rows.map((_, i) => s.left + inset + (i / (rows.length - 1)) * (s.right - s.left - inset * 2));
        const body = (
          <>
            <Axes ticks={ticks} s={s} labels={rows.map((r, i) => ({ x: xs[i]!, text: formatLabel(r[props.x]) }))} />
            {props.y.map((key, si) => {
              let d = "";
              let pen = false;
              const dots: ReactNode[] = [];
              rows.forEach((r, i) => {
                const v = r[key];
                if (!isValue(v)) {
                  pen = false; // A missing value is a gap, never a line across it (PRD §8).
                  return;
                }
                const alone = !pen && !isValue(rows[i + 1]?.[key]);
                d += `${pen ? "L" : "M"}${xs[i]!.toFixed(1)},${s.y(v).toFixed(1)}`;
                pen = true;
                if (alone || rows.length <= MAX_DOTS) dots.push(<circle key={i} className="prg-dot" data-series={si} cx={xs[i]} cy={s.y(v)} r={3.5} />);
              });
              return (
                <g key={key} className="prg-line">
                  <path d={d} className="prg-series" data-series={si} fill="none" />
                  {dots}
                </g>
              );
            })}
          </>
        );
        return { body, readout: { xs, title: (i) => formatLabel(rows[i]![props.x]), items: (i) => readItems(props, rows[i]!, s.y), bottom: s.bottom } };
      }}
    />
  );
}

export function BarChart({ props }: ComponentRenderProps<XYProps>) {
  const rows = rowsOf(props.data);
  const table = xyTable(props, rows);
  if (rows.length * props.y.length > MAX_CHART_POINTS || rows.length === 0 || props.y.length > SERIES) return <figure className="prg-chart">{table}</figure>;
  const vals = numbers(rows, props.y);
  const ticks = niceTicks(Math.min(0, ...vals), Math.max(0, ...vals));
  return (
    <ChartFrame
      title={props.title}
      summary={summarize("Bar chart", rows, props.x, props.y, props.unit, seriesNames(props))}
      table={table}
      series={seriesNames(props)}
      draw={(width, height) => {
        const s = scales(width, height, ticks, props.unit);
        const band = (s.right - s.left) / rows.length;
        const gap = 2;
        const bar = Math.max(1, Math.min(56, (band * 0.72) / props.y.length - gap));
        const group = (bar + gap) * props.y.length - gap;
        const xs = rows.map((_, i) => s.left + band * (i + 0.5));
        const body = (
          <>
            <Axes ticks={ticks} s={s} labels={rows.map((r, i) => ({ x: xs[i]!, text: formatLabel(r[props.x]) }))} />
            {rows.map((r, i) =>
              props.y.map((key, si) => {
                const v = r[key];
                if (!isValue(v)) return null;
                return <rect key={`${i}-${key}`} x={xs[i]! - group / 2 + (bar + gap) * si} y={s.y(Math.max(0, v))} width={bar} height={Math.max(Math.abs(s.y(v) - s.y(0)), 0.5)} className="prg-bar" data-series={si} data-negative={v < 0 || undefined} style={{ "--prg-at": rows.length > 1 ? i / (rows.length - 1) : 0 } as CSSProperties} />;
              }),
            )}
          </>
        );
        return { body, readout: { xs, title: (i) => formatLabel(rows[i]![props.x]), items: (i) => readItems(props, rows[i]!), bottom: s.bottom } };
      }}
    />
  );
}

export function DonutChart({ props }: ComponentRenderProps<{ title: string; data: unknown; label: string; value: string; unit?: string }>) {
  const rows = rowsOf(props.data);
  const table = <DataTable rows={rows} columns={[props.label, props.value]} caption={props.title} unit={props.unit} />;
  const vals = rows.map((r) => r[props.value]);
  const valid = vals.every((v) => isValue(v) && v >= 0) && rows.length > 0 && rows.length <= SERIES;
  const total = valid ? (vals as number[]).reduce((a, b) => a + b, 0) : 0;
  // Never force a pie when parts don't form a whole (PRD §8): fall back to the table.
  if (!valid || total <= 0) return <figure className="prg-chart">{table}</figure>;
  const names = rows.map((r) => formatLabel(r[props.label]));
  const shares = (vals as number[]).map((v) => `${Number(((100 * v) / total).toFixed(1))}%`);
  return (
    <ChartFrame
      title={props.title}
      summary={`Donut chart, total ${formatNumber(total, props.unit)}: ${names.map((n, i) => `${n} ${shares[i]}`).join(", ")}.`}
      table={table}
      series={names}
      values={shares}
      draw={(width, height) => {
        const cx = width / 2;
        const cy = height / 2;
        const r = height / 2 - 12;
        const inner = r * 0.62;
        const p = (turn: number, rr: number) => `${(cx + rr * Math.sin(turn * 2 * Math.PI)).toFixed(2)},${(cy - rr * Math.cos(turn * 2 * Math.PI)).toFixed(2)}`;
        // Each edge is two half-arcs: one arc cannot draw a full ring, whose ends coincide.
        const arc = (from: number, to: number, rr: number, sweep: 0 | 1) => `A${rr},${rr} 0 0 ${sweep} ${p((from + to) / 2, rr)}A${rr},${rr} 0 0 ${sweep} ${p(to, rr)}`;
        let turn = 0;
        const body = (
          <>
            <g className="prg-ring">
            {(vals as number[]).map((v, i) => {
              const from = turn;
              const to = (turn += v / total);
              if (v === 0) return null;
              return <path key={i} d={`M${p(from, r)}${arc(from, to, r, 1)}L${p(to, inner)}${arc(to, from, inner, 0)}Z`} className="prg-slice" data-series={i} />;
            })}
            </g>
            <text x={cx} y={cy} textAnchor="middle" dominantBaseline="middle" className="prg-donut-total" aria-hidden="true">
              {formatNumber(total, props.unit, true)}
            </text>
          </>
        );
        return { body };
      }}
    />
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
      <span className="prg-sparkline-value">{formatNumber(vals[vals.length - 1]!, props.unit)}</span>
    </span>
  );
}
