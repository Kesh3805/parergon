import { NgTemplateOutlet } from "@angular/common";
import { afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, input, output, signal, viewChild } from "@angular/core";
import { barChart, barRange, CHART_WIDTH, donutChart, lineChart, lineRange, rowsOf, scaleTicks, sparkline, type ChartShape, type ChartTable } from "@parergon/core/catalog";
import { isSliding } from "./motion.js";
import { choiceOf, PrgPicks } from "./picks.component.js";
import { ICONS } from "./view.js";

/** The data behind a chart, or a table that stands for it, saying why. */
@Component({
  selector: "div[prgChartTable]",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "prg-scroll", tabindex: "0", role: "region", "[attr.aria-label]": "table().caption" },
  template: `
    @let t = table();
      <table class="prg-table">
        <caption><span>{{ t.caption }}</span></caption>
        <thead><tr>@for (h of t.head; track h.key) { <th scope="col" [attr.data-align]="h.end ? 'end' : null">{{ h.text }}</th> }</tr></thead>
        <tbody>
          @for (r of t.rows; track $index; let i = $index) {
            <tr>
              @for (cell of r; track $index; let j = $index) {
                @if (j === 0) { <th scope="row">{{ cell }}</th> } @else { <td [attr.data-numeric]="t.numeric[i]![j] || null">{{ cell }}</td> }
              }
            </tr>
          }
        </tbody>
      </table>
      @if (t.why) { <p class="prg-table-why">A table, because {{ t.why }}.</p> }
  `,
})
export class PrgChartTable {
  readonly table = input.required<ChartTable>();
}

/**
 * A line, bar or donut chart from the geometry in `@parergon/core/catalog`, drawn at the width it is
 * given and redrawn when that changes. Pointing at it reads the values out where a legend would be,
 * so no tooltip covers the plot. When a chart would mislead, the table stands in its place. With a
 * `selectKey`, its marks and legend names choose in the shared selection, as a table's rows do.
 */
