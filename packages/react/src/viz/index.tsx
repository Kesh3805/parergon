"use client";
/**
 * Charts in React (ADR-040): one shell around any painter. The shell owns everything a reader reads:
 * the title, the legend, the tooltip, the table and the note that says a line was thinned. A painter
 * only paints. Highlighting follows series ids, never labels, across every chart in a `VizGroup`.
 */
import { askAbout, type AskContext } from "@parergon/core/grid";
import { carryRows, formatValue, normalizeChart, placer, type ChartSpec, type NormalizedChart, type NormalizeOptions } from "@parergon/core/viz";
import { createContext, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { useParergon } from "../provider.js";
import { useMotion } from "../experience/index.js";
import { canvasPainter, frameFor, svgPainter, type ChartAdapter, type VizTheme } from "./painters.js";

export * from "@parergon/core/viz";
export { canvasPainter, easingOf, frameFor, svgPainter, type ChartAdapter, type ChartTransition, type PlotBounds, type VizTheme } from "./painters.js";

const useIsoLayout = typeof window === "undefined" ? useEffect : useLayoutEffect;

/* Highlighting by id, shared --------------------------------------------------------------- */

interface Highlight {
  readonly ids: readonly string[];
  readonly set: (ids: readonly string[]) => void;
}
const HighlightContext = createContext<Highlight | null>(null);

/** Charts, figures and prose inside share one highlight: point at a series anywhere, see it everywhere. */
export function VizGroup({ children }: { readonly children: ReactNode }) {
  const [ids, set] = useState<readonly string[]>([]);
  const value = useMemo(() => ({ ids, set }), [ids]);
  return <HighlightContext.Provider value={value}>{children}</HighlightContext.Provider>;
}

/** For a host's own figure or phrase: highlight these series while pointed at or focused. */
/** Give the returned props to a phrase, with `className="prg-viz-phrase"` for the built-in look. */
export function useVizHighlight(seriesIds: readonly string[]) {
  const group = useContext(HighlightContext);
  const key = seriesIds.join("\u0000");
  const on = useCallback(() => group?.set(key.split("\u0000")), [group, key]);
  const off = useCallback(() => group?.set([]), [group]);
  return { onPointerEnter: on, onPointerLeave: off, onFocus: on, onBlur: off, "data-highlighted": group ? group.ids.some((id) => seriesIds.includes(id)) || undefined : undefined };
}

/* The shell -------------------------------------------------------------------------------- */

export interface ParergonChartProps {
  readonly spec: ChartSpec;
  /** The rows, from the host. */
  readonly data: unknown;
  /** Which painter: by default SVG, and Canvas once a series is longer than SVG draws well. */
  readonly painter?: "auto" | "svg" | "canvas" | (() => ChartAdapter);
  readonly height?: number;
  readonly options?: NormalizeOptions;
  /** Brush-to-Ask: drag across the chart, or Shift with the arrow keys, then ask about that span. */
  readonly onAsk?: (ask: AskContext) => void;
  /** Send the span's first and last figures to the model as well as its shape. Default false. */
  readonly includeFigures?: boolean;
}

function themeOf(el: HTMLElement): VizTheme {
  const css = getComputedStyle(el);
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  return {
    series: [1, 2, 3, 4, 5, 6].map((n) => v(`--prg-s${n}`, ["#1d4f91", "#c2410c", "#0d9488", "#7c3aed", "#a16207", "#be185d"][n - 1]!)),
    text: v("--prg-text", "#16181d"),
    muted: v("--prg-muted", "#5a6270"),
    grid: v("--prg-track", "rgb(0 0 0 / 8%)"),
    surface: v("--prg-surface", "#ffffff"),
    font: css.fontFamily || "system-ui, sans-serif",
  };
}

const TABLE_ROWS = 500;

interface TableProps {
  readonly chart: NormalizedChart;
  /** The row the reader is on, shared with the chart. */
  readonly focus: number | null;
  readonly brush: { from: number; to: number } | null;
  readonly onPick: (i: number, extend: boolean) => void;
  readonly onKeyDown: (e: KeyboardEvent<HTMLDivElement>) => void;
}

/**
 * The same observations as the chart, one row each: the row the reader is on and the span they
 * picked are the same rows here, by datum id where the chart names them.
 */
function DataTable({ chart, focus, brush, onPick, onKeyDown }: TableProps) {
  const { columns, rows } = chart.table;
  const shown = rows.slice(0, TABLE_ROWS);
  const body = useRef<HTMLTableSectionElement>(null);
  // The reader's row is in view when the table appears and as they move; at once, never a scroll show.
  useIsoLayout(() => {
    if (focus === null) return;
    const row = body.current?.children[focus] as HTMLElement | undefined;
    row?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [focus]);
  const hidden = (focus !== null && focus >= TABLE_ROWS) || (brush !== null && brush.to >= TABLE_ROWS);
  return (
    <div className="prg-viz-table" tabIndex={0} role="region" aria-label={`${chart.title}, as a table. Arrow keys move between rows.`} onKeyDown={onKeyDown}>
      <table>
        <caption className="prg-sr">{chart.title}</caption>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col">
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody ref={body}>
          {shown.map((row, i) => (
            <tr
              key={chart.datums ? String(chart.datums[i]) : i}
              data-datum={chart.datums ? String(chart.datums[i]) : undefined}
              data-selected={brush && i >= brush.from && i <= brush.to ? "" : undefined}
              aria-current={i === focus ? "true" : undefined}
              // Shift picks a span of rows, as in a list; it does not start a text selection.
              onMouseDown={(e) => e.shiftKey && e.preventDefault()}
              onClick={(e) => onPick(i, e.shiftKey)}
            >
              <th scope="row">{row[0]}</th>
              {row.slice(1).map((v, k) => (
                <td key={k}>{formatValue(v as number | null, chart.series[k]!.semantic, chart.series[k]!.unit)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > TABLE_ROWS ? (
        <p className="prg-viz-note">
          Showing the first {TABLE_ROWS.toLocaleString("en-US")} of {rows.length.toLocaleString("en-US")} rows.{hidden ? " What you picked runs past them; it is kept." : ""}
        </p>
      ) : null}
    </div>
  );
}

export function ParergonChart({ spec, data, painter = "auto", height = 260, options, onAsk, includeFigures = false }: ParergonChartProps): ReactNode {
  const result = useMemo(() => normalizeChart(spec, data, options), [spec, data, options]);
  const [view, setView] = useState<"chart" | "table">("chart");
  const [focus, setFocus] = useState<number | null>(null);
  const [brush, setBrush] = useState<{ from: number; to: number } | null>(null);
  const drag = useRef<number | null>(null);
  const [local, setLocal] = useState<readonly string[]>([]);
  const group = useContext(HighlightContext);
  const highlight = group ? group.ids : local;
  const setHighlight = group ? group.set : setLocal;
  const host = useRef<HTMLDivElement>(null);
  const adapter = useRef<ChartAdapter | null>(null);
  const id = useId();
  const { theme, brandStyle, brandName, motion } = useParergon();
  const chart = result.ok ? result.chart : undefined;
  const total = chart ? chart.series.reduce((n, s) => n + s.points.length, 0) : 0;
  const make = typeof painter === "function" ? painter : painter === "canvas" || (painter === "auto" && total > 1500) ? canvasPainter : svgPainter;

  // The painter lives as long as the chart is shown and its kind does not change; data only updates it.
  useIsoLayout(() => {
    const el = host.current;
    if (!el || !chart || view !== "chart") return;
    const a = make();
    a.mount(el, chart, themeOf(el));
    adapter.current = a;
    // Before layout (or where there is none) a chart is drawn at a common width, then fitted.
    const fit = () => a.resize(el.clientWidth || 560, height);
    fit();
    const watch = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(fit);
    watch?.observe(el);
    return () => {
      watch?.disconnect();
      a.destroy();
      adapter.current = null;
    };
  }, [make, view, height, chart === undefined]);
  // A change of mark morphs (chart.morph): bars into a line and back. New values for the same mark may
  // move each mark to its new place (chart.update); numbers never count, and a stream of values is
  // drawn as it comes. The painter refuses either where identity or meaning would not hold.
  const morph = useMotion("chart.morph");
  const update = useMotion("chart.update");
  const shownMark = useRef(chart?.mark);
  useIsoLayout(() => {
    if (!chart || !host.current) return;
    const first = shownMark.current === undefined;
    const changed = !first && shownMark.current !== chart.mark;
    shownMark.current = chart.mark;
    const m = changed ? morph : update;
    const kind = m.recipe.primitive === "morph" ? (changed ? ("morph" as const) : ("move" as const)) : m.recipe.primitive === "crossfade" ? ("crossfade" as const) : undefined;
    const transition = !first && m.animate && kind ? { kind, durationMs: m.durationMs, easing: m.easing } : undefined;
    adapter.current?.update(chart, themeOf(host.current), transition);
  }, [chart]);
  useIsoLayout(() => adapter.current?.setHighlight(highlight), [highlight]);
  useIsoLayout(() => adapter.current?.setFocus(focus), [focus, view]);

  // New data keeps the rows the reader picked by their datum ids (core carryRows); rows that are gone
  // let go of the place or the span, never shift it onto a neighbour.
  const shownChart = useRef(chart);
  useIsoLayout(() => {
    const before = shownChart.current;
    shownChart.current = chart;
    if (!before || !chart || before === chart) return;
    const [f] = carryRows(before, chart, place.current === null ? [] : [place.current]);
    place.current = f ?? null;
    setFocus((v) => (v === null ? null : (carryRows(before, chart, [v])[0] ?? null)));
    setBrush((b) => {
      if (!b) return null;
      const [from, to] = carryRows(before, chart, [b.from, b.to]);
      return from === undefined || to === undefined || from > to ? null : { from, to };
    });
  }, [chart]);

  // The reader's place survives the switch between chart and table: the row last read in one is the
  // row they are on in the other. The new view fades in (chart.view); it never slides or grows.
  const place = useRef<number | null>(null);
  if (focus !== null) place.current = focus;
  const viewMotion = useMotion("chart.view");
  const viewBox = useRef<HTMLDivElement>(null);
  const shownView = useRef(view);
  useIsoLayout(() => {
    if (shownView.current === view) return;
    shownView.current = view;
    setFocus(place.current);
    const el = viewBox.current;
    if (!el || !viewMotion.animate || viewMotion.recipe.primitive === "none" || typeof el.animate !== "function") return;
    el.setAttribute("data-view-transition", "crossfade");
    const a = el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: viewMotion.durationMs, easing: viewMotion.easing });
    const done = () => el.removeAttribute("data-view-transition");
    a.onfinish = done;
    a.oncancel = done;
    return () => a.finish();
  }, [view]);

  // The chart carries the provider's theme and brand, and works without a provider too.
  const scope = (body: ReactNode) => (
    <div className="prg-message" data-parergon-theme={theme} data-parergon-brand={brandName} data-prg-motion={motion} style={brandStyle}>
      {body}
    </div>
  );
  if (!chart) {
    return scope(
      <div className="prg-viz" data-state="refused" role="note">
        {spec.title} could not be drawn: {result.ok ? "" : result.reason}.
      </div>,
    );
  }

  const n = chart.x.values.length;
  const at = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return adapter.current?.pixelToIndex(e.clientX - box.left, e.clientY - box.top) ?? null;
  };
  const span = (a: number, b: number) => setBrush(a === b ? null : { from: Math.min(a, b), to: Math.max(a, b) });
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const i = at(e);
    setFocus(i);
    if (drag.current !== null && i !== null) span(drag.current, i);
  };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (!onAsk || e.button !== 0) return;
    const i = at(e);
    if (i === null) return;
    // Captured, so a drag that leaves the plot still ends where the pointer lets go.
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = i;
    setBrush(null);
  };
  const up = () => {
    drag.current = null;
  };
  const pick = (i: number, extend: boolean) => {
    if (extend && onAsk && focus !== null) span(focus, i);
    else setBrush(null);
    setFocus(i);
  };
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (e.key === "Home" || e.key === "End") setFocus(e.key === "Home" ? 0 : n - 1);
    else if (step) {
      const from = focus ?? (step > 0 ? -1 : n);
      const next = Math.min(n - 1, Math.max(0, from + step));
      // Shift with an arrow stretches a span from where the reader was, as text selection does.
      if (e.shiftKey && onAsk && focus !== null) span(brush ? (brush.from === focus ? brush.to : brush.from) : focus, next);
      else if (!e.shiftKey) setBrush(null);
      setFocus(next);
    } else if (e.key === "Escape") {
      place.current = null;
      setFocus(null);
      setBrush(null);
    } else return;
    e.preventDefault();
  };
  const ask = () => {
    if (!brush || !onAsk) return;
    const first = chart.table.rows[brush.from]!;
    const last = chart.table.rows[brush.to]!;
    onAsk(
      askAbout(
        {
          sourceId: chart.id,
          title: chart.title,
          span: `${first[0]} to ${last[0]}`,
          rows: brush.to - brush.from + 1,
          fields: chart.series.map((s) => ({ id: s.id, label: s.label })),
          figures: chart.series.map((s, k) => ({ label: s.label, text: `${formatValue(first[k + 1] as number | null, s.semantic, s.unit)} to ${formatValue(last[k + 1] as number | null, s.semantic, s.unit)}` })),
        },
        { includeFigures },
      ),
    );
  };
  const row = focus !== null ? chart.table.rows[focus] : undefined;
  // Where the row lands, from the same geometry the painter used.
  const width = host.current?.clientWidth || 560;
  const geometry = placer(chart, frameFor(chart, width, height));
  const x = focus !== null ? Math.round(geometry.along(focus)) : 0;
  const band = brush ? { left: geometry.along(brush.from) - geometry.band / 2, right: geometry.along(brush.to) + geometry.band / 2 } : undefined;

  return scope(
    <figure className="prg-viz" aria-labelledby={`${id}-t`} data-view={view}>
      <figcaption className="prg-viz-head">
        <span id={`${id}-t`} className="prg-viz-title">
          {chart.title}
        </span>
        <span className="prg-viz-views" role="group" aria-label="Show as">
          {(["chart", "table"] as const).map((v) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>
              {v === "chart" ? "Chart" : "Table"}
            </button>
          ))}
        </span>
      </figcaption>
      {chart.series.length > 1 ? (
        <ul className="prg-viz-legend">
          {chart.series.map((s, k) => (
            <li key={s.id}>
              <button type="button" aria-pressed={highlight.includes(s.id)} onPointerEnter={() => setHighlight([s.id])} onPointerLeave={() => setHighlight([])} onFocus={() => setHighlight([s.id])} onBlur={() => setHighlight([])} style={{ "--prg-viz-key": `var(--prg-s${(k % 6) + 1})` } as never}>
                {s.label}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div ref={viewBox} className="prg-viz-view">
      {view === "table" ? (
        <DataTable chart={chart} focus={focus} brush={brush} onPick={pick} onKeyDown={keys} />
      ) : (
        <div
          ref={host}
          className="prg-viz-plot"
          style={{ height }}
          tabIndex={0}
          role="group"
          aria-roledescription="chart"
          aria-label={`${chart.title}. Arrow keys read it row by row${onAsk ? "; Shift with an arrow selects a span to ask about" : ""}; the table has every value.`}
          onPointerMove={move}
          onPointerDown={down}
          onPointerUp={up}
          onPointerCancel={up}
          onPointerLeave={() => drag.current === null && setFocus(null)}
          onKeyDown={keys}
          onBlur={() => setFocus(null)}
        >
          {band ? <div className="prg-viz-band" style={{ left: band.left, width: Math.max(2, band.right - band.left), top: frameFor(chart, width, height).plot.top, height: frameFor(chart, width, height).plot.height }} aria-hidden="true" /> : null}
          {row ? (
            <div className="prg-viz-tip" data-side={x > width / 2 ? "start" : "end"} style={{ "--at": `${x}px` } as never} role="status">
              <b>{row[0]}</b>
              {chart.series.map((s, k) => (
                <span key={s.id}>
                  <i style={{ background: `var(--prg-s${(k % 6) + 1})` }} aria-hidden="true" />
                  {chart.series.length > 1 ? <span>{s.label}</span> : null}
                  <span className="prg-viz-num">{formatValue(row[k + 1] as number | null, s.semantic, s.unit)}</span>
                </span>
              ))}
            </div>
          ) : null}
        </div>
      )}
      </div>
      {brush && onAsk ? (
        <div className="prg-viz-brush" aria-live="polite">
          <span>
            {chart.table.rows[brush.from]![0]} to {chart.table.rows[brush.to]![0]}
          </span>
          <span className="prg-viz-acts">
            <button type="button" className="prg-viz-clear" onClick={() => setBrush(null)}>
              Clear
            </button>
            <button type="button" className="prg-viz-ask" onClick={ask}>
              Ask about this span
            </button>
          </span>
        </div>
      ) : null}
      {chart.approximate && view === "chart" ? (
        <p className="prg-viz-note">
          The line is drawn from {chart.approximate.shown.toLocaleString("en-US")} of {chart.approximate.total.toLocaleString("en-US")} points, keeping its shape. The table has every row.
        </p>
      ) : null}
    </figure>,
  );
}
