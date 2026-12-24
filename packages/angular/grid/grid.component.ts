import { afterNextRender, ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, Injector, input, linkedSignal, signal, viewChild } from "@angular/core";
import { PrgScope } from "@parergon/angular";
import { askAbout, cellText, columnize, filterIndex, filterText, firstWay, pressSort, sortIndex, summarize, totalText, turned, typedFilters, wayWords, type AskContext, type Column, type ColumnSource, type FieldSpec, type SortKey, type Typed } from "@parergon/core/grid";

const ROW = 40;
const OVERSCAN = 6;
const COL_MIN = 72;
const COL_MAX = 640;
const COL_AUTO = 120;
const COL_RANGE = 200;
/** From this many rows on, a filter waits for a pause in the typing. */
const BIG = 5_000;
const PAUSE_MS = 120;
/** Before anyone has sorted: there is nothing to announce yet. */
const UNSORTED: readonly SortKey[] = [];

const count = (n: number) => n.toLocaleString("en-US");
const rtl = (el: Element) => getComputedStyle(el).direction === "rtl";
let grids = 0;

interface Span {
  readonly from: number;
  readonly to: number;
}

/**
 * Shows a column table a window at a time: only the rows in view are in the page, so a hundred thousand
 * rows scroll like ten. It follows the ARIA grid pattern: one cell takes focus, the arrow keys move it,
 * Home and End go along a row, Page Up and Down by a screen. A header sorts, and with Shift sorts within
 * the columns before it; the Sort button does the same without a mouse or a modifier key. Shift with a
 * click or an arrow selects rows, which are totalled where they can be and can be asked about.
 */
