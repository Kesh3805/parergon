/**
 * Two painters behind one contract (ADR-040). Both take the same normalized chart and the same
 * geometry (`placer` in core), so a chart looks the same whichever draws it. SVG for ordinary charts;
 * Canvas for long series, where thousands of SVG nodes would cost more than the picture is worth.
 *
 * A painter only paints. Titles, the legend, the tooltip and the table are the shell's (index.tsx),
 * so they are text a screen reader can read and they never clip at a canvas edge.
 */
import { formatValue, placer, type Frame, type NormalizedChart } from "@parergon/core/viz";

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
  /** New data or a new chart, drawn without throwing the painter away. */
  update(chart: NormalizedChart, theme: VizTheme): void;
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
  const draw = () => {
    const { chart, theme } = state;
    if (!svg || !chart || !theme || state.width < 20) return;
    svg.replaceChildren();
    svg.setAttribute("viewBox", `0 0 ${state.width} ${state.height}`);
    svg.setAttribute("width", String(state.width));
    svg.setAttribute("height", String(state.height));
    const frame = frameFor(chart, state.width, state.height);
    const at = placer(chart, frame);
    const { plot } = frame;
    const horizontal = chart.orientation === "horizontal";
    const grid = el("g", { class: "prg-viz-grid" }, svg);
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
    const zero = at.value(Math.max(chart.domain.min, Math.min(0, chart.domain.max)));
    chart.series.forEach((s, k) => {
      const colour = colourOf(theme, k);
      const g = el("g", { "data-series": s.id, opacity: faded(state, s.id) ? 0.25 : 1 }, svg!);
      if (chart.mark === "bar") {
        const n = chart.series.length;
        const w = Math.max(2, (at.band * 0.72) / n - 2);
        for (const p of s.points) {
          if (p.y === null) continue;
          const mid = at.along(p.i) - (at.band * 0.72) / 2 + (k + 0.5) * (w + 2);
          const v = at.value(p.y);
          const [a, b] = v < zero ? [v, zero] : [zero, v];
          const r = Math.min(4, w / 2, (b - a) / 2);
          el("rect", horizontal ? { x: a, y: mid - w / 2, width: Math.max(1, b - a), height: w, rx: r, fill: colour } : { x: mid - w / 2, y: a, width: w, height: Math.max(1, b - a), rx: r, fill: colour }, g);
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
  const self: ChartAdapter = {
    mount(host, chart, theme) {
      svg = document.createElementNS(NS, "svg");
      svg.setAttribute("aria-hidden", "true");
      svg.setAttribute("class", "prg-viz-svg");
      host.appendChild(svg);
      Object.assign(state, { host, chart, theme });
      draw();
    },
    update(chart, theme) {
      Object.assign(state, { chart, theme });
      draw();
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
      draw();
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
