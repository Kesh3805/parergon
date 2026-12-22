/** Ranking, Gauge, Steps and Tabs: the parts of the catalog that show change, or a choice of view. */
import { NgTemplateOutlet } from "@angular/common";
import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, input, signal, viewChild, viewChildren, type TemplateRef } from "@angular/core";
import type { Frame, FrameNode } from "@parergon/core";
import { chartTable, formatCell, formatLabel, formatNumber, maxOf, noRows, rowsOf, STATE_LABEL } from "@parergon/core/catalog";
import { PrgChartTable } from "./chart.component.js";
import { isPlain } from "./controls.component.js";
import { pillSlide, PrgFigure, reorder } from "./motion.js";
import { PRG_LOCAL_STATE } from "./state.js";
import { figure, PrgIcon, shown } from "./view.js";

const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const MAX_RANKED = 20;

export function ranking(node: FrameNode, picked: string | undefined) {
  const p = node.props as { title: string; data: unknown; label: string; value: string; unit?: string; change?: string; changeUnit?: string };
  const all = rowsOf(p.data);
  const sorted = all
    .map((row, i) => ({ row, i, value: row[p.value] }))
    .sort((a, b) => (isNumber(b.value) ? b.value : -Infinity) - (isNumber(a.value) ? a.value : -Infinity) || a.i - b.i);
  const table = all.length > MAX_RANKED ? chartTable(sorted.map((r) => r.row), [p.label, p.value, ...(p.change ? [p.change] : [])], p.title, { [p.value]: p.unit, ...(p.change ? { [p.change]: p.changeUnit } : {}) }) : undefined;
  const most = Math.max(...sorted.map((r) => (isNumber(r.value) ? Math.abs(r.value) : 0)));
  const seen = new Map<string, number>();
  const rows = sorted.map(({ row, value }) => {
    const id = String(row[p.label]);
    const n = seen.get(id) ?? 0;
    seen.set(id, n + 1);
    const change = p.change ? row[p.change] : undefined;
    return {
      key: `${n} ${id}`,
      id,
      on: id === picked,
      name: formatLabel(row[p.label]),
      share: isNumber(value) && most > 0 ? Math.abs(value) / most : 0,
      negative: isNumber(value) && value < 0,
      value: isNumber(value) ? figure(value, p.unit) : undefined,
      change: isNumber(change) ? { icon: change > 0 ? "up" : change < 0 ? "down" : "flat", said: change > 0 ? "up " : change < 0 ? "down " : "", text: formatNumber(Math.abs(change), p.changeUnit) } as const : undefined,
    };
  });
  return { title: p.title, table, rows, picking: rows.some((r) => r.on), none: noRows(node, "/data", "No rows") };
}

/** Largest first. When the data changes, each row keeps its identity and travels to its new place. */
@Component({
  selector: "prg-ranking",
  imports: [PrgChartTable, PrgFigure, PrgIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: "display: contents" },
  template: `
    @let r = view();
    @if (r.table) {
      <prg-chart-table [table]="r.table" />
    } @else {
      <figure class="prg-chart prg-ranking" [attr.data-picking]="r.picking || null">
        <figcaption class="prg-chart-title">{{ r.title }}</figcaption>
        @if (!r.rows.length) { <p class="prg-value-state">{{ r.none }}</p> }
        <ol #list>
          @for (row of r.rows; track row.key) {
            <li [attr.data-picked]="row.on || null">
              <span class="prg-ranking-name">@if (selectKey()) {<button type="button" class="prg-pick" [attr.aria-pressed]="row.on" (click)="pick(row.on ? null : row.id)">{{ row.name }}</button>} @else {{{ row.name }}}</span>
              @if (row.change; as c) {<span class="prg-ranking-change"><svg [prgIcon]="c.icon"></svg><span class="prg-sr">{{ c.said }}</span>{{ c.text }}</span>}
              <span class="prg-ranking-value">@if (row.value; as v) {<span [prgFigure]="v.value" [text]="v.number"></span>@if (v.unit) {<span class="prg-figure-unit"> {{ v.unit }}</span>}} @else {{{ noValue }}}</span>
              <span class="prg-ranking-track" aria-hidden="true"><i data-bar="" [attr.data-negative]="row.negative || null" [style.--prg-share]="row.share"></i></span>
            </li>
          }
        </ol>
      </figure>
    }
  `,
})
export class PrgRanking {
  readonly node = input.required<FrameNode>();
  readonly frame = input.required<Frame>();
  readonly picked = input<string>();
  readonly selectKey = input<string>();
  protected readonly noValue = STATE_LABEL.null;
  private readonly local = inject(PRG_LOCAL_STATE, { optional: true });
  private readonly list = viewChild<ElementRef<HTMLElement>>("list");
  protected readonly view = computed(() => ranking(this.node(), this.picked()));

