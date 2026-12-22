import { ChangeDetectionStrategy, Component, computed, effect, forwardRef, inject, input } from "@angular/core";
import type { Frame } from "@parergon/core";
import { PrgButton, PrgForm } from "./action.component.js";
import { NodeActions, PRG_ACTION_HOST } from "./actions.js";
import { PrgCalculation } from "./calculation.component.js";
import { PrgChart, PrgSparkline } from "./chart.component.js";
import { PrgCheckbox, PrgChoices, PrgSegmented, PrgSelect, PrgSlider, PrgStepper, PrgSwitch, PrgTextField } from "./controls.component.js";
import { PrgGauge, PrgRanking, PrgSteps, PrgTabs } from "./dynamic.component.js";
import { PrgFigure } from "./motion.js";
import { PRG_LOCAL_STATE } from "./state.js";
import { columns, ICONS, keyValue, kpi, progress, table } from "./view.js";

let drawnNodes = 0;

/**
 * One node of a surface and everything under it. Each type has its own markup, the same markup the
 * React renderer writes, so one stylesheet serves both. A type this renderer does not draw yet shows
 * its words instead, never a blank.
 */
@Component({
  selector: "prg-node",
  // It draws its own children; said outright, so every compiler finds it.
  imports: [forwardRef(() => PrgNode), PrgButton, PrgCalculation, PrgChart, PrgCheckbox, PrgChoices, PrgFigure, PrgForm, PrgGauge, PrgRanking, PrgSegmented, PrgSelect, PrgSlider, PrgSparkline, PrgStepper, PrgSteps, PrgSwitch, PrgTabs, PrgTextField],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "prg-node", "[attr.data-prg-node]": "id()", "[attr.data-prg-type]": "node()?.type" },
  template: `
    @if (node(); as n) {
      @if (n.status === "pending") {
        <div class="prg-pending" aria-busy="true" [attr.data-type]="n.type">
          <span class="prg-pending-label">{{ words() || "Loading" }}</span>
          @for (c of n.children; track keyOf(c)) { <prg-node [id]="c" [frame]="frame()" [streaming]="streaming()" /> }
        </div>
      } @else if (n.status === "degraded" || !drawn.has(n.type)) {
        <div class="prg-fallback" [attr.data-reason]="n.status === 'degraded' ? 'degraded' : 'unknown'">
          @if (words(); as w) { <span class="prg-fallback-text">{{ w }}</span> }
        </div>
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
              @for (c of n.children; track keyOf(c)) { <prg-node [id]="c" [frame]="frame()" [streaming]="streaming()" /> }
            </div>
          }
          @case ("Row") {
            <div class="prg-row" [attr.data-gap]="n.props['gap'] ?? 'md'" [attr.data-align]="n.props['align'] ?? 'start'" [attr.data-justify]="n.props['justify'] ?? null">
              @for (c of n.children; track keyOf(c)) { <prg-node [id]="c" [frame]="frame()" [streaming]="streaming()" /> }
            </div>
          }
          @case ("Grid") {
            @let cols = gridColumns();
            <div class="prg-grid" [attr.data-columns]="cols || null" [style.--prg-columns]="cols || null">
              @for (c of n.children; track keyOf(c)) { <prg-node [id]="c" [frame]="frame()" [streaming]="streaming()" /> }
            </div>
          }
          @case ("Card") {
            <section class="prg-card" [attr.aria-labelledby]="n.props['title'] ? uid() + '-h' : null">
              @if (n.props["title"]) { <h3 class="prg-card-title" [id]="uid() + '-h'">{{ n.props["title"] }}</h3> }
              @for (c of n.children; track keyOf(c)) { <prg-node [id]="c" [frame]="frame()" [streaming]="streaming()" /> }
            </section>
          }
          @case ("Section") {
            <section class="prg-section" [attr.aria-labelledby]="n.props['title'] ? uid() + '-h' : null">
              @if (n.props["title"]) { <h3 class="prg-section-title" [id]="uid() + '-h'">{{ n.props["title"] }}</h3> }
              @for (c of n.children; track keyOf(c)) { <prg-node [id]="c" [frame]="frame()" [streaming]="streaming()" /> }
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
          @case ("Table") {
            @let t = tableView()!;
            <div class="prg-scroll" tabindex="0" role="region" [attr.aria-label]="t.caption">
              <table class="prg-table">
                <caption><span>{{ t.caption }}</span></caption>
                <thead><tr>@for (h of t.head; track h.key) { <th scope="col" [attr.data-align]="h.align">{{ h.label }}</th> }</tr></thead>
                <tbody>
                  @for (r of t.rows; track r.key) {
                    @let on = r.pick !== undefined && r.pick === picked();
                    <tr [attr.data-picked]="on ? '' : null">
                      @for (c of r.cells; track c.key; let first = $first) {
                        @if (first) {
                          <th scope="row" [attr.data-align]="c.align">
                            @if (r.pick !== undefined && selectKey()) { <button type="button" class="prg-pick" [attr.aria-pressed]="on" (click)="pick(on ? null : r.pick!)">{{ c.text }}</button> } @else { {{ c.text }} }
                          </th>
                        } @else { <td [attr.data-align]="c.align">{{ c.text }}</td> }
                      }
                    </tr>
                  } @empty {
                    <tr><td [attr.colspan]="t.head.length">{{ t.empty }}</td></tr>
                  }
                </tbody>
              </table>
            </div>
          }
          @case ("KeyValue") {
            @let kv = keyValueView()!;
            <section class="prg-keyvalue" [attr.aria-labelledby]="kv.title ? uid() + '-h' : null">
              @if (kv.title) { <h3 class="prg-section-title" [id]="uid() + '-h'">{{ kv.title }}</h3> }
              <dl>
                @for (r of kv.rows; track r.key) { <div class="prg-kv-row"><dt>{{ r.label }}</dt><dd>{{ r.text }}</dd></div> }
              </dl>
            </section>
          }
          @case ("LineChart") { <prg-chart type="LineChart" [props]="n.props" [uid]="uid()" [picked]="picked()" /> }
          @case ("BarChart") { <prg-chart type="BarChart" [props]="n.props" [uid]="uid()" [picked]="picked()" /> }
          @case ("DonutChart") { <prg-chart type="DonutChart" [props]="n.props" [uid]="uid()" [picked]="picked()" /> }
          @case ("Calculation") { <prg-calculation [node]="n" [uid]="uid()" /> }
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
              @for (c of n.children; track keyOf(c)) { <prg-node [id]="c" [frame]="frame()" [streaming]="streaming()" /> }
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
                @for (c of n.children; track keyOf(c)) { <prg-node [id]="c" [frame]="frame()" [streaming]="streaming()" /> }
              </div>
            </details>
          }
          @case ("Ranking") { <prg-ranking [node]="n" [frame]="frame()" [picked]="picked()" [selectKey]="selectKey()" /> }
          @case ("Gauge") { <div prgGauge [node]="n" [uid]="uid()" [streaming]="streaming()"></div> }
          @case ("Steps") { <section prgSteps [node]="n" [uid]="uid()"></section> }
          @case ("Sparkline") { <prg-sparkline [props]="n.props" /> }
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
                  }{{ pr.of }}
                </span>
              </div>
              @if (pr.max) { <progress [max]="pr.max" [value]="pr.value ?? null" [attr.aria-label]="pr.label"></progress> }
            </div>
          }
        }
      }
    }
  `,
})
export class PrgNode {
  readonly id = input.required<string>();
  readonly frame = input.required<Frame>();
  readonly streaming = input(false);

