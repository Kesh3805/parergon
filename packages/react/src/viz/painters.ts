/**
 * Two painters behind one contract (ADR-040). Both take the same normalized chart and the same
 * geometry (`placer` in core), so a chart looks the same whichever draws it. SVG for ordinary charts;
 * Canvas for long series, where thousands of SVG nodes would cost more than the picture is worth.
 *
 * A painter only paints. Titles, the legend, the tooltip and the table are the shell's (index.tsx),
 * so they are text a screen reader can read and they never clip at a canvas edge.
 */
import { formatValue, morphPlan, placer, updatePlan, type Frame, type MorphPlan, type NormalizedChart } from "@parergon/core/viz";

export interface VizTheme {
  readonly series: readonly string[];
  readonly text: string;
  readonly muted: string;
  readonly grid: string;
  readonly surface: string;
  readonly font: string;
}

/** CSS pixels, from the top left of the element the painter was mounted in. */
export interface PlotBounds {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

export interface ChartAdapter {
  mount(host: HTMLElement, chart: NormalizedChart, theme: VizTheme): void;
  /**
   * New data or a new chart, drawn without throwing the painter away. With a transition, a painter
   * that can may move from the chart it showed to this one; one that cannot simply draws it.
   */
  update(chart: NormalizedChart, theme: VizTheme, transition?: ChartTransition): void;
  resize(width: number, height: number): void;
  /** Series ids to bring forward; the rest step back. Empty: none. */
  setHighlight(ids: readonly string[]): void;
  /** The row under the reader's pointer or keys, or none. */
  setFocus(index: number | null): void;
  getCapabilities(): { readonly name: string; readonly maxPoints: number };
  getPlotBounds(): PlotBounds;
  /** The row nearest a point in CSS pixels, or none outside the plot. */
  pixelToIndex(x: number, y: number): number | null;
  /** A picture of the plot at `scale` times its size, or nothing where the painter cannot. */
  export(scale: number): Promise<Blob | null>;
  destroy(): void;
}

/** How to go from one chart to the next. Chosen by the experience policy, never by a model. */
export interface ChartTransition {
  /**
   * morph: a change of mark, bars into a line (core `morphPlan`), otherwise a crossfade.
   * move: new values for the same chart, each mark to its new place (core `updatePlan`), otherwise
   * drawn at once. crossfade: the old picture gives way to the new.
   */
  readonly kind: "morph" | "move" | "crossfade";
  readonly durationMs: number;
  /** A CSS cubic-bezier() or "linear". */
  readonly easing: string;
}

/** A CSS cubic-bezier as a function of time, for transitions drawn frame by frame. */
export function easingOf(css: string): (t: number) => number {
  const m = /cubic-bezier\(([^)]+)\)/.exec(css);
  if (!m) return (t) => t;
  const [x1, y1, x2, y2] = m[1]!.split(",").map(Number) as [number, number, number, number];
  const at = (a: number, b: number, u: number) => 3 * a * u * (1 - u) ** 2 + 3 * b * u * u * (1 - u) + u ** 3;
  return (t) => {
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 20; i++) {
      const mid = (lo + hi) / 2;
      if (at(x1, x2, mid) < t) lo = mid;
      else hi = mid;
    }
    return at(y1, y2, (lo + hi) / 2);
  };
}

/** Room for the axes, worked out from the labels themselves. */
export function frameFor(chart: NormalizedChart, width: number, height: number): Frame {
  const tick = (v: number) => formatValue(v, chart.semantic, chart.unit, { compact: true });
  const longestTick = Math.max(...chart.domain.ticks.map((t) => tick(t).length));
  const longestLabel = Math.max(0, ...chart.x.labels.map((l) => Array.from(l).length));
  const horizontal = chart.orientation === "horizontal";
  const left = horizontal ? Math.min(width * 0.4, longestLabel * 7 + 14) : longestTick * 7 + 14;
  const bottom = 26;
  const top = 10;
  // Room for half the last label, which is centred on the plot's right edge.
  const last = chart.x.labels[chart.x.labels.length - 1] ?? "";
  const right = horizontal ? 14 : Math.max(14, Array.from(last).length * 3.6 + 4);
  return { width, height, plot: { left, top, width: Math.max(10, width - left - right), height: Math.max(10, height - top - bottom) } };
}