  constructor() {
    reorder(
      this.list,
      computed(() => ({ keys: this.view().rows.map((r) => r.key), shares: this.view().rows.map((r) => r.share) })),
    );
  }

  protected pick(id: string | null): void {
    this.local?.setState(this.frame().surfaceId, this.selectKey()!, id);
  }
}

/** How far along one figure is, as an arc that sweeps to each new value. */
@Component({
  selector: "div[prgGauge]",
  imports: [PrgFigure],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "prg-chart prg-gauge", role: "group", "[attr.aria-labelledby]": "uid() + '-l'" },
  template: `
    @let g = view();
    <div class="prg-gauge-dial">
      <svg viewBox="0 0 120 108" aria-hidden="true">
        <path [attr.d]="arc" pathLength="100" />
        <path [attr.d]="arc" pathLength="100" [attr.data-empty]="g.share === 0 || null" [style.stroke-dashoffset]="100 - g.share * 100" />
      </svg>
      <div class="prg-gauge-value" [style.--prg-chars]="g.chars">
        @if (g.shown.number !== undefined) {<span [prgFigure]="g.shown.value!" [text]="g.shown.number"></span>@if (g.shown.unit) {<span class="prg-figure-unit"> {{ g.shown.unit }}</span>}} @else {<span class="prg-value-state" [attr.data-state]="g.shown.state">{{ g.shown.label }}</span>}
      </div>
    </div>
    <div>
      <div class="prg-gauge-label" [id]="uid() + '-l'">{{ g.label }}</div>
      @if (g.of) { <div class="prg-gauge-max">of {{ g.of }}</div> }
    </div>
  `,
})
export class PrgGauge {
  readonly node = input.required<FrameNode>();
  readonly uid = input.required<string>();
  readonly streaming = input(false);
  protected readonly arc = "M22.5,97.5A53,53 0 1 1 97.5,97.5";
  protected readonly view = computed(() => {
    const p = this.node().props as { label: string; value?: number | null; max?: number; unit?: string };
    const max = maxOf(p.max, this.node());
    const value = isNumber(p.value) ? p.value : undefined;
    return {
      label: p.label,
      share: value === undefined || !max ? 0 : Math.min(Math.max(value / max, 0), 1),
      chars: value === undefined ? 14 : formatNumber(value, p.unit).length,
      shown: shown(p.value, this.node(), "/value", p.unit, this.streaming()),
      of: p.max && max && value !== undefined ? formatNumber(max, p.unit) : "",
    };
  });
}

const STEP_WORDS = { done: "done", active: "in progress", failed: "failed", todo: "not started" } as const;

/** Where a process stands. The line fills as steps finish. A status with no mark of its own is shown in the host's word. */
@Component({
  selector: "section[prgSteps]",
  imports: [PrgIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "prg-steps", "[attr.aria-labelledby]": "view().title ? uid() + '-h' : null" },
  template: `
    @let v = view();
    @if (v.title) { <h3 class="prg-section-title" [id]="uid() + '-h'">{{ v.title }}</h3> }
    @if (!v.items.length) { <p class="prg-value-state">{{ v.none }}</p> }
    <ol>
      @for (item of v.items; track $index) {
        <li [attr.data-status]="item.status" [attr.aria-current]="item.status === 'active' ? 'step' : null">
          <span class="prg-step-mark"><svg [prgIcon]="item.status === 'failed' ? 'cross' : 'check'"></svg></span>
          <span class="prg-step-label">{{ item.label }}@if (item.word !== undefined) {<span [class]="item.status ? 'prg-sr' : 'prg-step-word'"> ({{ item.word }})</span>}</span>
          @if (item.detail !== undefined) { <span class="prg-step-detail">{{ item.detail }}</span> }
        </li>
      }
    </ol>
  `,
})
export class PrgSteps {
  readonly node = input.required<FrameNode>();
  readonly uid = input.required<string>();
  protected readonly view = computed(() => {
    const p = this.node().props as { title?: string; items: unknown; labelKey: string; statusKey: string; detailKey?: string };
    return {
      title: p.title,
      none: noRows(this.node(), "/items", "No steps"),
      items: rowsOf(p.items).map((item) => {
        const raw = item[p.statusKey];
        const status = typeof raw === "string" && Object.hasOwn(STEP_WORDS, raw) ? (raw as keyof typeof STEP_WORDS) : undefined;
        const detail = p.detailKey ? item[p.detailKey] : undefined;
        return { status, word: status ? STEP_WORDS[status] : isPlain(raw) ? raw : undefined, label: formatCell(item[p.labelKey]), detail: detail == null ? undefined : formatCell(detail) };
      }),
    };
  });
}

