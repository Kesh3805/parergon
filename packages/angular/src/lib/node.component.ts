import { NgComponentOutlet, NgTemplateOutlet } from "@angular/common";
import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, forwardRef, inject, input } from "@angular/core";
import type { Frame } from "@parergon/core";
import { SOURCE_INSIDE } from "@parergon/core/catalog";
import { PrgButton, PrgForm } from "./action.component.js";
import { NodeActions, PRG_ACTION_HOST } from "./actions.js";
import { arrives, PRG_UNIT, type PrgUnit } from "./arrival.js";
import { PrgCalculation } from "./calculation.component.js";
import { defaultCatalog, fallbackText, type PrgPart } from "./catalog.js";
import { PrgChart, PrgChartTable, PrgSparkline } from "./chart.component.js";
import { PRG_CONTEXT } from "./context.js";
import { PrgCheckbox, PrgChoices, PrgSegmented, PrgSelect, PrgSlider, PrgStepper, PrgSwitch, PrgTextField } from "./controls.component.js";
import { PrgGauge, PrgRanking, ranking, PrgSteps, PrgTabs } from "./dynamic.component.js";
import { PrgChecklist, PrgCitation, PrgCodeBlock, PrgImage, PrgTimeline } from "./media.component.js";
import { PrgFigure } from "./motion.js";
import { PRG_LOCAL_STATE, PRG_SOURCE_LINES } from "./state.js";
import { PrgTable } from "./table.component.js";
import { PrgFailed, PrgText } from "./text.component.js";
import { columns, ICONS, keyValue, kpi, progress } from "./view.js";

let drawnNodes = 0;

/** The words of a component that cannot be drawn, and why it is only words. */
@Component({
  selector: "div[prgFallback]",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "prg-fallback", "[attr.data-reason]": "reason()" },
  template: `@if (text(); as words) {<span class="prg-fallback-text">{{ words }}</span>}<span>{{ reason() === "unknown" ? "This kind of content is not supported here." : "This could not be shown." }}</span>`,
})
export class PrgFallback {
  readonly text = input.required<string>();
  readonly reason = input.required<"degraded" | "error" | "unknown">();
}

/**
 * One node of a surface and everything under it. Each built-in type has its own markup, the same markup
 * the React renderer writes, so one stylesheet serves both. A type of the app's own is drawn by the
 * component its catalog names. One that is refused, unknown or fails shows its words, never a blank,
 * and takes nothing else down with it.
 */
