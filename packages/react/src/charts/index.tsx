/**
 * First-party SVG charts (ADR-013): small, deterministic, accessible. Every chart has a text
 * summary (role="img" label) and a data-table fallback (PRD §7). Over the point budget, the table
 * replaces the chart. Charts are drawn at the size they are shown, so labels keep their text size
 * on a phone; the server and the first render assume 640px.
 */
import { lazy, Suspense, useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode, type RefObject } from "react";
import { Icon } from "../icons.js";
import { useBeforePaint } from "../arrival.js";
import { isSliding } from "../motion.js";
import { formatCell, formatDate, formatLabel, formatNumber, formatPoint, rowsOf } from "../catalog/format.js";
import type { ComponentRenderProps } from "../types.js";
import type { Choice } from "./picks.js";

export const MAX_CHART_POINTS = 500;
const DEFAULT_WIDTH = 640;
const SERIES = 6;
/** Roughly how many steps the scale takes: enough to read by, few enough to look past. */
const TICKS = 3;
/** Up to this many bars of one series carry their own values, and the scale beside them goes. */
const MAX_LABELLED = 8;
/** Rough width of one 12px character, used to keep labels from colliding. */
const CHAR = 6.6;
/** A name shortened to the room it has, measured by its letters' shapes: "Enterprise" is narrower than "MMMMMMMMMM". */
/** A label's width, by its letters' shapes: "Enterprise" is narrower than "MMMMMMMMMM". */
const wide = (t: string) => [...t].reduce((w, c) => w + (/[ijlfrt.,'| ]/.test(c) ? 4 : /[A-Zmw]/.test(c) ? 8 : 6), 0);
// One letter shorter at a time, ending in "…". Every caller gives room for at least the ellipsis, so this ends.
const fit = (t: string, room: number): string => (wide(t) > room ? fit(t.replace(/.…?$/, "…"), room) : t);
/** More numbered positions than this and only round ones are named. */
const MAX_COUNTED = 7;
/** Lines are drawn with a whole multiple of this many points, so one shape can glide into the next. */
const POINTS = 64;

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

/** The id a shared selection holds, as text; undefined while nothing is chosen. */
export const pickedOf = (state: ComponentRenderProps["state"], key: string | undefined) => {
  const v = key ? state.get(key) : undefined;
  return v === null || v === undefined || v === "" ? undefined : String(v);
};
/** A row's name made a toggle: pressed, it is the one chosen wherever the selection is shared. */
export const Pick = ({ on, set, text }: { readonly on: boolean; readonly set: () => void; readonly text: string }) => (
  <button type="button" className="prg-pick" aria-pressed={on} onClick={set}>
    {text}
  </button>
);
/** Presses on the marks themselves, loaded only for a chart that shares a selection. Without it, the chart still follows one. */
const Picks = lazy(() => import("./picks.js").catch(() => ({ default: () => null })));
/**
 * A chart's marks by the value that names each, and which is chosen. A mark with no name, or a name two
 * marks share, cannot be pressed: nothing could say which was meant. It still follows the selection.
 */
const choiceOf = (state: ComponentRenderProps["state"], key: string | undefined, names: readonly unknown[]): Choice => {
  const ids = names.map(String);
  const picked = pickedOf(state, key);
  return {
    key,
    ids,
    picked,
    can: (i) => !!key && !/^(undefined|null|)$/.test(ids[i]!) && ids.indexOf(ids[i]!) === ids.lastIndexOf(ids[i]!),
    set: (i) => state.set(key!, ids[i] === picked ? null : ids[i]!),
  };
};
/** A mark's name in a legend: a toggle where the mark can be chosen. */
const named = (text: string, i: number, choice: Choice | undefined) => (choice?.can(i) ? <Pick on={choice.ids[i] === choice.picked} set={() => choice.set(i)} text={text} /> : text);
const numbers = (rows: Record<string, unknown>[], keys: readonly string[]): number[] => rows.flatMap((r) => keys.map((k) => r[k]).filter(isValue));

/** `unit` is one for every figure, or one for each column. */
export function DataTable({ rows, columns, caption, unit, headers, why }: { readonly why?: string | undefined; readonly rows: Record<string, unknown>[]; readonly columns: readonly string[]; readonly caption: string; readonly unit?: string | { readonly [column: string]: string | undefined } | undefined; readonly headers?: readonly string[] | undefined }) {
  return (
    <div className="prg-scroll" tabIndex={0} role="region" aria-label={caption}>
      <table className="prg-table">
        <caption>
          <span>{caption}</span>
        </caption>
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
              {columns.map((c, j) =>
                j === 0 ? (
                  <th key={c} scope="row">
                    {formatPoint(r[c])}
                  </th>
                ) : (
                  <td key={c} data-numeric={typeof r[c] === "number" || undefined}>
                    {formatCell(r[c], typeof unit === "object" ? unit[c] : unit)}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {why ? <p className="prg-table-why">A table, because {why}.</p> : null}
    </div>
  );
}

interface Reading {
  readonly name: string;
  readonly text: string;
}

/**
 * The chart's reading: the values at the pointer, or the latest ones. It stands where a legend would,
 * so no tooltip covers the plot, and series identity is never color alone (PRD §14). With `headline`
 * the latest reading of a single series is set large, as the chart's own figure. With `quiet`, the values keep their
 * room but show only while someone points at the chart.
 */
function Read({ at, items, headline, quiet, choice }: { readonly choice: Choice | undefined; readonly at: string; readonly items: readonly Reading[]; readonly headline: boolean; readonly quiet: boolean }) {
  const many = items.length > 1;
  return (
    <div className="prg-read" data-headline={(headline && !many) || undefined} data-many={many || undefined} data-quiet={quiet || undefined}>
      <ul className="prg-legend" aria-label={many ? "Legend" : "Value"}>
        {items.map((item, i) => (
          <li key={i} data-picked={(choice && choice.ids[i] === choice.picked) || undefined}>
            {many ? (
              <>
                <span className="prg-swatch" data-series={i} aria-hidden="true" />
                <span>{named(item.name, i, choice)}</span>
              </>
            ) : null}
            <span className="prg-legend-value">{item.text}</span>
          </li>
        ))}
      </ul>
      <span className="prg-read-at">{at}</span>
    </div>
  );
}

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
  /** The marks carry their values, so there is nothing to read out. */
  readonly labelled?: boolean;
}

interface ChartFrameProps {
  readonly title: string;
  readonly summary: string;
  readonly table: ReactNode;
  /** Drawn square, with its parts listed beside it. */
  readonly parts?: ReactNode;
  /** "latest" shows the last reading at rest, "hover" only under the pointer. */
  readonly rest?: "latest" | "hover";
  readonly draw: (width: number, height: number, active: number | undefined) => { readonly body: ReactNode; readonly readout?: Readout };
  /** Its marks in a shared selection. When one of them is chosen, the rest step back. */
  readonly choice: Choice;
}

function ChartFrame({ title, summary, table, parts, rest = "hover", draw, choice }: ChartFrameProps) {
  const id = useId();
  const plot = useRef<HTMLDivElement>(null);
  const width = useWidth(plot);
  const height = parts ? width : width < 480 ? 200 : 260;
  const [pointed, setActive] = useState<number>();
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
  const { body, readout } = draw(width, height, pointed);
  const last = readout ? readout.xs.length - 1 : 0;
  // The data can shrink under a resting pointer.
  const active = pointed === undefined ? undefined : Math.min(pointed, last);
  const point = (e: PointerEvent<SVGSVGElement>) => {
    if (!readout) return;
    const box = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * width;
    const far = readout.xs.map((v) => Math.abs(v - x));
    setActive(far.indexOf(Math.min(...far)));
  };
  const at = readout && active !== undefined ? readout.xs[active] : undefined;
  const items = at === undefined ? [] : readout!.items(active!);
  return (
    <figure className="prg-chart" data-parts={parts ? "" : undefined} data-picking={choice.ids.includes(choice.picked!) || undefined} aria-labelledby={`${id}-t`}>
      <figcaption id={`${id}-t`} className="prg-chart-title">
        {title}
      </figcaption>
      {readout && !readout.labelled ? <Read at={readout.title(active ?? last)} items={readout.items(active ?? last)} headline={rest === "latest"} quiet={rest === "hover" && active === undefined} choice={rest === "latest" ? choice : undefined} /> : null}
      <div className="prg-chart-main">
        <div ref={plot} className="prg-plot">
          <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={summary} data-pointed={active === undefined ? undefined : ""} onPointerMove={point} onPointerDown={point} onMouseLeave={() => setActive(undefined)}>
            {at === undefined ? null : <line className="prg-cursor" x1={0} x2={0} style={{ transform: `translateX(${at}px)` }} y1={4} y2={readout!.bottom} />}
            {body}
            {items.map((item) => (item.y === undefined ? null : <circle key={item.series} className="prg-dot" data-series={item.series} cx={at} cy={item.y} r={4} />))}
          </svg>
          {choice.key ? (
            <Suspense>
              <Picks choice={choice} title={title} line={rest === "latest"} plot={plot} width={width} height={height} readout={readout} point={setActive} />
            </Suspense>
          ) : null}
        </div>
        {parts}
      </div>
      <details className="prg-chart-data">
        <summary>
          <Icon name="table" />
          <span>
            <span className="prg-sr">Show </span>data<span className="prg-sr"> table</span>
          </span>
        </summary>
        {table}
      </details>
    </figure>
  );
}

/** Plot area and scales shared by line and bar charts. */
function scales(width: number, height: number, ticks: readonly number[], unit: string | undefined, bare = false) {
  let text = ticks.map((t) => formatNumber(t, unit, true));
  // Short forms that come out the same ("$1.1K" twice) are written in full.
  if (new Set(text).size < text.length) text = ticks.map((t) => formatNumber(t, unit));
  const left = bare ? 0 : Math.ceil(Math.max(...text.map(wide))) + 8;
  const right = width - (bare ? 0 : 4);
  const top = bare ? 24 : 8;
  const bottom = height - 26;
  const lo = ticks[0]!;
  const hi = ticks[ticks.length - 1]!;
  return { text, left, right, top, bottom, bare, y: (v: number) => bottom - ((v - lo) / (hi - lo || 1)) * (bottom - top) };
}
type Scales = ReturnType<typeof scales>;

/** As many x labels as fit without touching: round numbers where positions are counted, otherwise every nth up to the last. One too long for the plot is cut. */
function Axes({ ticks, s, labels }: { readonly ticks: readonly number[]; readonly s: Scales; readonly labels: readonly { readonly x: number; readonly text: string; readonly count?: number | undefined }[] }) {
  labels = labels.map((l) => ({ ...l, text: fit(l.text, s.right - s.left) }));
  const widest = Math.max(1, ...labels.map((l) => wide(l.text))) + 14;
  const room = Math.max(1, Math.floor((s.right - s.left) / widest));
  const step = Math.ceil(labels.length / room);
  const counts = new Set(labels.map((l) => l.count));
  // Round numbers stay put as the range grows. Where hardly any position is round, this says nothing.
  const every = labels.length > MAX_COUNTED && counts.size === labels.length && [...counts].every(Number.isInteger) ? [1, 2, 5, 10, 20, 25, 50, 100, 200, 500].find((n) => {
    const hits = [...counts].filter((c) => c! % n === 0).length;
    return hits > 2 && hits <= Math.min(room, MAX_COUNTED);
  }) : undefined;
  const shown = every ? labels.filter((l) => l.count! % every === 0) : labels.filter((_, i) => (labels.length - 1 - i) % step === 0);
  return (
    <g className="prg-axes" aria-hidden="true">
      {ticks.map((t, i) => s.bare && t !== 0 ? null : (
        <g key={t} className="prg-tick" style={{ transform: `translateY(${s.y(t)}px)` }}>
          <line x1={s.left} x2={s.right} y1={0} y2={0} className="prg-gridline" data-base={t === 0 || undefined} />
          {s.bare ? null : (
            <text x={s.left - 8} y={0} textAnchor="end" dominantBaseline="middle">
              {s.text[i]}
            </text>
          )}
        </g>
      ))}
      {shown.map((l) => {
        const half = wide(l.text) / 2;
        // Edge labels anchor inward so they are never clipped by the chart's edge.
        const anchor = l.x - half < 0 ? "start" : l.x + half > s.right + 4 ? "end" : "middle";
        return (
          <text key={every ? l.text : l.x} className="prg-tick" style={{ transform: `translateX(${anchor === "end" ? s.right + 4 : l.x}px)` }} x={0} y={s.bottom + 19} textAnchor={anchor}>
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
  readonly selectKey?: string;
}

const seriesNames = (p: XYProps) => p.y.map((k, i) => p.labels?.[i] ?? k);
const xyTable = (p: XYProps, rows: Record<string, unknown>[], why?: string) => (
  <DataTable why={why} rows={rows} columns={[p.x, ...p.y]} headers={[p.xLabel ?? p.x, ...seriesNames(p)]} caption={p.title} unit={p.unit} />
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
  return `${kind}, ${rows.length} points from ${formatPoint(rows[0]![x])} to ${formatPoint(rows[rows.length - 1]![x])}. ${parts.join("; ")}.`;
}

/** Dates on an axis leave out the year they all share: the reading has it. */
function shortDates(values: readonly unknown[]): (value: unknown) => string {
  const years = new Set(values.map((v) => String(v).slice(0, 4)));
  return (value) => formatDate(value, years.size > 1) ?? formatLabel(value);
}

/** Where a reading was taken. A bare number says what it counts when the spec names it: "Year 20". */
const readAt = (p: XYProps, row: Record<string, unknown>) => `${typeof row[p.x] === "number" && p.xLabel ? `${p.xLabel} ` : ""}${formatPoint(row[p.x])}`;

const readItems = (p: XYProps, row: Record<string, unknown>, y?: (v: number) => number) =>
  p.y.map((key, series) => {
    const v = row[key];
    return { series, name: seriesNames(p)[series]!, text: isValue(v) ? formatNumber(v, p.unit) : "No value", ...(y && isValue(v) ? { y: y(v) } : {}) };
  });

/** More than can be told apart, in points or in colours. */
const tooMuch = (p: XYProps, rows: readonly unknown[]): string | undefined => (p.y.length > SERIES ? `${p.y.length} lines would be too many to tell apart` : rows.length * p.y.length > MAX_CHART_POINTS ? "there are too many points to draw" : undefined);

/**
 * The scale's steps. While a slider is held the scale stays as it is, unless values leave it or shrink
 * to less than half: one that kept rescaling would send a falling line upwards.
 */
function useTicks(lo: number, hi: number): readonly number[] {
  const held = useRef<readonly number[]>(undefined);
  const [, settle] = useState(0);
  const own = niceTicks(lo, hi, TICKS);
  const old = held.current;
  const top = old?.[old.length - 1] ?? 0;
  const keep = old !== undefined && own.join() !== old.join() && lo >= old[0]! && hi <= top && hi > top / 2 && isSliding();
  const ticks = keep ? old : own;
  useEffect(() => {
    held.current = ticks;
    if (!keep) return undefined;
    const rest = () => settle((n) => n + 1);
    addEventListener("pointerup", rest);
    addEventListener("pointercancel", rest);
    return () => {
      removeEventListener("pointerup", rest);
      removeEventListener("pointercancel", rest);
    };
  });
  return ticks;
}

export function LineChart({ props, state }: ComponentRenderProps<XYProps>) {
  const rows = rowsOf(props.data);
  const choice = choiceOf(state, props.selectKey, props.y);
  const vals = numbers(rows, props.y);
  // Colours are assigned in fixed order and never cycled: more series than colours → table.
  const why = tooMuch(props, rows) ?? (rows.length < 2 ? "a line needs two points" : vals.length === 0 ? "there are no values to draw" : undefined);
  const table = xyTable(props, rows, why);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  // A line shows change by position, so it need not start at zero: values that all sit in the top
  // half would otherwise draw as a flat line over empty space. Bars always start at zero.
  const ticks = useTicks(why ? 0 : min > max / 2 && min < max ? Math.max(0, min - (max - min) * 0.2) : Math.min(0, min), why ? 1 : max);
  if (why) return <figure className="prg-chart">{table}</figure>;
  const short = shortDates(rows.map((r) => r[props.x]));
  return (
    <ChartFrame
      title={props.title}
      summary={summarize("Line chart", rows, props.x, props.y, props.unit, seriesNames(props))}
      table={table}
      rest="latest"
      choice={choice}
      draw={(width, height) => {
        const s = scales(width, height, ticks, props.unit);
        const inset = 6;
        const xs = rows.map((_, i) => s.left + inset + (i / (rows.length - 1)) * (s.right - s.left - inset * 2));
        const body = (
          <>
            <Axes ticks={ticks} s={s} labels={rows.map((r, i) => ({ x: xs[i]!, text: short(r[props.x]), count: isValue(r[props.x]) ? (r[props.x] as number) : undefined }))} />
            {props.y.map((key, si) => {
              let d = "";
              let pen = false;
              let drawn = 0;
              const end = rows.reduce((last, r, i) => (isValue(r[key]) ? i : last), -1);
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
                drawn++;
                if (alone || i === end) dots.push(<circle key={i === end ? "end" : i} className="prg-dot" data-series={si} cx={xs[i]} cy={s.y(v)} />);
              });
              // The spare points lie on the last one: a longer line grows out of it.
              const tail = d.slice(Math.max(d.lastIndexOf("L"), d.lastIndexOf("M")) + 1);
              if (tail) d += `L${tail}`.repeat(POINTS - (drawn % POINTS));
              return (
                <g key={key} className="prg-line" data-picked={key === choice.picked || undefined}>
                  <path d={d} className="prg-series" data-series={si} fill="none" />
                  {dots}
                </g>
              );
            })}
          </>
        );
        return { body, readout: { xs, title: (i) => readAt(props, rows[i]!), items: (i) => readItems(props, rows[i]!, s.y), bottom: s.bottom } };
      }}
    />
  );
}

export function BarChart({ props, state }: ComponentRenderProps<XYProps>) {
  const rows = rowsOf(props.data);
  // A bar chooses its row, whichever of the row's series is pressed. Its legend names series, which the key does not hold, so it stays plain.
  const choice = choiceOf(state, props.selectKey, rows.map((r) => r[props.x]));
  const why = tooMuch(props, rows) ?? (rows.length === 0 ? "there is nothing to draw" : undefined);
  const table = xyTable(props, rows, why);
  const vals = why ? [] : numbers(rows, props.y);
  const ticks = useTicks(Math.min(0, ...vals), Math.max(0, ...vals));
  if (why) return <figure className="prg-chart">{table}</figure>;
  const short = shortDates(rows.map((r) => r[props.x]));
  return (
    <ChartFrame
      title={props.title}
      summary={summarize("Bar chart", rows, props.x, props.y, props.unit, seriesNames(props))}
      table={table}
      choice={choice}
      draw={(width, height, active) => {
        const only = props.y.length === 1 && rows.length <= MAX_LABELLED ? rows.map((r) => r[props.y[0]!]) : [];
        // In full if every one fits over its bar, else shortened, else not at all.
        const label = [false, true].map((short) => only.map((v) => (isValue(v) ? formatNumber(v, props.unit, short) : "No value")));
        const texts = label.find((l) => l.length > 0 && Math.max(...l.map((t) => t.length)) * (CHAR + 1) < width / rows.length) ?? [];
        const labelled = texts.length > 0;
        const s = scales(width, height, ticks, props.unit, labelled);
        const band = (s.right - s.left) / rows.length;
        const gap = 2;
        const bar = Math.max(1, Math.min(48, (band * 0.64) / props.y.length - gap));
        const group = (bar + gap) * props.y.length - gap;
        const xs = rows.map((_, i) => s.left + band * (i + 0.5));
        // Every bar keeps its name, cut to its own width if need be: the reading has it in full.
        const room = band - 14;
        const full = rows.map((r) => short(r[props.x]));
        const dated = rows.every((r) => formatDate(r[props.x]) !== undefined || typeof r[props.x] === "number");
        const names = dated || room < 26 ? full : full.map((t) => fit(t, room));
        const cut = names.some((n, i) => n !== full[i]);
        const body = (
          <>
            <Axes ticks={ticks} s={s} labels={names.map((text, i) => ({ x: xs[i]!, text }))} />
            {rows.map((r, i) =>
              props.y.map((key, si) => {
                const v = r[key];
                if (!isValue(v)) return null;
                return <rect key={`${i}-${key}`} x={xs[i]! - group / 2 + (bar + gap) * si} y={s.y(Math.max(0, v))} width={bar} height={Math.max(Math.abs(s.y(v) - s.y(0)), 0.5)} className="prg-bar" data-series={si} data-on={i === active || undefined} data-picked={choice.ids[i] === choice.picked || undefined} data-negative={v < 0 || undefined} style={{ "--prg-at": rows.length > 1 ? i / (rows.length - 1) : 0 } as CSSProperties} />;
              }),
            )}
            {labelled
              ? texts.map((t, i) => {
                  const v = only[i];
                  return (
                    <text key={i} className="prg-bar-label" data-none={!isValue(v) || undefined} style={{ transform: `translate(${xs[i]}px, ${isValue(v) && v < 0 ? s.y(v) + 16 : s.y(isValue(v) ? v : 0) - 7}px)` }} textAnchor="middle" aria-hidden="true">
                      {t}
                    </text>
                  );
                })
              : null}
          </>
        );
        return { body, readout: { xs, title: (i) => readAt(props, rows[i]!), items: (i) => readItems(props, rows[i]!), bottom: s.bottom, labelled: labelled && !cut } };
      }}
    />
  );
}

export function DonutChart({ props, state }: ComponentRenderProps<{ title: string; data: unknown; label: string; value: string; unit?: string; selectKey?: string }>) {
  const rows = rowsOf(props.data);
  const choice = choiceOf(state, props.selectKey, rows.map((r) => r[props.label]));
  const vals = rows.map((r) => r[props.value]);
  const valid = vals.every((v) => isValue(v) && v >= 0) && rows.length > 0 && rows.length <= SERIES;
  const total = valid ? (vals as number[]).reduce((a, b) => a + b, 0) : 0;
  const why = valid && total > 0 ? undefined : rows.length > SERIES ? "there are too many parts to tell apart" : "these are not parts of a whole";
  const table = <DataTable why={why} rows={rows} columns={[props.label, props.value]} caption={props.title} unit={props.unit} />;
  // Never force a pie when parts don't form a whole (PRD §8): fall back to the table.
  if (why) return <figure className="prg-chart">{table}</figure>;
  const names = rows.map((r) => formatLabel(r[props.label]));
  const tenths = (vals as number[]).map((v) => ((100 * v) / total).toFixed(1));
  // Whole percentages stay whole; otherwise all of them keep one decimal, so they line up.
  const shares = tenths.map((v) => `${tenths.every((s) => s.endsWith(".0")) ? v.slice(0, -2) : v}%`);
  return (
    <ChartFrame
      title={props.title}
      summary={`Donut chart, total ${formatNumber(total, props.unit)}: ${names.map((n, i) => `${n} ${shares[i]}`).join(", ")}.`}
      table={table}
      choice={choice}
      parts={
        <ul className="prg-parts" aria-label="Legend">
          {names.map((name, i) => (
            <li key={i} data-picked={choice.ids[i] === choice.picked || undefined}>
              <span className="prg-swatch" data-series={i} aria-hidden="true" />
              <span className="prg-part-name">{named(name, i, choice)}</span>
              <span className="prg-part-value">{formatNumber((vals as number[])[i]!, props.unit, true)}</span>
              <span className="prg-legend-value">{shares[i]}</span>
            </li>
          ))}
        </ul>
      }
      draw={(width, height) => {
        const cx = width / 2;
        const cy = height / 2;
        const r = height / 2 - 1;
        const inner = r * 0.78;
        // A hairline of air between slices, whatever the page behind them looks like.
        const air = (vals as number[]).filter((v) => v > 0).length > 1 ? 1.5 / (2 * Math.PI * r) : 0;
        const p = (turn: number, rr: number) => `${(cx + rr * Math.sin(turn * 2 * Math.PI)).toFixed(2)},${(cy - rr * Math.cos(turn * 2 * Math.PI)).toFixed(2)}`;
        // Each edge is two half-arcs: one arc cannot draw a full ring, whose ends coincide.
        const arc = (from: number, to: number, rr: number, sweep: 0 | 1) => `A${rr},${rr} 0 0 ${sweep} ${p((from + to) / 2, rr)}A${rr},${rr} 0 0 ${sweep} ${p(to, rr)}`;
        let turn = 0;
        const body = (
          <>
            <g className="prg-ring">
            {(vals as number[]).map((v, i) => {
              const start = turn;
              const end = (turn += v / total);
              if (v === 0) return null;
              const trim = Math.min(air, (end - start) / 4);
              const from = start + trim;
              const to = end - trim;
              return <path key={i} d={`M${p(from, r)}${arc(from, to, r, 1)}L${p(to, inner)}${arc(to, from, inner, 0)}Z`} className="prg-slice" data-series={i} data-picked={choice.ids[i] === choice.picked || undefined} />;
            })}
            </g>
            <text x={cx} y={cy} textAnchor="middle" dominantBaseline="middle" className="prg-donut-total" fontSize={Math.round(width * 0.15)} aria-hidden="true">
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
      <svg viewBox="0 0 104 24" width="104" height="24" role="img" aria-label={label}>
        <path d={d} className="prg-series" data-series={0} fill="none" />
        <circle className="prg-dot" data-series={0} cx={100} cy={(22 - ((vals[vals.length - 1]! - lo) / (hi - lo || 1)) * 20).toFixed(1)} r={2.5} />
      </svg>
      <span className="prg-sparkline-value">{formatNumber(vals[vals.length - 1]!, props.unit)}</span>
    </span>
  );
}