/** WAI-ARIA tabs: one tab stop, arrow, Home and End keys. The view picked is local state when stateKey is set. */
@Component({
  selector: "div[prgTabs]",
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "prg-tabs" },
  template: `
    <div #list role="tablist" aria-label="Views" class="prg-tablist" (keydown)="key($event)">
      @for (label of labels(); track $index; let i = $index) {
        <button #tab role="tab" type="button" [id]="uid() + '-t' + i" [attr.aria-selected]="i === selected()" [attr.aria-controls]="uid() + '-p' + i" [attr.tabindex]="i === selected() ? 0 : -1" (click)="select(i)">{{ label }}</button>
      }
    </div>
    @for (c of panels(); track c; let i = $index) {
      <div role="tabpanel" [id]="uid() + '-p' + i" [attr.aria-labelledby]="uid() + '-t' + i" [hidden]="i !== selected()" tabindex="0"><ng-container [ngTemplateOutlet]="panel()" [ngTemplateOutletContext]="{ $implicit: c }" /></div>
    }
  `,
})
export class PrgTabs {
  readonly node = input.required<FrameNode>();
  readonly frame = input.required<Frame>();
  readonly uid = input.required<string>();
  /** Draws one child, given its id. */
  readonly panel = input.required<TemplateRef<{ $implicit: string }>>();
  private readonly local = inject(PRG_LOCAL_STATE, { optional: true });
  private readonly list = viewChild<ElementRef<HTMLElement>>("list");
  private readonly tabs = viewChildren<ElementRef<HTMLButtonElement>>("tab");
  /** The tab picked when no state key names a place for it. */
  private readonly own = signal<number | undefined>(undefined);
  private readonly props = computed(() => this.node().props as { labels: string[]; stateKey?: string; defaultValue?: number });
  private readonly count = computed(() => Math.min(this.props().labels.length, this.node().children.length));
  protected readonly labels = computed(() => this.props().labels.slice(0, this.count()));
  protected readonly panels = computed(() => this.node().children.slice(0, this.count()));
  protected readonly selected = computed(() => {
    const { stateKey, defaultValue } = this.props();
    const raw = stateKey ? (this.local?.frameNow?.(this.frame().surfaceId) ?? this.frame()).state[stateKey] : this.own();
    const count = this.count();
    return Math.trunc(typeof raw === "number" && raw >= 0 && raw < count ? raw : Math.min(Math.max(defaultValue ?? 0, 0), Math.max(count - 1, 0)));
  });

  constructor() {
    pillSlide(this.list, this.selected);
  }

  protected select(i: number): void {
    const { stateKey } = this.props();
    if (stateKey) this.local?.setState(this.frame().surfaceId, stateKey, i);
    else this.own.set(i);
    this.tabs()[i]?.nativeElement.focus();
  }

  protected key(e: KeyboardEvent): void {
    const at = this.selected();
    const count = this.count();
    const ahead = getComputedStyle(e.currentTarget as HTMLElement).direction === "rtl" ? "ArrowLeft" : "ArrowRight";
    const next = e.key === ahead ? (at + 1) % count : e.key === "ArrowLeft" || e.key === "ArrowRight" ? (at - 1 + count) % count : e.key === "Home" ? 0 : e.key === "End" ? count - 1 : -1;
    if (next < 0) return;
    e.preventDefault();
    this.select(next);
  }
}
