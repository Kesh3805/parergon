import { afterNextRender, afterRenderEffect, ChangeDetectionStrategy, Component, computed, ElementRef, inject, Injector, input, linkedSignal, signal, untracked, viewChild } from "@angular/core";
import { PRG_CONFIG, PrgScope } from "@parergon/angular";
import { injectMotion } from "@parergon/angular/experience";
import { askAbout, type AskContext } from "@parergon/core/grid";
import { carryRows, formatValue, normalizeChart, placer, type ChartSpec, type NormalizedChart, type NormalizeOptions } from "@parergon/core/viz";
import { PRG_VIZ_HIGHLIGHT } from "./highlight.directive.js";
import { canvasPainter, frameFor, svgPainter, type ChartAdapter, type VizTheme } from "./painters.js";

const TABLE_ROWS = 500;
/** Before layout, or where there is none, a chart is drawn at a common width, then fitted. */
const WIDTH = 560;
/** From this many points on, thousands of SVG nodes would cost more than the picture is worth. */
const LONG = 1500;
const count = (n: number) => n.toLocaleString("en-US");
let charts = 0;

interface Span {
  readonly from: number;
  readonly to: number;
}

function themeOf(el: HTMLElement): VizTheme {
  const css = getComputedStyle(el);
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  return {
    series: ["#1d4f91", "#c2410c", "#0d9488", "#7c3aed", "#a16207", "#be185d"].map((c, i) => v(`--prg-s${i + 1}`, c)),
    text: v("--prg-text", "#16181d"),
    muted: v("--prg-muted", "#5a6270"),
    grid: v("--prg-track", "rgb(0 0 0 / 8%)"),
    surface: v("--prg-surface", "#ffffff"),
    font: css.fontFamily || "system-ui, sans-serif",
  };
}

/** Rows picked in one chart, in the next one of the same thing: by datum id, or let go, never moved onto a neighbour. */
type Carried<T> = { readonly source: NormalizedChart | undefined; readonly value: T } | undefined;
const carryOne = (chart: NormalizedChart | undefined, was: Carried<number | undefined>): number | undefined =>
  was?.value === undefined || !was.source || !chart ? was?.value : (carryRows(was.source, chart, [was.value])[0] ?? undefined);
function carrySpan(chart: NormalizedChart | undefined, was: Carried<Span | undefined>): Span | undefined {
  if (!was?.value || !was.source || !chart) return was?.value;
  const [from, to] = carryRows(was.source, chart, [was.value.from, was.value.to]);
  return from == null || to == null || from > to ? undefined : { from, to };
}

/**
 * A chart around any painter. This part owns everything a reader reads: the title, the legend, the
 * tooltip, the table and the note that says a line was thinned. A painter only paints. The row being
 * read and the span picked are the same in the chart and in its table.
 */