@Component({
  selector: "figure[prgChart]",
  imports: [NgTemplateOutlet, PrgChartTable, PrgPicks],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "prg-chart", "[attr.data-parts]": "drawn()?.parts ? '' : null", "[attr.data-picking]": "(drawn() && picking()) || null", "[attr.aria-labelledby]": "drawn() ? uid() + '-t' : null" },
  template: `
    <ng-template #named let-text let-i="i">@if (choice().can[i]) {<button type="button" class="prg-pick" [attr.aria-pressed]="on(i)" (click)="choose(i)">{{ text }}</button>} @else {{{ text }}}</ng-template>
    @let c = shape();
    @if (c.kind === "table") {
      <div prgChartTable [table]="c.table"></div>
    } @else {
        <figcaption class="prg-chart-title" [id]="uid() + '-t'">{{ c.title }}</figcaption>
        @if (c.readout && !c.readout.labelled) {
          @let i = shownAt() ?? c.readout.at.length - 1;
          @let items = c.readout.items[i]!;
          @let many = items.length > 1;
          <div class="prg-read" [attr.data-headline]="(c.rest === 'latest' && !many) || null" [attr.data-many]="many || null" [attr.data-quiet]="(c.rest === 'hover' && shownAt() === undefined) || null">
            <ul class="prg-legend" [attr.aria-label]="many ? 'Legend' : 'Value'">
              @for (item of items; track item.series) {
                <li [attr.data-picked]="(c.rest === 'latest' && on(item.series)) || null">
                  @if (many) { <span class="prg-swatch" [attr.data-series]="item.series" aria-hidden="true"></span><span>@if (c.rest === "latest") {<ng-container [ngTemplateOutlet]="named" [ngTemplateOutletContext]="{ $implicit: item.name, i: item.series }" />} @else {{{ item.name }}}</span> }
                  <span class="prg-legend-value">{{ item.text }}</span>
                </li>
              }
            </ul>
            <span class="prg-read-at">{{ c.readout.at[i] }}</span>
            @if (c.readout.far) { <span class="prg-read-far">{{ c.readout.far }}</span> }
          </div>
        }
        <div class="prg-chart-main">
          <div #plot class="prg-plot">
            <svg #svg [attr.viewBox]="'0 0 ' + width() + ' ' + c.height" role="img" [attr.aria-label]="c.summary" [attr.data-pointed]="shownAt() === undefined ? null : ''" [attr.data-steady]="steady() ? '' : null" (pointermove)="point($event)" (pointerdown)="point($event)" (mouseleave)="active.set(undefined)">
              @if (shownAt() !== undefined && c.readout) { <line class="prg-cursor" x1="0" x2="0" y1="4" [attr.y2]="c.readout.bottom" [style.transform]="'translateX(' + c.readout.xs[shownAt()!] + 'px)'" /> }
              @if (c.axis; as a) {
                <g class="prg-axes" aria-hidden="true">
                  @for (t of a.ticks; track t.y) {
                    <g class="prg-tick" [style.transform]="'translateY(' + t.y + 'px)'">
                      <line [attr.x1]="a.left" [attr.x2]="a.right" y1="0" y2="0" class="prg-gridline" [attr.data-base]="t.base || null" />
                      @if (t.text !== undefined) { <text [attr.x]="a.left - 8" y="0" text-anchor="end" dominant-baseline="middle">{{ t.text }}</text> }
                    </g>
                  }
                  @for (l of a.labels; track l.key) {
                    <text class="prg-tick" [style.transform]="'translateX(' + l.x + 'px)'" x="0" [attr.y]="a.labelY" [attr.text-anchor]="l.anchor">{{ l.text }}</text>
                  }
                </g>
              }
              @for (line of c.lines ?? []; track line.series) {
                <g class="prg-line" [attr.data-picked]="on(line.series) || null">
                  <path [attr.d]="line.d" class="prg-series" [attr.data-series]="line.series" fill="none" />
                  @for (d of line.dots; track d.key) { <circle class="prg-dot" [attr.data-series]="line.series" [attr.cx]="d.x" [attr.cy]="d.y" /> }
                </g>
              }
              @for (b of c.bars ?? []; track b.key) {
                <rect class="prg-bar" [attr.x]="b.x" [attr.y]="b.y" [attr.width]="b.width" [attr.height]="b.height" [attr.data-series]="b.series" [attr.data-on]="b.index === shownAt() || null" [attr.data-picked]="on(b.index) || null" [attr.data-negative]="b.negative || null" [style.--prg-at]="b.at" />
              }
              @for (l of c.barLabels ?? []; track $index) {
                <text class="prg-bar-label" [attr.data-none]="l.none || null" [style.transform]="'translate(' + l.x + 'px, ' + l.y + 'px)'" text-anchor="middle" aria-hidden="true">{{ l.text }}</text>
              }
              @if (c.slices) {
                <g class="prg-ring">@for (s of c.slices; track s.series) { <path [attr.d]="s.d" class="prg-slice" [attr.data-series]="s.series" [attr.data-picked]="on(s.series) || null" /> }</g>
              }
              @if (c.total; as t) {
                <text [attr.x]="t.x" [attr.y]="t.y" text-anchor="middle" dominant-baseline="middle" class="prg-donut-total" [attr.font-size]="t.size" aria-hidden="true">{{ t.text }}</text>
              }
              @if (shownAt() !== undefined && c.readout) {
                @for (item of c.readout.items[shownAt()!]!; track item.series) {
                  @if (item.y !== undefined) { <circle class="prg-dot" [attr.data-series]="item.series" [attr.cx]="c.readout.xs[shownAt()!]" [attr.cy]="item.y" r="4" /> }
                }
              }
            </svg>
            @if (selectKey()) {<prg-picks [choice]="choice()" [title]="c.title" [line]="c.rest === 'latest'" [svg]="svg" [width]="width()" [height]="c.height" [readout]="c.readout" (choose)="choose($event)" (point)="active.set($event)" />}
          </div>
          @if (c.parts) {
            <ul class="prg-parts" aria-label="Legend">
              @for (p of c.parts; track $index; let i = $index) {
                <li [attr.data-picked]="on(i) || null"><span class="prg-swatch" [attr.data-series]="i" aria-hidden="true"></span><span class="prg-part-name"><ng-container [ngTemplateOutlet]="named" [ngTemplateOutletContext]="{ $implicit: p.name, i }" /></span><span class="prg-part-value">{{ p.value }}</span><span class="prg-legend-value">{{ p.share }}</span></li>
              }
            </ul>
          }
        </div>
        <details class="prg-chart-data">
          <summary>
            <svg class="prg-icon" data-icon="table" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path [attr.d]="icons.table" /></svg>
            <span><span class="prg-sr">Show </span>data<span class="prg-sr"> table</span></span>
          </summary>
          <div prgChartTable [table]="c.table"></div>
        </details>
    }
  `,
})
export class PrgChart {
  readonly type = input.required<"LineChart" | "BarChart" | "DonutChart">();
  readonly props = input.required<Record<string, unknown>>();
  readonly uid = input.required<string>();
  /** What a shared selection has picked: the chart marks what matches. */
  readonly picked = input<string | undefined>(undefined);
  /** The state key the selection lives under. Without one, the chart has nothing to press. */
  readonly selectKey = input<string>();
  /** The name of the mark chosen, or null when the one chosen is let go. */
  readonly pick = output<string | null>();