@Component({
  selector: "prg-node",
  // It draws its own children; said outright, so every compiler finds it.
  imports: [forwardRef(() => PrgNode), NgComponentOutlet, NgTemplateOutlet, PrgButton, PrgCalculation, PrgChart, PrgChartTable, PrgCheckbox, PrgChecklist, PrgChoices, PrgCitation, PrgCodeBlock, PrgFailed, PrgFallback, PrgFigure, PrgForm, PrgGauge, PrgImage, PrgRanking, PrgSegmented, PrgSelect, PrgSlider, PrgSparkline, PrgStepper, PrgSteps, PrgSwitch, PrgTable, PrgTabs, PrgText, PrgTextField, PrgTimeline],
  providers: [{ provide: PRG_UNIT, useExisting: forwardRef(() => PrgNode) }],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "prg-node", "[attr.data-prg-node]": "id()", "[attr.data-prg-type]": "node()?.type" },
  template: `
    @if (node(); as n) {
      <ng-template #children>@for (c of n.children; track keyOf(c)) {<prg-node [id]="c" [frame]="frame()" [streaming]="streaming()" />}</ng-template>
      <ng-template #from>@if (line(); as source) {<p class="prg-from">{{ source }}</p>}</ng-template>
      @if (!entry() || n.status === "degraded") {
        <div prgFallback [text]="words()" [reason]="entry() ? 'degraded' : 'unknown'"></div>
      } @else if (n.status === "pending") {
        <div class="prg-pending" aria-busy="true" [attr.data-type]="n.type">
          <span class="prg-pending-label">{{ words() || "Loading" }}</span>
          <ng-container [ngTemplateOutlet]="children" />
        </div>
      } @else {
        @boundary {
        @if (entry()!.component; as own) {
          <ng-container *ngComponentOutlet="own; inputs: { part: part() }" />
        } @else {
        @switch (n.type) {
          @case ("Heading") {
            @switch (n.props["level"] ?? 3) {
              @case (2) { <h2 class="prg-heading">{{ n.props["text"] }}</h2> }
              @case (4) { <h4 class="prg-heading">{{ n.props["text"] }}</h4> }
              @default { <h3 class="prg-heading">{{ n.props["text"] }}</h3> }
            }
          }
          @case ("Text") { <p class="prg-text" [attr.data-tone]="n.props['tone'] ?? 'default'">{{ n.props["text"] }}</p> }
          @case ("Callout") {
            @let tone = $any(n.props["tone"] ?? "info");
            <aside class="prg-callout" [attr.data-tone]="tone" [attr.role]="tone === 'danger' || tone === 'warning' ? 'note' : null">
              <svg class="prg-icon" [attr.data-icon]="tone" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path [attr.d]="icons[tone]" /></svg>
              <div>
                @if (n.props["title"]) { <strong class="prg-callout-title">{{ n.props["title"] }}</strong> }
                <span>{{ n.props["text"] }}</span>
              </div>
            </aside>
          }
          @case ("Stack") {
            <div class="prg-stack" [attr.data-gap]="n.props['gap'] ?? 'md'">
              <ng-container [ngTemplateOutlet]="children" />
            </div>
          }
          @case ("Row") {
            <div class="prg-row" [attr.data-gap]="n.props['gap'] ?? 'md'" [attr.data-align]="n.props['align'] ?? 'start'" [attr.data-justify]="n.props['justify'] ?? null">
              <ng-container [ngTemplateOutlet]="children" />
            </div>
          }
          @case ("Grid") {
            @let cols = gridColumns();
            <div class="prg-grid" [attr.data-columns]="cols || null" [attr.data-lead]="node()!.props['lead'] || null" [style.--prg-columns]="cols || null">
              <ng-container [ngTemplateOutlet]="children" />
            </div>
          }
          @case ("Card") {
            <section class="prg-card" [attr.aria-labelledby]="n.props['title'] ? uid() + '-h' : null">
              @if (n.props["title"]) { <h3 class="prg-card-title" [id]="uid() + '-h'">{{ n.props["title"] }}</h3> }
              <ng-container [ngTemplateOutlet]="children" /><ng-container [ngTemplateOutlet]="from" />
            </section>
          }
          @case ("Section") {
            <section class="prg-section" [attr.aria-labelledby]="n.props['title'] ? uid() + '-h' : null">
              @if (n.props["title"]) { <h3 class="prg-section-title" [id]="uid() + '-h'">{{ n.props["title"] }}</h3> }
              <ng-container [ngTemplateOutlet]="children" />
            </section>
          }
          @case ("Divider") { <hr class="prg-divider" /> }
          @case ("Kpi") {
            @let k = kpiView()!;
            <div class="prg-kpi" role="group" [attr.aria-labelledby]="uid() + '-l'">
              <div class="prg-kpi-label" [id]="uid() + '-l'">{{ k.label }}</div>
              <div class="prg-kpi-value">
                @if (k.value.number !== undefined) {
                  <span [prgFigure]="k.value.value!" [text]="k.value.number"></span>
                  @if (k.value.unit) { <span class="prg-figure-unit"> {{ k.value.unit }}</span> }
                } @else {
                  <span class="prg-value-state" [attr.data-state]="k.value.state">{{ k.value.label }}</span>
                }
              </div>
              @if (k.delta; as d) {
                <div class="prg-kpi-delta" [attr.data-direction]="d.direction" [attr.data-tone]="d.tone ?? null">
                  <span class="prg-kpi-change">
                    <svg class="prg-icon" [attr.data-icon]="d.direction" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path [attr.d]="icons[d.direction]" /></svg>{{ d.text }}<span class="prg-sr">{{ d.said }}</span>
                  </span>
                  @if (d.context) { <span class="prg-kpi-context"> {{ d.context }}</span> }
                </div>
              }
            </div>
          }
          @case ("Table") { <div prgTable [node]="n" [picked]="picked()" [selectKey]="selectKey()" (pick)="pick($event)"></div> }
          @case ("Markdown") { <prg-text [text]="$any(n.props['text'])" /> }
          @case ("Citation") { <cite prgCitation [node]="n"></cite> }
          @case ("CodeBlock") { <figure prgCodeBlock [node]="n" [uid]="uid()"></figure> }
          @case ("Image") { <figure prgImage [node]="n"></figure> }
          @case ("Checklist") { <section prgChecklist [node]="n" [uid]="uid()"></section> }
          @case ("Timeline") { <section prgTimeline [node]="n" [uid]="uid()"></section> }
          @case ("KeyValue") {
            @let kv = keyValueView()!;
            <section class="prg-keyvalue" [attr.aria-labelledby]="kv.title ? uid() + '-h' : null">
              @if (kv.title) { <h3 class="prg-section-title" [id]="uid() + '-h'">{{ kv.title }}</h3> }
              <dl>
                @for (r of kv.rows; track r.key) { <div class="prg-kv-row" [attr.data-long]="r.long || null"><dt>{{ r.label }}</dt><dd>{{ r.text }}</dd></div> }
              </dl>
            </section>
          }
          @case ("LineChart") { <figure prgChart [type]="'LineChart'" [props]="n.props" [uid]="uid()" [picked]="picked()" [selectKey]="selectKey()" (pick)="pick($event)"></figure> }
          @case ("BarChart") { <figure prgChart [type]="'BarChart'" [props]="n.props" [uid]="uid()" [picked]="picked()" [selectKey]="selectKey()" (pick)="pick($event)"></figure> }
          @case ("DonutChart") { <figure prgChart [type]="'DonutChart'" [props]="n.props" [uid]="uid()" [picked]="picked()" [selectKey]="selectKey()" (pick)="pick($event)"></figure> }
          @case ("Calculation") { <section prgCalculation [node]="n" [uid]="uid()"></section> }
          @case ("Select") { <div prgSelect [node]="n" [frame]="frame()" [uid]="uid()"></div> }
          @case ("Slider") { <div prgSlider [node]="n" [frame]="frame()" [uid]="uid()"></div> }
          @case ("TextField") { <div prgTextField [node]="n" [frame]="frame()" [uid]="uid()"></div> }
          @case ("Checkbox") { <div prgCheckbox [node]="n" [frame]="frame()" [uid]="uid()"></div> }
          @case ("Switch") { <div prgSwitch [node]="n" [frame]="frame()" [uid]="uid()"></div> }
          @case ("Segmented") { <div prgSegmented [node]="n" [frame]="frame()" [uid]="uid()"></div> }
          @case ("Stepper") { <div prgStepper [node]="n" [frame]="frame()" [uid]="uid()"></div> }
          @case ("Choices") { <fieldset prgChoices [node]="n" [frame]="frame()" [uid]="uid()"></fieldset> }
          @case ("Button") { <div prgButton [node]="n" [action]="actions.for('onPress')"></div> }
          @case ("Form") {
            <form prgForm [node]="n" [uid]="uid()" [action]="actions.for('onSubmit')">
              <ng-container [ngTemplateOutlet]="children" /><ng-container [ngTemplateOutlet]="from" />
            </form>
          }
          @case ("Tabs") {
            <ng-template #panel let-c><prg-node [id]="c" [frame]="frame()" [streaming]="streaming()" /></ng-template>
            <div prgTabs [node]="n" [frame]="frame()" [uid]="uid()" [panel]="panel"></div>
          }
          @case ("Accordion") {
            <details class="prg-accordion" [open]="n.props['open'] ?? false">
              <summary>{{ n.props["title"] }}</summary>
              <div class="prg-accordion-body">
                <ng-container [ngTemplateOutlet]="children" />
              </div>
            </details>
          }
          @case ("Ranking") {
            @let r = ranked()!;
            @if (r.table) { <div prgChartTable [table]="r.table"></div> } @else { <figure prgRanking [view]="r" [frame]="frame()" [selectKey]="selectKey()"></figure> }
          }
          @case ("Gauge") { <div prgGauge [node]="n" [uid]="uid()" [streaming]="streaming()"></div> }
          @case ("Steps") { <section prgSteps [node]="n" [uid]="uid()"></section> }
          @case ("Sparkline") { <span prgSparkline [props]="n.props"></span> }
          @case ("Progress") {
            @let pr = progressView()!;
            <div class="prg-progress">
              <div class="prg-progress-head">
                <span>{{ pr.label }}</span>
                <span>
                  @if (pr.shown.number !== undefined) {
                    <span [prgFigure]="pr.shown.value!" [text]="pr.shown.number"></span>
                    @if (pr.shown.unit) { <span class="prg-figure-unit"> {{ pr.shown.unit }}</span> }
                  } @else {
                    <span class="prg-value-state" [attr.data-state]="pr.shown.state">{{ pr.shown.label }}</span>
                  }{{ pr.of }}</span>
              </div>
              @if (pr.max) { <progress [max]="pr.max" [value]="pr.value ?? null" [attr.aria-label]="pr.label"></progress> }
            </div>
          }
        }
        }
        @if (!inside.has(n.type)) {<ng-container [ngTemplateOutlet]="from" />}
        } @error (let error; retry = $reset) {
          <div prgFallback [text]="words()" reason="error"></div><prg-failed [type]="n.type" [error]="error" [retry]="retry" [at]="{ messageId: frame().messageId, surfaceId: frame().surfaceId, nodeId: n.id }" [watch]="tries()" />
        }
      }
    }
  `,
})
export class PrgNode implements PrgUnit {
  readonly id = input.required<string>();
  readonly frame = input.required<Frame>();
  readonly streaming = input(false);