@Component({
  selector: "parergon-chart",
  hostDirectives: [PrgScope],
  host: { style: "display: block" },
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (chart(); as c) {
      <figure class="prg-viz" [attr.aria-labelledby]="uid" [attr.data-view]="view()">
        <figcaption class="prg-viz-head">
          <span [id]="uid" class="prg-viz-title">{{ c.title }}</span>
          <span class="prg-viz-views" role="group" aria-label="Show as">
            <button type="button" [attr.aria-pressed]="view() === 'chart'" (click)="show('chart')">Chart</button>
            <button type="button" [attr.aria-pressed]="view() === 'table'" (click)="show('table')">Table</button>
          </span>
        </figcaption>
        @if (c.series.length > 1) {
          <ul class="prg-viz-legend">
            @for (s of c.series; track s.id; let k = $index) {
              <li><button type="button" [attr.aria-pressed]="highlight().includes(s.id)" [style.--prg-viz-key]="colour(k)" (pointerenter)="highlight.set([s.id])" (pointerleave)="highlight.set([])" (focus)="highlight.set([s.id])" (blur)="highlight.set([])">{{ s.label }}</button></li>
            }
          </ul>
        }
        <div #body class="prg-viz-view">
          @if (view() === "table") {
            <div class="prg-viz-table" tabindex="0" role="region" [attr.aria-label]="c.title + ', as a table. Arrow keys move between rows.'" (keydown)="keys($event)">
              <table>
                <caption class="prg-sr">{{ c.title }}</caption>
                <thead>
                  <tr>@for (h of c.table.columns; track h.key) { <th scope="col">{{ h.label }}</th> }</tr>
                </thead>
                <tbody #rows>
                  @for (r of shown(); track r.key) {
                    <tr [attr.data-datum]="r.datum" [attr.data-selected]="within(r.i) ? '' : null" [attr.aria-current]="r.i === focus() ? 'true' : null" (mousedown)="$event.shiftKey && $event.preventDefault()" (click)="pick(r.i, $event.shiftKey)">
                      <th scope="row">{{ r.name }}</th>
                      @for (v of r.cells; track $index) { <td>{{ v }}</td> }
                    </tr>
                  }
                </tbody>
              </table>
              @if (c.table.rows.length > most) {
                <p class="prg-viz-note">Showing the first {{ count(most) }} of {{ count(c.table.rows.length) }} rows.{{ hidden() ? " What you picked runs past them; it is kept." : "" }}</p>
              }
            </div>
          } @else {
            <div
              #plot
              class="prg-viz-plot"
              [style.height.px]="height()"
              tabindex="0"
              role="group"
              aria-roledescription="chart"
              [attr.aria-label]="c.title + '. Arrow keys read it row by row' + (onAsk() ? '; Shift with an arrow selects a span to ask about' : '') + '; the table has every value.'"
              (pointermove)="move($event)"
              (pointerdown)="down($event)"
              (pointerup)="drag = undefined"
              (pointercancel)="drag = undefined"
              (pointerleave)="leave()"
              (keydown)="keys($event)"
              (blur)="focus.set(undefined)"
            >
              @if (band(); as b) { <div class="prg-viz-band" [style.left.px]="b.left" [style.width.px]="b.width" [style.top.px]="b.top" [style.height.px]="b.height" aria-hidden="true"></div> }
              @if (tip(); as t) {
                <div class="prg-viz-tip" [attr.data-side]="t.x > width() / 2 ? 'start' : 'end'" [style.--at]="t.x + 'px'" role="status">
                  <b>{{ t.name }}</b>
                  @for (v of t.cells; track $index; let k = $index) {
                    <span><i [style.background]="colour(k)" aria-hidden="true"></i>@if (c.series.length > 1) { <span>{{ c.series[k]!.label }}</span> }<span class="prg-viz-num">{{ v }}</span></span>
                  }
                </div>
              }
            </div>
          }
        </div>
        @if (onAsk() && brush(); as b) {
          <div class="prg-viz-brush" aria-live="polite">
            <span>{{ c.table.rows[b.from]![0] }} to {{ c.table.rows[b.to]![0] }}</span>
            <span class="prg-viz-acts">
              <button type="button" class="prg-viz-clear" (click)="brush.set(undefined)">Clear</button>
              <button type="button" class="prg-viz-ask" (click)="ask()">Ask about this span</button>
            </span>
          </div>
        }
        @if (view() === "chart" && c.approximate; as a) {
          <p class="prg-viz-note">The line is drawn from {{ count(a.shown) }} of {{ count(a.total) }} points, keeping its shape. The table has every row.</p>
        }
      </figure>
    } @else {
      <div class="prg-viz" data-state="refused" role="note">{{ spec().title }} could not be drawn: {{ refused() }}.</div>
    }
  `,
})
export class ParergonChart {
  readonly spec = input.required<ChartSpec>();
  /** The rows, from your app. */
  readonly data = input.required<unknown>();
  /** Which painter: by default SVG, and Canvas once a series is longer than SVG draws well. */
  readonly painter = input<"auto" | "svg" | "canvas" | (() => ChartAdapter)>("auto");
  readonly height = input(260);
  readonly options = input<NormalizeOptions>();
  /** Drag across the chart, or press Shift with the arrow keys, then ask about that span. Without it, there is nothing to ask with. */
  readonly onAsk = input<(ask: AskContext) => void>();
  /** Send the span's first and last figures to the model as well as its shape. */
  readonly includeFigures = input(false);

  protected readonly uid = `prg-viz-${++charts}`;
  protected readonly most = TABLE_ROWS;
  protected readonly count = count;
  protected readonly colour = (k: number) => `var(--prg-s${(k % 6) + 1})`;
  protected drag: number | undefined;
  private readonly injector = inject(Injector);
  private readonly morph = injectMotion("chart.morph");
  private readonly fresh = injectMotion("chart.update");
  private readonly swap = injectMotion("chart.view");
  private readonly body = viewChild<ElementRef<HTMLElement>>("body");
  private readonly plot = viewChild<ElementRef<HTMLElement>>("plot");
  private readonly rows = viewChild<ElementRef<HTMLElement>>("rows");
  private readonly settings = inject(PRG_CONFIG, { optional: true });
  protected readonly highlight = inject(PRG_VIZ_HIGHLIGHT, { optional: true }) ?? signal<readonly string[]>([]);

  private readonly result = computed(() => normalizeChart(this.spec(), this.data(), this.options()));
  protected readonly chart = computed(() => {
    const r = this.result();
    return r.ok ? r.chart : undefined;
  });
  protected readonly refused = computed(() => {
    const r = this.result();
    return r.ok ? "" : r.reason;
  });
  private readonly make = computed(() => {
    const painter = this.painter();
    if (typeof painter === "function") return painter;
    const long = (this.chart()?.series.reduce((n, s) => n + s.points.length, 0) ?? 0) > LONG;
    return painter === "canvas" || (painter === "auto" && long) ? canvasPainter : svgPainter;
  });

  protected readonly view = signal<"chart" | "table">("chart");
  /** The row being read. New data keeps it by its datum id, and lets go of one that is gone. */
  protected readonly focus = linkedSignal<NormalizedChart | undefined, number | undefined>({ source: this.chart, computation: carryOne });
  /** Where the reader was last, for when they come back from the other view. */
  private readonly place = linkedSignal<NormalizedChart | undefined, number | undefined>({ source: this.chart, computation: carryOne });
  protected readonly brush = linkedSignal<NormalizedChart | undefined, Span | undefined>({ source: this.chart, computation: carrySpan });

  protected readonly width = signal(WIDTH);
  private adapter: ChartAdapter | undefined;
  private mark: string | undefined;

  private readonly cellsOf = (chart: NormalizedChart, row: readonly unknown[]) => row.slice(1).map((v, k) => formatValue(v as number | null, chart.series[k]!.semantic, chart.series[k]!.unit));
  protected readonly shown = computed(() => {
    const c = this.chart();
    if (!c || this.view() !== "table") return [];
    return c.table.rows.slice(0, TABLE_ROWS).map((row, i) => {
      const datum = c.datums ? String(c.datums[i]) : undefined;
      return { i, key: datum ?? i, datum, name: row[0], cells: this.cellsOf(c, row) };
    });
  });
  protected readonly hidden = computed(() => (this.focus() ?? 0) >= TABLE_ROWS || (this.brush()?.to ?? 0) >= TABLE_ROWS);
  /** Where rows land, from the same geometry the painter uses. */
  private readonly geometry = computed(() => {
    const c = this.chart();
    if (!c) return undefined;
    const frame = frameFor(c, this.width(), this.height());
    return { frame, at: placer(c, frame) };
  });
  protected readonly tip = computed(() => {
    const [c, i, g] = [this.chart(), this.focus(), this.geometry()];
    const row = i === undefined ? undefined : c?.table.rows[i];
    return c && g && row ? { x: Math.round(g.at.along(i!)), name: row[0], cells: this.cellsOf(c, row) } : undefined;
  });
  protected readonly band = computed(() => {
    const [b, g] = [this.brush(), this.geometry()];
    if (!b || !g) return undefined;
    const [left, right] = [g.at.along(b.from) - g.at.band / 2, g.at.along(b.to) + g.at.band / 2];
    return { left, width: Math.max(2, right - left), top: g.frame.plot.top, height: g.frame.plot.height };
  });

  constructor() {
    // The painter lives as long as the chart is shown and its kind does not change; data only updates it.
    afterRenderEffect({
      mixedReadWrite: (cleanup) => {
        const el = this.plot()?.nativeElement;
        const [make, height] = [this.make(), this.height()];
        const chart = untracked(this.chart);
        if (!el || !chart) return;
        const painter = make();
        painter.mount(el, chart, themeOf(el));
        this.adapter = painter;
        const fit = () => {
          const width = el.clientWidth || WIDTH;
          painter.resize(width, height);
          this.width.set(width);
        };
        untracked(fit);
        painter.setHighlight(untracked(this.highlight));
        painter.setFocus(untracked(this.focus) ?? null);
        const watch = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(fit);
        watch?.observe(el);
        cleanup(() => {
          watch?.disconnect();
          painter.destroy();
          if (this.adapter === painter) this.adapter = undefined;
        });
      },
    });
    afterRenderEffect({
      mixedReadWrite: () => {
        const [chart, el] = [this.chart(), untracked(this.plot)?.nativeElement];
        const before = this.mark;
        this.mark = chart?.mark ?? before;
        if (!chart || !el) return;
        // A change of mark is chart.morph, new values for the same one chart.update. Numbers never count.
        const changed = before !== undefined && before !== chart.mark;
        const m = untracked(changed ? this.morph : this.fresh);
        const kind = m.recipe.primitive === "morph" ? (changed ? "morph" : "move") : m.recipe.primitive === "crossfade" ? "crossfade" : undefined;
        this.adapter?.update(chart, themeOf(el), before !== undefined && kind && m.animate && this.may() ? { kind, durationMs: m.durationMs, easing: m.easing } : undefined);
      },
    });
    afterRenderEffect({ mixedReadWrite: () => void this.adapter?.setHighlight(this.highlight()) });
    afterRenderEffect({
      mixedReadWrite: () => {
        const i = this.focus();
        this.adapter?.setFocus(i ?? null);
        // The reader's row is in view when the table appears and as they move; at once, never a scroll show.
        if (i !== undefined) this.rows()?.nativeElement.children[i]?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
      },
    });
  }

  protected show(view: "chart" | "table"): void {
    if (view === this.view()) return;
    this.view.set(view);
    this.focus.set(this.place());
    const m = this.swap();
    if (!m.animate || !this.may()) return;
    // The new view fades in where it is. It never slides or grows.
    afterNextRender(
      {
        write: () => {
          const el = this.body()?.nativeElement;
          if (typeof el?.animate !== "function") return;
          el.setAttribute("data-view-transition", "crossfade");
          const fade = el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: m.durationMs, easing: m.easing });
          fade.onfinish = fade.oncancel = () => el.removeAttribute("data-view-transition");
        },
      },
      { injector: this.injector },
    );
  }
  protected within(i: number): boolean {
    const b = this.brush();
    return b !== undefined && i >= b.from && i <= b.to;
  }

  private may(): boolean {
    return untracked(() => this.settings?.().motion) !== "none";
  }
  private read(i: number | undefined): void {
    this.focus.set(i);
    if (i !== undefined) this.place.set(i);
  }
  private span(a: number, b: number): void {
    this.brush.set(a === b ? undefined : { from: Math.min(a, b), to: Math.max(a, b) });
  }
  private at(e: PointerEvent): number | undefined {
    const box = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return this.adapter?.pixelToIndex(e.clientX - box.left, e.clientY - box.top) ?? undefined;
  }
  protected move(e: PointerEvent): void {
    const i = this.at(e);
    this.read(i);
    if (this.drag !== undefined && i !== undefined) this.span(this.drag, i);
  }
  protected down(e: PointerEvent): void {
    if (!this.onAsk() || e.button !== 0) return;
    const i = this.at(e);
    if (i === undefined) return;
    // Captured, so a drag that leaves the plot still ends where the pointer lets go.
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    this.drag = i;
    this.brush.set(undefined);
  }
  protected leave(): void {
    if (this.drag === undefined) this.focus.set(undefined);
  }
  protected pick(i: number, extend: boolean): void {
    const from = this.focus();
    if (extend && this.onAsk() && from !== undefined) this.span(from, i);
    else this.brush.set(undefined);
    this.read(i);
  }

  protected keys(e: KeyboardEvent): void {
    const n = this.chart()!.x.values.length;
    const [focus, brush] = [this.focus(), this.brush()];
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (e.key === "Home" || e.key === "End") this.read(e.key === "Home" ? 0 : n - 1);
    else if (step) {
      const next = Math.min(n - 1, Math.max(0, (focus ?? (step > 0 ? -1 : n)) + step));
      // Shift with an arrow stretches a span from where the reader was, as text selection does.
      if (e.shiftKey && this.onAsk() && focus !== undefined) this.span(brush ? (brush.from === focus ? brush.to : brush.from) : focus, next);
      else if (!e.shiftKey) this.brush.set(undefined);
      this.read(next);
    } else if (e.key === "Escape") {
      this.place.set(undefined);
      this.focus.set(undefined);
      this.brush.set(undefined);
    } else return;
    e.preventDefault();
  }

  protected ask(): void {
    const [c, b, ask] = [this.chart(), this.brush(), this.onAsk()];
    if (!c || !b || !ask) return;
    const [first, last] = [c.table.rows[b.from]!, c.table.rows[b.to]!];
    const [from, to] = [this.cellsOf(c, first), this.cellsOf(c, last)];
    ask(
      askAbout(
        {
          sourceId: c.id,
          title: c.title,
          span: `${first[0]} to ${last[0]}`,
          rows: b.to - b.from + 1,
          fields: c.series.map((s) => ({ id: s.id, label: s.label })),
          figures: c.series.map((s, k) => ({ label: s.label, text: `${from[k]} to ${to[k]}` })),
        },
        { includeFigures: this.includeFigures() },
      ),
    );
  }
}