  protected readonly icons = ICONS;
  protected readonly width = signal(CHART_WIDTH);
  protected readonly active = signal<number | undefined>(undefined);
  /** New data glides to its place; a new size does not, so a chart never trails a resizing window. */
  protected readonly steady = signal(false);
  private readonly plot = viewChild<ElementRef<HTMLElement>>("plot");

  /** The scale on show. It holds still while a slider is held, and settles when it is let go. */
  private ticks: readonly number[] | undefined;
  private readonly settled = signal(0);

  protected readonly shape = computed<ChartShape>(() => {
    this.settled();
    const p = this.props() as never;
    const w = this.width();
    const type = this.type();
    if (type === "DonutChart") return donutChart(p, w);
    this.ticks = scaleTicks(type === "LineChart" ? lineRange(p) : barRange(p), isSliding() ? this.ticks : undefined);
    return type === "LineChart" ? lineChart(p, w, this.ticks) : barChart(p, w, this.ticks);
  });
  /** The chart, unless a table stands in its place. */
  protected readonly drawn = computed(() => {
    const c = this.shape();
    return c.kind === "table" ? undefined : c;
  });
  /** The data can shrink under a resting pointer. */
  protected readonly shownAt = computed(() => {
    const [at, c] = [this.active(), this.shape()];
    return at === undefined || c.kind === "table" || !c.readout ? undefined : Math.min(at, c.readout.xs.length - 1);
  });

  /** The marks by the value that names each: a line's field, a bar's or a slice's row. */
  protected readonly choice = computed(() => {
    const p = this.props();
    const field = this.type() === "BarChart" ? p["x"] : p["label"];
    const names = this.type() === "LineChart" ? (Array.isArray(p["y"]) ? (p["y"] as unknown[]) : []) : rowsOf(p["data"]).map((r) => (typeof field === "string" ? r[field] : undefined));
    return choiceOf(this.selectKey(), names, this.picked());
  });
  protected readonly picking = computed(() => this.choice().picked !== undefined && this.choice().ids.includes(this.choice().picked!));
  protected on(i: number): boolean {
    const { ids, picked } = this.choice();
    return picked !== undefined && ids[i] === picked;
  }
  protected choose(i: number): void {
    this.pick.emit(this.on(i) ? null : this.choice().ids[i]!);
  }

  constructor() {
    const destroy = inject(DestroyRef);
    effect((cleanup) => {
      this.shape();
      if (!isSliding()) return;
      const rest = () => this.settled.update((n) => n + 1);
      addEventListener("pointerup", rest);
      addEventListener("pointercancel", rest);
      cleanup(() => {
        removeEventListener("pointerup", rest);
        removeEventListener("pointercancel", rest);
      });
    });
    afterNextRender(() => {
      const el = this.plot()?.nativeElement;
      if (!el) return;
      let frame = 0;
      const measure = () => {
        if (el.clientWidth <= 0) return;
        const w = Math.round(el.clientWidth);
        if (w === this.width()) return;
        this.steady.set(false);
        this.width.set(w);
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => (frame = requestAnimationFrame(() => this.steady.set(true))));
      };
      measure();
      frame = requestAnimationFrame(() => (frame = requestAnimationFrame(() => this.steady.set(true))));
      if (typeof ResizeObserver === "undefined") return;
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      destroy.onDestroy(() => {
        observer.disconnect();
        cancelAnimationFrame(frame);
      });
    });
  }

  protected point(e: PointerEvent): void {
    const c = this.shape();
    if (c.kind === "table" || !c.readout) return;
    const box = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
    if (box.width <= 0) return;
    const x = ((e.clientX - box.left) / box.width) * this.width();
    const far = c.readout.xs.map((v) => Math.abs(v - x));
    this.active.set(far.indexOf(Math.min(...far)));
  }
}

/** A trend in a line of text: the label, a small line and the latest value. */
@Component({
  selector: "span[prgSparkline]",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "prg-sparkline" },
  template: `
    @let s = shape();
    @if (s.d) {
      <span class="prg-sparkline-label">{{ s.label }}</span>
      <svg viewBox="0 0 104 24" width="104" height="24" role="img" [attr.aria-label]="s.said"><path [attr.d]="s.d" class="prg-series" data-series="0" fill="none" /><circle class="prg-dot" data-series="0" cx="100" [attr.cy]="s.end" r="2.5" /></svg>
      <span class="prg-sparkline-value">{{ s.value }}</span>
    } @else {
      {{ s.text }}
    }
  `,
})
export class PrgSparkline {
  readonly props = input.required<Record<string, unknown>>();
  protected readonly shape = computed(() => sparkline(this.props() as never));
}