  protected readonly icons: Readonly<Record<string, string>> = ICONS;
  private readonly local = inject(PRG_LOCAL_STATE, { optional: true });
  protected readonly inside = SOURCE_INSIDE;
  private readonly context = inject(PRG_CONTEXT, { optional: true });
  private readonly sources = inject(PRG_SOURCE_LINES, { optional: true });
  protected readonly node = computed(() => this.frame().nodes[this.id()]);
  /** Numbered, because one answer can be on a page twice: its labels and radio groups must not meet. */
  private readonly nth = ++drawnNodes;
  protected readonly uid = computed(() => `prg${this.nth}-${this.id()}`.replace(/[^\w-]/g, "-"));
  /** A child of another type, or in another message, is another thing, and starts afresh. */
  protected keyOf(id: string): string {
    return this.frame().nodes[id]?.stateKey ?? id;
  }
  protected readonly actions = new NodeActions(
    computed(() => this.local?.frameNow?.(this.frame().surfaceId)?.nodes[this.id()] ?? this.node()),
    computed(() => this.frame().messageId),
    inject(PRG_ACTION_HOST, { optional: true }),
  );
  protected readonly entry = computed(() => {
    const type = this.node()?.type;
    const catalog = this.context?.catalogNow() ?? defaultCatalog;
    return type !== undefined && Object.hasOwn(catalog, type) ? catalog[type] : undefined;
  });
  protected readonly words = computed(() => (this.node() ? fallbackText(this.entry(), this.node()!) : ""));
  protected readonly line = computed(() => this.sources?.lines()?.get(this.id()));
  /** New when what a component shows is new: one that failed is tried again then. */
  protected readonly tries = computed(() => ({ node: this.node(), state: this.frame().state, component: this.entry()?.component }), { equal: (a, b) => a.node === b.node && a.state === b.state && a.component === b.component });
  /** What a component of the app's own is given. */
  protected readonly part = computed<PrgPart>(() => {
    const node = this.node()!;
    const { state } = this.tries();
    return {
      node,
      props: node.props,
      children: node.children,
      state: { get: (key) => state[key], set: (key, value) => this.local?.setState(this.frame().surfaceId, key, value) },
      action: (prop) => this.actions.for(prop),
      idPrefix: this.uid(),
      streaming: this.streaming(),
      frame: this.frame,
    };
  });
  protected readonly kpiView = computed(() => (this.node()?.type === "Kpi" ? kpi(this.node()!, this.streaming()) : undefined));
  protected readonly ranked = computed(() => (this.node()?.type === "Ranking" ? ranking(this.node()!, this.picked()) : undefined));
  protected readonly keyValueView = computed(() => (this.node()?.type === "KeyValue" ? keyValue(this.node()!) : undefined));
  protected readonly progressView = computed(() => (this.node()?.type === "Progress" ? progress(this.node()!, this.streaming()) : undefined));
  /** The key a shared selection lives under, and what is picked there now: a table picks, charts follow. */
  protected readonly selectKey = computed(() => {
    const k = this.node()?.props["selectKey"];
    return typeof k === "string" && k ? k : undefined;
  });
  protected readonly picked = computed(() => {
    const k = this.selectKey();
    const v = k === undefined ? undefined : this.frame().state[k];
    return (typeof v === "string" && v) || typeof v === "number" ? String(v) : undefined;
  });
  private readonly unit = arrives(
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement,
    this.context?.arrival,
    inject(PRG_UNIT, { optional: true, skipSelf: true }),
    computed(() => this.node()?.type),
    computed(() => this.node()?.status === "pending"),
  );

  constructor() {
    effect(() => this.actions.forgetStale());
  }

  settledUnit(): { readonly settled: boolean } | undefined {
    return this.unit.settledUnit();
  }
  protected pick(value: string | null): void {
    const k = this.selectKey();
    if (k) this.local?.setState(this.frame().surfaceId, k, value);
  }
  protected readonly gridColumns = computed(() => (this.node() ? columns(this.node()!) : 0));
}

/** Draws the children of a component of your own, in order, or one of them: `<prg-children [part]="part()" [at]="0" />`. */
@Component({
  selector: "prg-children",
  imports: [PrgNode],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: "display: contents" },
  template: `@for (id of ids(); track keyOf(id)) {<prg-node [id]="id" [frame]="part().frame()" [streaming]="part().streaming" />}`,
})
export class PrgChildren {
  readonly part = input.required<PrgPart<never> | PrgPart>();
  readonly at = input<number>();
  protected readonly ids = computed(() => {
    const at = this.at();
    const { children } = this.part();
    return at === undefined ? children : children.slice(at, at + 1);
  });
  protected keyOf(id: string): string {
    return this.part().frame().nodes[id]?.stateKey ?? id;
  }
}