@Component({
  selector: "parergon-grid",
  hostDirectives: [PrgScope],
  // Its `id` names the table, for the question; it is not an attribute of the page.
  host: { "[attr.id]": "null", style: "display: block" },
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (table(); as t) {
      <section class="prg-dgrid" [attr.aria-labelledby]="uid">
        <header class="prg-dgrid-head">
          <h3 [id]="uid">{{ title() }}</h3>
          <span class="prg-dgrid-tools">
            <span class="prg-dgrid-count" aria-live="polite">{{ filters().length ? count(n()) + " of " + count(t.rowCount) + " rows" : count(n()) + (n() === 1 ? " row" : " rows") }}</span>
            @if (filters().length) { <button type="button" class="prg-dgrid-tool" (click)="typed.set({})">Clear filters</button> }
            <button type="button" class="prg-dgrid-tool" [attr.aria-expanded]="sorting()" [attr.aria-controls]="sorting() ? uid + '-sort' : null" (click)="sorting.set(!sorting())">Sort</button>
            <button type="button" class="prg-dgrid-tool" [attr.aria-pressed]="filtering()" [attr.aria-controls]="filtering() ? uid + '-filters' : null" (click)="filtering.set(!filtering())">Filter</button>
          </span>
        </header>
        <!-- There from the start, so a change in it is announced: one header at most can carry aria-sort. -->
        <span class="prg-sr" role="status">{{ said() }}</span>
        @if (sorting()) {
          <div #tools class="prg-dgrid-sorts" [id]="uid + '-sort'" role="group" [attr.aria-label]="'Sort ' + title()">
            @if (sorted().length) {
              <ol>
                @for (x of sorted(); track x.c.key; let i = $index) {
                  <li>
                    <button type="button" class="prg-dgrid-way" [attr.aria-label]="x.c.label + ', ' + way(x.c, x.k.direction) + '. Turn around'" (click)="turn(x.k)">
                      @if (sorted().length > 1) { <span class="prg-dgrid-nth">{{ i + 1 }}</span> }
                      <b>{{ x.c.label }}</b>
                      <span>{{ way(x.c, x.k.direction) }}</span>
                      <span class="prg-dgrid-sort" [attr.data-on]="x.k.direction" aria-hidden="true"></span>
                    </button>
                    <button type="button" class="prg-dgrid-drop" [attr.aria-label]="'Stop sorting by ' + x.c.label" (click)="drop(i)"></button>
                  </li>
                }
              </ol>
            }
            @if (rest().length) {
              <span class="prg-dgrid-add">
                <select #add [attr.aria-label]="sorted().length ? 'Then sort by' : 'Sort by'" (change)="further(add)">
                  <option value="" disabled selected>{{ sorted().length ? "Then by" : "Sort by" }}</option>
                  @for (c of rest(); track c.key) { <option [value]="c.key">{{ c.label }}</option> }
                </select>
              </span>
            }
            <span class="prg-dgrid-hint">Or hold Shift and press a header</span>
          </div>
        }
        <div class="prg-dgrid-scroll">
          @if (filtering()) {
            <div class="prg-dgrid-filters" [id]="uid + '-filters'" role="group" [attr.aria-label]="'Filter ' + title()" [style.grid-template-columns]="template()" [style.min-width.px]="least()">
              @for (c of t.columns; track c.key) {
                @if (c.kind === "measure" && c.semantic !== "time") {
                  <span class="prg-dgrid-range">
                    <input #low type="text" inputmode="decimal" placeholder="From" [attr.aria-label]="c.label + ', lowest'" [value]="typed()[c.key]?.min ?? ''" (input)="type(c.key, 'min', low.value)" />
                    <input #high type="text" inputmode="decimal" placeholder="To" [attr.aria-label]="c.label + ', highest'" [value]="typed()[c.key]?.max ?? ''" (input)="type(c.key, 'max', high.value)" />
                  </span>
                } @else if (c.kind === "text") {
                  <input #has type="search" placeholder="Contains" [attr.aria-label]="c.label + ' contains'" [value]="typed()[c.key]?.text ?? ''" (input)="type(c.key, 'text', has.value)" />
                } @else {
                  <span></span>
                }
              }
            </div>
          }
          <div class="prg-dgrid-frame" role="grid" [attr.aria-labelledby]="uid" [attr.aria-rowcount]="n() + 1" [attr.aria-colcount]="t.columns.length" aria-multiselectable="true" (keydown)="keys($event)">
            <div class="prg-dgrid-row prg-dgrid-columns" role="row" aria-rowindex="1" [style.grid-template-columns]="template()" [style.min-width.px]="least()">
              @for (h of heads(); track h.c.key; let k = $index) {
                <!-- Only one header may say it is sorted. The first key does; the others say their place in words. -->
                <div role="columnheader" [attr.aria-colindex]="k + 1" [attr.aria-sort]="h.nth === 0 ? h.on : h.nth > 0 ? null : 'none'" [attr.aria-labelledby]="uid + '-c' + k" [attr.data-align]="h.c.kind === 'measure' ? 'end' : 'start'">
                  <button type="button" [id]="uid + '-c' + k" [attr.aria-describedby]="h.place ? uid + '-n' + k : null" (click)="press(h.c, $event)">
                    <span class="prg-dgrid-name">{{ h.c.label }}</span>
                    <span class="prg-dgrid-sort" [attr.data-on]="h.on ?? null" aria-hidden="true"></span>
                    @if (h.place) { <span class="prg-dgrid-nth" aria-hidden="true">{{ h.nth + 1 }}</span> }
                  </button>
                  @if (h.place) { <span [id]="uid + '-n' + k" hidden>{{ h.place }}</span> }
                  <div
                    class="prg-dgrid-edge"
                    role="separator"
                    aria-orientation="vertical"
                    [attr.aria-label]="h.c.label + ' column width'"
                    [attr.aria-valuemin]="min"
                    [attr.aria-valuemax]="max"
                    [attr.aria-valuenow]="widths()[h.c.key] ?? auto"
                    [attr.aria-valuetext]="widths()[h.c.key] ? widths()[h.c.key] + ' pixels' : 'Shares the room'"
                    tabindex="0"
                    (pointerdown)="edgeDown(h.c.key, $event)"
                    (pointermove)="edgeMove($event)"
                    (pointerup)="drag = undefined"
                    (pointercancel)="drag = undefined"
                    (dblclick)="resetWidth(h.c.key)"
                    (keydown)="edgeKeys(h.c.key, $event)"
                  ></div>
                </div>
              }
            </div>
            <div #body class="prg-dgrid-body" role="rowgroup" [style.height.px]="n() === 0 ? 0 : height()" [style.min-width.px]="least()" (scroll)="top.set(body.scrollTop)">
              <div [style.height.px]="n() * rowHeight" style="position: relative">
                @for (r of visible(); track order()[r]) {
                  <div class="prg-dgrid-row" role="row" [attr.aria-rowindex]="r + 2" [attr.aria-selected]="isSelected(r)" [style.grid-template-columns]="template()" [style.transform]="'translateY(' + r * rowHeight + 'px)'">
                    @for (c of t.columns; track c.key; let k = $index) {
                      <div role="gridcell" [attr.aria-colindex]="k + 1" [attr.data-cell]="r + ':' + k" [attr.data-align]="c.kind === 'measure' ? 'end' : 'start'" [attr.tabindex]="active().row === r && active().col === k ? 0 : -1" (click)="go(r, k, $event.shiftKey)">{{ text(c, order()[r]!) }}</div>
                    }
                  </div>
                }
              </div>
            </div>
          </div>
        </div>
        @if (n() === 0) { <p class="prg-dgrid-empty" role="note">No rows match these filters.</p> }
        @if (picked(); as rows) {
          <footer class="prg-dgrid-pick" aria-live="polite">
            <span>
              <b>{{ count(rows.length) }} selected</b>
              @for (s of totals(); track s.key) { <span>{{ s.text }}</span> }
            </span>
            @if (onAsk()) { <button type="button" class="prg-dgrid-ask" (click)="ask()">Ask about {{ rows.length === 1 ? "this row" : "these rows" }}</button> }
          </footer>
        }
      </section>
    } @else {
      <div class="prg-dgrid" data-state="refused" role="note">{{ title() }} could not be shown: {{ refused() }}.</div>
    }
  `,
})
export class ParergonGrid {
  /** Names the table in the question that is asked. */
  readonly id = input.required<string>();
  readonly title = input.required<string>();
  readonly fields = input.required<readonly FieldSpec[]>();
  /** Rows, or a column table such as an Apache Arrow table (`ColumnSource`), passed as it is. */
  readonly data = input.required<readonly unknown[] | ColumnSource | unknown>();
  /** Height of the scrolling area in pixels. */
  readonly height = input(360);
  /** Called with a question about the selected rows. Without it, there is no Ask button. */
  readonly onAsk = input<(ask: AskContext) => void>();
  /** Send the selection's totals to the model as well as its shape. */
  readonly includeFigures = input(false);

  protected readonly uid = `prg-grid-${++grids}`;
  protected readonly rowHeight = ROW;
  protected readonly min = COL_MIN;
  protected readonly max = COL_MAX;
  protected readonly auto = COL_AUTO;
  protected readonly count = count;
  protected readonly way = wayWords;
  protected readonly text = cellText;

  private readonly injector = inject(Injector);
  private readonly body = viewChild<ElementRef<HTMLElement>>("body");
  private readonly tools = viewChild<ElementRef<HTMLElement>>("tools");

  private readonly result = computed(() => columnize(this.id(), this.fields(), this.data()));
  protected readonly table = computed(() => {
    const r = this.result();
    return r.ok ? r.table : undefined;
  });
  protected readonly refused = computed(() => {
    const r = this.result();
    return r.ok ? "" : r.reason;
  });

  protected readonly sort = signal(UNSORTED);
  protected readonly sorting = signal(false);
  protected readonly filtering = signal(false);
  protected readonly typed = signal<Record<string, Typed>>({});
  /** What was typed, applied a moment later where the table is big, so that typing never waits on it. */
  private readonly applied = signal<Record<string, Typed>>({});
  protected readonly filters = computed(() => typedFilters(this.applied(), new Map((this.table()?.columns ?? []).map((c) => [c.key, c.kind] as const))));
  protected readonly order = computed(() => {
    const t = this.table();
    if (!t) return new Uint32Array();
    const filters = this.filters();
    return sortIndex(t, this.sort(), filters.length ? filterIndex(t, filters) : undefined);
  });
  protected readonly n = computed(() => this.order().length);

  // A new table or order clears what was selected, since it no longer points at the same rows.
  protected readonly selected = linkedSignal<Uint32Array, Span | undefined>({ source: this.order, computation: () => undefined });
  private readonly anchor = linkedSignal<Uint32Array, number | undefined>({ source: this.order, computation: () => undefined });
  protected readonly active = linkedSignal<readonly [number, number], { readonly row: number; readonly col: number }>({
    source: () => [this.n(), this.table()?.columns.length ?? 0] as const,
    computation: ([n, cols], was) => ({ row: Math.min(was?.value.row ?? 0, Math.max(0, n - 1)), col: Math.min(was?.value.col ?? 0, Math.max(0, cols - 1)) }),
  });
  protected readonly top = signal(0);
  protected readonly visible = computed(() => {
    const first = Math.max(0, Math.floor(this.top() / ROW) - OVERSCAN);
    const last = Math.min(this.n(), Math.ceil((this.top() + this.height()) / ROW) + OVERSCAN);
    return Array.from({ length: Math.max(0, last - first) }, (_, i) => first + i);
  });

  /** New fields can take a sorted column away; what is left keeps its order. */
  protected readonly sorted = computed(() =>
    this.sort().flatMap((k) => {
      const c = this.table()?.columns.find((c) => c.key === k.key);
      return c ? [{ c, k }] : [];
    }),
  );
  protected readonly rest = computed(() => (this.table()?.columns ?? []).filter((c) => !this.sorted().some((x) => x.c === c)));
  protected readonly said = computed(() => {
    const sorted = this.sorted();
    if (sorted.length) return `Sorted by ${sorted.map(({ c, k }) => `${c.label}, ${wayWords(c, k.direction)}`).join("; then ")}`;
    return this.sort() === UNSORTED ? "" : "Not sorted";
  });
  protected readonly heads = computed(() =>
    (this.table()?.columns ?? []).map((c) => {
      const sorted = this.sorted();
      const nth = sorted.findIndex((x) => x.c === c);
      const on = sorted[nth]?.k.direction;
      return { c, nth, on, place: on && sorted.length > 1 ? `Sort key ${nth + 1} of ${sorted.length}, ${wayWords(c, on)}` : undefined };
    }),
  );

  /** Column widths the reader set; a column without one shares the room that is left. */
  protected readonly widths = signal<Record<string, number>>({});
  protected drag: { readonly key: string; readonly x: number; readonly w: number; readonly rtl: boolean } | undefined;
  /** While filtering, a figure column keeps room for its lowest and highest boxes. */
  private readonly room = (c: Column) => (this.filtering() && c.kind === "measure" && c.semantic !== "time" ? COL_RANGE : COL_AUTO);
  protected readonly template = computed(() => (this.table()?.columns ?? []).map((c) => (this.widths()[c.key] ? `${this.widths()[c.key]}px` : `minmax(${this.room(c)}px, 1fr)`)).join(" "));
  protected readonly least = computed(() => (this.table()?.columns ?? []).reduce((sum, c) => sum + (this.widths()[c.key] ?? this.room(c)), 0));

  protected readonly picked = computed(() => {
    const s = this.selected();
    return s && this.order().subarray(s.from, s.to + 1);
  });
  private readonly measures = computed(() => (this.table()?.columns ?? []).filter((c) => c.kind === "measure" && c.semantic !== "time" && c.semantic !== "year"));
  protected readonly totals = computed(() => {
    const [t, rows] = [this.table(), this.picked()];
    return t && rows ? this.measures().map((c) => ({ key: c.key, label: c.label, text: totalText(c, summarize(t, c.key, rows)) })) : [];
  });

  constructor() {
    effect((cleanup) => {
      const typed = this.typed();
      if ((this.table()?.rowCount ?? 0) < BIG || Object.keys(typed).length === 0) {
        this.applied.set(typed);
        return;
      }
      const timer = setTimeout(() => this.applied.set(typed), PAUSE_MS);
      cleanup(() => clearTimeout(timer));
    });
  }

  protected isSelected(r: number): boolean {
    const s = this.selected();
    return s !== undefined && r >= s.from && r <= s.to;
  }

  protected go(row: number, col: number, extend: boolean): void {
    const r = Math.max(0, Math.min(this.n() - 1, row));
    const c = Math.max(0, Math.min((this.table()?.columns.length ?? 0) - 1, col));
    const from = extend ? (this.anchor() ?? this.active().row) : undefined;
    this.active.set({ row: r, col: c });
    this.anchor.set(from);
    if (from !== undefined) this.selected.set({ from: Math.min(from, r), to: Math.max(from, r) });
    const el = this.body()?.nativeElement;
    if (!el) return;
    const y = r * ROW;
    if (y < el.scrollTop) el.scrollTop = y;
    else if (y + ROW > el.scrollTop + el.clientHeight) el.scrollTop = y + ROW - el.clientHeight;
    // The row may only now be on its way into the page.
    this.top.set(el.scrollTop);
    afterNextRender({ write: () => el.querySelector<HTMLElement>(`[data-cell="${r}:${c}"]`)?.focus({ preventScroll: true }) }, { injector: this.injector });
  }

  protected keys(e: KeyboardEvent): void {
    const page = Math.max(1, Math.floor(this.height() / ROW) - 1);
    const { row, col } = this.active();
    const moves: Record<string, readonly [number, number]> = { ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowRight: [0, 1], ArrowLeft: [0, -1], PageDown: [page, 0], PageUp: [-page, 0] };
    const m = moves[e.key];
    if (m) this.go(row + m[0], col + m[1], e.shiftKey && m[0] !== 0);
    else if (e.key === "Home") this.go(e.ctrlKey ? 0 : row, 0, false);
    else if (e.key === "End") this.go(e.ctrlKey ? this.n() - 1 : row, Infinity, false);
    else if (e.key === "Escape" && this.selected()) this.selected.set(undefined);
    else if ((e.key === "a" || e.key === "A") && (e.ctrlKey || e.metaKey)) this.selected.set({ from: 0, to: this.n() - 1 });
    else return;
    e.preventDefault();
  }

  protected ask(): void {
    const [t, rows, ask] = [this.table(), this.picked(), this.onAsk()];
    if (!t || !rows || !ask) return;
    const head = t.columns[0]!;
    const span = rows.length === 1 ? cellText(head, rows[0]!) : `${count(rows.length)} rows, from ${cellText(head, rows[0]!)} to ${cellText(head, rows[rows.length - 1]!)}`;
    const filters = this.filters();
    ask(askAbout({ sourceId: t.id, title: this.title(), span, rows: rows.length, fields: this.measures().map((c) => ({ id: c.key, label: c.label })), figures: this.totals(), ...(filters.length ? { filters: filters.map((f) => filterText(t, f)) } : {}) }, { includeFigures: this.includeFigures() }));
  }

  protected type(key: string, part: keyof Typed, value: string): void {
    this.typed.update((t) => ({ ...t, [key]: { ...t[key], [part]: value } }));
  }
  protected press(c: Column, e: MouseEvent): void {
    this.sort.update((sort) => pressSort(sort, c, e.shiftKey || e.ctrlKey || e.metaKey));
  }
  protected turn(k: SortKey): void {
    this.sort.update((sort) => sort.map((x) => (x === k ? { key: k.key, direction: turned(k.direction) } : x)));
  }
  protected further(select: HTMLSelectElement): void {
    const c = this.rest().find((c) => c.key === select.value);
    if (c) this.sort.set([...this.sorted().map((x) => x.k), { key: c.key, direction: firstWay(c) }]);
    select.value = "";
  }
  protected drop(i: number): void {
    const { key } = this.sorted()[i]!.k;
    this.sort.update((sort) => sort.filter((k) => k.key !== key));
    // Its button goes with it: focus moves to the one that takes its place, or to the list of columns.
    afterNextRender(
      {
        write: () => {
          const el = this.tools()?.nativeElement;
          const drops = el?.querySelectorAll<HTMLElement>(".prg-dgrid-drop");
          (drops?.[Math.min(i, drops.length - 1)] ?? el?.querySelector("select"))?.focus();
        },
      },
      { injector: this.injector },
    );
  }

  private widthOf(key: string, el: Element): number {
    return this.widths()[key] ?? Math.round(el.closest("[role=columnheader]")?.getBoundingClientRect().width ?? COL_AUTO);
  }
  private setWidth(key: string, w: number): void {
    this.widths.update((m) => ({ ...m, [key]: Math.round(Math.min(COL_MAX, Math.max(COL_MIN, w))) }));
  }
  protected resetWidth(key: string): void {
    this.widths.update(({ [key]: _, ...rest }) => rest);
  }
  protected edgeDown(key: string, e: PointerEvent): void {
    if (e.button !== 0) return;
    const el = e.currentTarget as HTMLElement;
    e.preventDefault();
    el.setPointerCapture?.(e.pointerId);
    this.drag = { key, x: e.clientX, w: this.widthOf(key, el), rtl: rtl(el) };
  }
  protected edgeMove(e: PointerEvent): void {
    const d = this.drag;
    if (d) this.setWidth(d.key, d.w + (d.rtl ? -1 : 1) * (e.clientX - d.x));
  }
  protected edgeKeys(key: string, e: KeyboardEvent): void {
    e.stopPropagation();
    const el = e.currentTarget as HTMLElement;
    const w = this.widthOf(key, el);
    const step = e.shiftKey ? 64 : 16;
    const [wider, narrower] = rtl(el) ? ["ArrowLeft", "ArrowRight"] : ["ArrowRight", "ArrowLeft"];
    if (e.key === wider) this.setWidth(key, w + step);
    else if (e.key === narrower) this.setWidth(key, w - step);
    else if (e.key === "Home") this.setWidth(key, COL_MIN);
    else if (e.key === "End") this.setWidth(key, COL_MAX);
    else if (e.key === "Enter" || e.key === "Escape") this.resetWidth(key);
    else return;
    e.preventDefault();
  }
}