/** Which x labels to print so they never touch. */
function every(chart: NormalizedChart, room: number): number {
  const widest = Math.max(1, ...chart.x.labels.map((l) => Array.from(l).length)) * 7 + 12;
  return Math.max(1, Math.ceil((widest * chart.x.labels.length) / Math.max(1, room)));
}

interface State {
  host?: HTMLElement;
  chart?: NormalizedChart;
  theme?: VizTheme;
  width: number;
  height: number;
  highlight: readonly string[];
  focus: number | null;
}

function colourOf(theme: VizTheme, i: number) {
  return theme.series[i % theme.series.length]!;
}

interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  readonly r: number;
  /** Which way the bar stands from its baseline, for a reveal that grows it from there. */
  readonly grow?: "up" | "down" | "right" | "left";
}

const faded = (state: State, id: string) => state.highlight.length > 0 && !state.highlight.includes(id);

/* SVG ---------------------------------------------------------------------------------------- */

const NS = "http://www.w3.org/2000/svg";

export function svgPainter(): ChartAdapter {
  const state: State = { width: 0, height: 0, highlight: [], focus: null };
  let svg: SVGSVGElement | undefined;
  const el = <K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string | number>, parent: Element): SVGElementTagNameMap[K] => {
    const node = document.createElementNS(NS, name);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
    parent.appendChild(node);
    return node;
  };
  /** The grid, the tick labels and the x labels. */
  const axes = (chart: NormalizedChart, theme: VizTheme, at: ReturnType<typeof placer>, plot: Frame["plot"], parent: Element) => {
    const horizontal = chart.orientation === "horizontal";
    const grid = el("g", { class: "prg-viz-grid" }, parent);
    for (const t of chart.domain.ticks) {
      const v = at.value(t);
      if (horizontal) el("line", { x1: v, x2: v, y1: plot.top, y2: plot.top + plot.height, stroke: theme.grid }, grid);
      else el("line", { x1: plot.left, x2: plot.left + plot.width, y1: v, y2: v, stroke: theme.grid }, grid);
      const label = el("text", horizontal ? { x: v, y: plot.top + plot.height + 18, "text-anchor": "middle" } : { x: plot.left - 8, y: v + 4, "text-anchor": "end" }, grid);
      label.textContent = formatValue(t, chart.semantic, chart.unit, { compact: true });
    }
    const skip = every(chart, horizontal ? plot.height * 3 : plot.width);
    chart.x.labels.forEach((text, i) => {
      if (!horizontal && i % skip !== 0) return;
      const p = at.along(i);
      const label = el("text", horizontal ? { x: plot.left - 8, y: p + 4, "text-anchor": "end" } : { x: p, y: plot.top + plot.height + 18, "text-anchor": "middle" }, grid);
      label.textContent = text;
    });
    return grid;
  };
  /** Where each bar stands: by series and row. */
  const bars = (chart: NormalizedChart, at: ReturnType<typeof placer>) => {
    const horizontal = chart.orientation === "horizontal";
    const zero = at.value(Math.max(chart.domain.min, Math.min(0, chart.domain.max)));
    const n = chart.series.length;
    const w = Math.max(2, (at.band * 0.72) / n - 2);
    const out = new Map<string, Box>();
    chart.series.forEach((s, k) => {
      for (const p of s.points) {
        if (p.y === null) continue;
        const mid = at.along(p.i) - (at.band * 0.72) / 2 + (k + 0.5) * (w + 2);
        const v = at.value(p.y);
        const [a, b] = v < zero ? [v, zero] : [zero, v];
        const r = Math.min(4, w / 2, (b - a) / 2);
        out.set(`${s.id}\u0000${p.i}`, horizontal ? { x: a, y: mid - w / 2, w: Math.max(1, b - a), h: w, r, grow: v < zero ? "left" : "right" } : { x: mid - w / 2, y: a, w, h: Math.max(1, b - a), r, grow: v < zero ? "up" : "down" });
      }
    });
    return out;
  };
  const rect = (b: Box, fill: string, parent: Element, opacity = 1) => el("rect", { x: b.x, y: b.y, width: Math.max(0, b.w), height: Math.max(0, b.h), rx: Math.max(0, b.r), fill, ...(opacity < 1 ? { opacity } : {}), ...(b.grow ? { "data-grow": b.grow } : {}) }, parent);
  /** Bars, or lines and areas, for every series. */
  const marks = (chart: NormalizedChart, theme: VizTheme, at: ReturnType<typeof placer>, parent: Element, opacity = 1) => {
    const zero = at.value(Math.max(chart.domain.min, Math.min(0, chart.domain.max)));
    const boxes = chart.mark === "bar" ? bars(chart, at) : undefined;
    chart.series.forEach((s, k) => {
      const colour = colourOf(theme, k);
      const g = el("g", { "data-series": s.id, opacity: (faded(state, s.id) ? 0.25 : 1) * opacity }, parent);
      if (boxes) {
        for (const p of s.points) {
          const b = boxes.get(`${s.id}\u0000${p.i}`);
          if (b) rect(b, colour, g);
        }
        return;
      }
      // Lines break where the data does.
      let d = "";
      let open = false;
      for (const p of s.points) {
        if (p.y === null) {
          open = false;
          continue;
        }
        d += `${open ? "L" : "M"}${at.along(p.i).toFixed(1)},${at.value(p.y).toFixed(1)}`;
        open = true;
      }
      if (chart.mark === "area" && s.points.length > 1) {
        const first = s.points.find((p) => p.y !== null);
        const last = [...s.points].reverse().find((p) => p.y !== null);
        if (first && last) el("path", { d: `${d}L${at.along(last.i)},${zero}L${at.along(first.i)},${zero}Z`, fill: colour, opacity: 0.14 }, g);
      }
      el("path", { d, fill: "none", stroke: colour, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }, g);
    });
  };
  const begin = () => {
    if (!svg) return;
    svg.replaceChildren();
    svg.setAttribute("viewBox", `0 0 ${state.width} ${state.height}`);
    svg.setAttribute("width", String(state.width));
    svg.setAttribute("height", String(state.height));
  };
  const draw = () => {
    const { chart, theme } = state;
    if (!svg || !chart || !theme || state.width < 20) return;
    stopMotion();
    begin();
    const frame = frameFor(chart, state.width, state.height);
    const at = placer(chart, frame);
    const { plot } = frame;
    const horizontal = chart.orientation === "horizontal";
    axes(chart, theme, at, plot, svg);
    marks(chart, theme, at, svg);
    // The first picture may be revealed (chart.reveal, experience.css); after that it is simply there.
    if (svg.hasAttribute("data-first") && !firstTimer) firstTimer = setTimeout(() => svg?.removeAttribute("data-first"), 1200);
    if (state.focus !== null && state.focus < chart.x.values.length) {
      const f = el("g", { class: "prg-viz-focus" }, svg);
      const p = at.along(state.focus);
      if (chart.mark !== "bar") el("line", horizontal ? { x1: plot.left, x2: plot.left + plot.width, y1: p, y2: p, stroke: theme.muted } : { x1: p, x2: p, y1: plot.top, y2: plot.top + plot.height, stroke: theme.muted, "stroke-dasharray": "3 3" }, f);
      chart.series.forEach((_, k) => {
        const y = chart.table.rows[state.focus!]![k + 1];
        if (typeof y !== "number" || chart.mark === "bar") return;
        el("circle", { cx: p, cy: at.value(y), r: 4.5, fill: colourOf(theme, k), stroke: theme.surface, "stroke-width": 2 }, f);
      });
    }
  };

  /*
   * Transitions. A morph keeps observations (core morphPlan): a bar contracts to the point its value
   * has on the line, as the line appears; the reverse grows it back. The line is drawn whole at its own
   * positions with its own gaps, never through an interpolated path, and the axes switch at the
   * midpoint, never showing interpolated ticks. Any other change crossfades. Something new mid-motion
   * jumps to the chart already committed, then moves from there.
   */
  let raf = 0;
  let firstTimer: ReturnType<typeof setTimeout> | undefined;
  const stopMotion = () => {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    svg?.removeAttribute("data-transition");
  };
  const play = (paint: (e: number) => void, transition: ChartTransition, label: string) => {
    const ease = easingOf(transition.easing);
    let start: number | undefined;
    svg!.setAttribute("data-transition", label);
    paint(0);
    const tick = (now: number) => {
      start ??= now;
      const t = Math.min(1, (now - start) / Math.max(1, transition.durationMs));
      if (t >= 1) return draw();
      paint(ease(t));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  };
  /** New values, the same observations: each mark slides to its new place; numbers never count. */
  const move = (from: NormalizedChart, to: NormalizedChart, theme: VizTheme, transition: ChartTransition, plan: MorphPlan & { ok: true }) => {
    const fFrame = frameFor(from, state.width, state.height);
    const tFrame = frameFor(to, state.width, state.height);
    const fa = placer(from, fFrame);
    const ta = placer(to, tFrame);
    const sameAxes = from.domain.ticks.join() === to.domain.ticks.join() && fFrame.plot.left === tFrame.plot.left;
    const lerp = (a: number, b: number, e: number) => a + (b - a) * e;
    const fromOf = new Map(plan.keep.map((p) => [`${p.series}\u0000${p.to}`, p.from]));
    const fBox = to.mark === "bar" ? bars(from, fa) : undefined;
    const tBox = to.mark === "bar" ? bars(to, ta) : undefined;
    play((e) => {
      begin();
      if (sameAxes) axes(to, theme, ta, tFrame.plot, svg!);
      else if (e < 0.5) axes(from, theme, fa, fFrame.plot, svg!).setAttribute("opacity", String(1 - 2 * e));
      else axes(to, theme, ta, tFrame.plot, svg!).setAttribute("opacity", String(2 * e - 1));
      to.series.forEach((s, k) => {
        const colour = colourOf(theme, k);
        const g = el("g", { "data-series": s.id, opacity: faded(state, s.id) ? 0.25 : 1 }, svg!);
        if (tBox && fBox) {
          for (const p of s.points) {
            const b = tBox.get(`${s.id}\u0000${p.i}`);
            if (!b) continue;
            const i = fromOf.get(`${s.id}\u0000${p.i}`);
            const a = i === undefined ? undefined : fBox.get(`${s.id}\u0000${i}`);
            if (a) rect({ x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e), w: lerp(a.w, b.w, e), h: lerp(a.h, b.h, e), r: lerp(a.r, b.r, e) }, colour, g);
            else rect(b, colour, g, e);
          }
          for (const p of plan.leave) if (p.series === s.id) rect(fBox.get(`${s.id}\u0000${p.from}`)!, colour, g, 1 - e);
          return;
        }
        // A line keeps the topology of the chart it becomes: the same gaps, each vertex sliding.
        const fromSeries = from.series.find((f) => f.id === s.id)!;
        let d = "";
        let open = false;
        for (const p of s.points) {
          if (p.y === null) {
            open = false;
            continue;
          }
          const i = fromOf.get(`${s.id}\u0000${p.i}`)!;
          const y0 = fromSeries.points.find((q) => q.i === i)!.y!;
          d += `${open ? "L" : "M"}${lerp(fa.along(i), ta.along(p.i), e).toFixed(1)},${lerp(fa.value(y0), ta.value(p.y), e).toFixed(1)}`;
          open = true;
        }
        el("path", { d, fill: "none", stroke: colour, "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }, g);
      });
    }, transition, "move");
  };
  let lastChange = -Infinity;
  const transit = (from: NormalizedChart, to: NormalizedChart, theme: VizTheme, transition: ChartTransition) => {
    if (transition.kind === "move") {
      // Values arriving as a stream are drawn as they are: a moving mark would read as a trend.
      const now = typeof performance === "undefined" ? Date.now() : performance.now();
      const streaming = now - lastChange < transition.durationMs * 2;
      lastChange = now;
      const plan = updatePlan(from, to);
      // Lines move only when the same observations are drawn; a gap that opens or closes is drawn at once.
      const lineChanged = plan.ok && to.mark !== "bar" && (plan.enter.length > 0 || plan.leave.length > 0);
      if (streaming || !plan.ok || lineChanged || to.mark === "area") return draw();
      return move(from, to, theme, transition, plan);
    }
    const plan = transition.kind === "morph" ? morphPlan(from, to) : undefined;
    const fa = placer(from, frameFor(from, state.width, state.height));
    const ta = placer(to, frameFor(to, state.width, state.height));
    const fPlot = frameFor(from, state.width, state.height).plot;
    const tPlot = frameFor(to, state.width, state.height).plot;
    if (!plan?.ok) {
      play((e) => {
        begin();
        axes(from, theme, fa, fPlot, svg!).setAttribute("opacity", String(1 - e));
        marks(from, theme, fa, svg!, 1 - e);
        axes(to, theme, ta, tPlot, svg!).setAttribute("opacity", String(e));
        marks(to, theme, ta, svg!, e);
      }, transition, plan ? `crossfade:${plan.code}` : "crossfade");
      return;
    }
    const toBars = to.mark === "bar";
    const barChart = toBars ? to : from;
    const box = bars(barChart, toBars ? ta : fa);
    const vertex = (c: NormalizedChart, a: ReturnType<typeof placer>, series: string, i: number): Box => {
      const y = c.series.find((s) => s.id === series)!.points.find((p) => p.i === i)!.y!;
      return { x: a.along(i), y: a.value(y), w: 0, h: 0, r: 0 };
    };
    const colour = colourOf(theme, 0);
    play((e) => {
      begin();
      // The axes switch at the midpoint: one scale on screen at a time.
      if (e < 0.5) axes(from, theme, fa, fPlot, svg!).setAttribute("opacity", String(1 - 2 * e));
      else axes(to, theme, ta, tPlot, svg!).setAttribute("opacity", String(2 * e - 1));
      // The line is there while the bars are points, and gone while they are bars.
      const line = toBars ? from : to;
      const lineOpacity = toBars ? Math.max(0, 1 - 2 * e) : Math.max(0, 2 * e - 1);
      if (lineOpacity > 0) marks(line, theme, toBars ? fa : ta, svg!, lineOpacity);
      const g = el("g", { "data-series": barChart.series[0]!.id, opacity: faded(state, barChart.series[0]!.id) ? 0.25 : 1 }, svg!);
      for (const p of plan.keep) {
        const a = toBars ? vertex(from, fa, p.series, p.from) : box.get(`${p.series}\u0000${p.from}`)!;
        const b = toBars ? box.get(`${p.series}\u0000${p.to}`)! : vertex(to, ta, p.series, p.to);
        rect({ x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e, w: a.w + (b.w - a.w) * e, h: a.h + (b.h - a.h) * e, r: a.r + (b.r - a.r) * e }, colour, g);
      }
      // Observations only one chart has fade where they stand.
      if (toBars) for (const p of plan.enter) rect(box.get(`${p.series}\u0000${p.to}`)!, colour, g, e);
      else for (const p of plan.leave) rect(box.get(`${p.series}\u0000${p.from}`)!, colour, g, 1 - e);
    }, transition, "morph");
  };
  const self: ChartAdapter = {
    mount(host, chart, theme) {
      svg = document.createElementNS(NS, "svg");
      svg.setAttribute("aria-hidden", "true");
      svg.setAttribute("class", "prg-viz-svg");
      svg.setAttribute("data-first", "");
      host.appendChild(svg);
      Object.assign(state, { host, chart, theme });
      draw();
    },
    update(chart, theme, transition) {
      const from = state.chart;
      Object.assign(state, { chart, theme });
      // Whatever was moving ends now, at the chart already committed; then the next one moves from it.
      if (!transition || !from || from === chart || !svg || state.width < 20 || typeof requestAnimationFrame !== "function") return draw();
      stopMotion();
      transit(from, chart, theme, transition);
    },
    resize(width, height) {
      Object.assign(state, { width, height });
      draw();
    },
    setHighlight(ids) {
      state.highlight = ids;
      draw();
    },
    setFocus(index) {
      if (index === state.focus) return;
      state.focus = index;
      if (!raf) draw();
    },
    getCapabilities: () => ({ name: "svg", maxPoints: 1500 }),
    getPlotBounds: () => (state.chart ? frameFor(state.chart, state.width, state.height).plot : { left: 0, top: 0, width: 0, height: 0 }),
    pixelToIndex(x, y) {
      if (!state.chart) return null;
      const at = placer(state.chart, frameFor(state.chart, state.width, state.height));
      return at.nearest(state.chart.orientation === "horizontal" ? y : x);
    },
    async export(scale) {
      if (!svg) return null;
      return new Blob([new XMLSerializer().serializeToString(svg).replace("<svg", `<svg data-scale="${scale}"`)], { type: "image/svg+xml" });
    },
    destroy() {
      stopMotion();
      clearTimeout(firstTimer);
      svg?.remove();
      svg = undefined;
    },
  };
  return self;
}

/* Canvas ------------------------------------------------------------------------------------- */

export function canvasPainter(): ChartAdapter {
  const state: State = { width: 0, height: 0, highlight: [], focus: null };
  let canvas: HTMLCanvasElement | undefined;
  let frameRequest = 0;
  const paint = (target: HTMLCanvasElement, scale: number) => {
    const { chart, theme } = state;
    const ctx = target.getContext("2d");
    if (!ctx || !chart || !theme || state.width < 20) return;
    target.width = Math.round(state.width * scale);
    target.height = Math.round(state.height * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, state.width, state.height);
    const frame = frameFor(chart, state.width, state.height);
    const at = placer(chart, frame);
    const { plot } = frame;
    ctx.font = `12px ${theme.font}`;
    ctx.lineWidth = 1;
    ctx.strokeStyle = theme.grid;
    ctx.fillStyle = theme.muted;
    ctx.textAlign = "right";
    for (const t of chart.domain.ticks) {
      const v = Math.round(at.value(t)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(plot.left, v);
      ctx.lineTo(plot.left + plot.width, v);
      ctx.stroke();
      ctx.fillText(formatValue(t, chart.semantic, chart.unit, { compact: true }), plot.left - 8, v + 4);
    }
    ctx.textAlign = "center";
    const skip = every(chart, plot.width);
    chart.x.labels.forEach((text, i) => i % skip === 0 && ctx.fillText(text, at.along(i), plot.top + plot.height + 18));
    const zero = at.value(Math.max(chart.domain.min, Math.min(0, chart.domain.max)));
    chart.series.forEach((s, k) => {
      ctx.globalAlpha = faded(state, s.id) ? 0.25 : 1;
      ctx.strokeStyle = ctx.fillStyle = colourOf(theme, k);
      ctx.lineWidth = 2;
      ctx.lineJoin = ctx.lineCap = "round";
      ctx.beginPath();
      let open = false;
      for (const p of s.points) {
        if (p.y === null) {
          open = false;
          continue;
        }
        const x = at.along(p.i);
        const y = at.value(p.y);
        if (open) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
        open = true;
      }
      ctx.stroke();
      if (chart.mark === "area") {
        ctx.globalAlpha *= 0.14;
        ctx.lineTo(at.along(s.points[s.points.length - 1]!.i), zero);
        ctx.lineTo(at.along(s.points[0]!.i), zero);
        ctx.fill();
      }
    });
    ctx.globalAlpha = 1;
    if (state.focus !== null && state.focus < chart.x.values.length) {
      const x = at.along(state.focus);
      ctx.setLineDash([3, 3]);
      ctx.strokeStyle = theme.muted;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, plot.top);
      ctx.lineTo(x, plot.top + plot.height);
      ctx.stroke();
      ctx.setLineDash([]);
      chart.series.forEach((_, k) => {
        const y = chart.table.rows[state.focus!]![k + 1];
        if (typeof y !== "number") return;
        ctx.beginPath();
        ctx.arc(x, at.value(y), 4.5, 0, Math.PI * 2);
        ctx.fillStyle = colourOf(theme, k);
        ctx.strokeStyle = theme.surface;
        ctx.lineWidth = 2;
        ctx.fill();
        ctx.stroke();
      });
    }
  };
  // One paint per frame, however many changes arrive in it.
  const draw = () => {
    if (frameRequest || !canvas) return;
    frameRequest = requestAnimationFrame(() => {
      frameRequest = 0;
      if (canvas) paint(canvas, Math.min(2, globalThis.devicePixelRatio || 1));
    });
  };
  return {
    mount(host, chart, theme) {
      canvas = document.createElement("canvas");
      canvas.setAttribute("aria-hidden", "true");
      canvas.className = "prg-viz-canvas";
      host.appendChild(canvas);
      Object.assign(state, { host, chart, theme });
      draw();
    },
    update(chart, theme) {
      Object.assign(state, { chart, theme });
      draw();
    },
    resize(width, height) {
      Object.assign(state, { width, height });
      if (canvas) Object.assign(canvas.style, { width: `${width}px`, height: `${height}px` });
      draw();
    },
    setHighlight(ids) {
      state.highlight = ids;
      draw();
    },
    setFocus(index) {
      if (index === state.focus) return;
      state.focus = index;
      draw();
    },
    getCapabilities: () => ({ name: "canvas", maxPoints: 4000 }),
    getPlotBounds: () => (state.chart ? frameFor(state.chart, state.width, state.height).plot : { left: 0, top: 0, width: 0, height: 0 }),
    pixelToIndex(x) {
      if (!state.chart) return null;
      return placer(state.chart, frameFor(state.chart, state.width, state.height)).nearest(x);
    },
    export(scale) {
      const out = document.createElement("canvas");
      paint(out, scale);
      return new Promise((resolve) => (out.toBlob ? out.toBlob((b) => resolve(b), "image/png") : resolve(null)));
    },
    destroy() {
      cancelAnimationFrame(frameRequest);
      frameRequest = 0;
      canvas?.remove();
      canvas = undefined;
    },
  };
}