  protected readonly icons: Readonly<Record<string, string>> = ICONS;
  private readonly local = inject(PRG_LOCAL_STATE, { optional: true });
  protected readonly drawn = DRAWN;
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
  protected readonly words = computed(() => {
    const p = this.node()?.props ?? {};
    if (Array.isArray(p["labels"])) return p["labels"].join(", ");
    for (const k of ["text", "title", "label", "caption"]) if (typeof p[k] === "string" && p[k]) return p[k] as string;
    return "";
  });
  protected readonly kpiView = computed(() => (this.node()?.type === "Kpi" ? kpi(this.node()!, this.streaming()) : undefined));
  protected readonly tableView = computed(() => (this.node()?.type === "Table" ? table(this.node()!) : undefined));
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
  constructor() {
    effect(() => this.actions.forgetStale());
  }
  protected pick(value: string | null): void {
    const k = this.selectKey();
    if (k) this.local?.setState(this.frame().surfaceId, k, value);
  }
  protected readonly gridColumns = computed(() => (this.node() ? columns(this.node()!) : 0));
}

/** The types this renderer draws; the rest show their words until they are built. */
export const DRAWN: ReadonlySet<string> = new Set(["Heading", "Text", "Callout", "Stack", "Row", "Grid", "Card", "Section", "Divider", "Kpi", "Table", "KeyValue", "Progress", "LineChart", "BarChart", "DonutChart", "Sparkline", "Calculation", "Select", "Slider", "TextField", "Checkbox", "Button", "Form", "Segmented", "Switch", "Stepper", "Choices", "Tabs", "Accordion", "Ranking", "Gauge", "Steps"]);
