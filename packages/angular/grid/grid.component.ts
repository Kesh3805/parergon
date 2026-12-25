import { NgTemplateOutlet } from "@angular/common";
import { afterEveryRender, afterNextRender, ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, Injector, input, linkedSignal, signal, untracked, viewChild, type DoCheck, type OnDestroy, type TemplateRef } from "@angular/core";
import { PrgScope } from "@parergon/angular";
import { askAbout, cellText, columnize, columnRoom, filterIndex, filterText, firstWay, identify, pressSort, rowPlaces, searchIndex, sortIndex, spanText, summarize, totalText, turned, typedFilters, wayWords, type AskContext, type Column, type ColumnSource, type ColumnTable, type GridField, type MissingWords, type RowIds, type RowKey, type SortKey, type Typed } from "@parergon/core/grid";

const ROW = 40;
const OVERSCAN = 6;
const COL_MIN = 72;
const COL_MAX = 640;
const COL_AUTO = 120;
const COL_RANGE = 200;
/** The room a control in front of a row takes. */
const LEAD = 36;
/** Up to here Tab reaches every row's controls. In a longer table it reaches those of the row in use. */
const TABBABLE = 100;
/** The height of an open row's details before they are measured. */
const DETAILS = 64;
/** From this many rows on, a filter waits for a pause in the typing. */
const BIG = 5_000;
const PAUSE_MS = 120;
/** Before anyone has sorted: there is nothing to announce yet. */
const UNSORTED: readonly SortKey[] = [];

const count = (n: number) => n.toLocaleString("en-US");
const rtl = (el: Element) => getComputedStyle(el).direction === "rtl";
let grids = 0;

const NONE: ReadonlySet<RowKey> = new Set();
const EMPTY = new Uint32Array();

/** What the grid shows now. `workOut(view.table, "cost", view.rows, "sum")` is a total of just that. */
export interface GridView {
  readonly table: ColumnTable;
  /** The rows the search and the filters leave, in the order shown, as row numbers in the data. */
  readonly rows: Uint32Array;
  /** The selected rows, those the filters hide among them. */
  readonly selected: Uint32Array;
}

/** The grid's own words, for another language or another way to say it. */
export interface GridLabels {
  readonly search: string;
  /** The name of a header's button. Without it, the button is named by its column. */
  readonly sortBy: (column: string) => string;
  readonly select: (row: string) => string;
  readonly details: (row: string) => string;
  readonly selected: (count: number) => string;
}

/**
 * Shows a column table a window at a time: only the rows in view are in the page, so a hundred thousand
 * rows scroll like ten. It follows the ARIA grid pattern: one cell takes focus, the arrow keys move it,
 * Home and End go along a row, Page Up and Down by a screen. A header sorts, and with Shift sorts within
 * the columns before it; the Sort button does the same without a mouse or a modifier key. Shift with a
 * click or an arrow selects rows, which are totalled where they can be and can be asked about.
 *
 * With `rowId` a row is a record and not a place in a list: what the reader selected, opened, focused and scrolled to
 * stays with it while the data is sorted, filtered, reordered or replaced, and goes when the record goes.
 */
@Component({
  selector: "parergon-grid",
  hostDirectives: [PrgScope],
  imports: [NgTemplateOutlet],
  // Its `id` names the table, for the question; it is not an attribute of the page.
  host: { "[attr.id]": "null", style: "display: block" },
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (table(); as t) {
      <section class="prg-dgrid" [attr.aria-labelledby]="uid">
        <header class="prg-dgrid-head">
          <h3 [id]="uid">{{ title() }}</h3>
          <span class="prg-dgrid-tools">
            <span class="prg-dgrid-count" aria-live="polite">{{ narrowed() ? count(n()) + " of " + count(t.rowCount) + " rows" : count(n()) + (n() === 1 ? " row" : " rows") }}</span>
            @if (narrowed()) { <button type="button" class="prg-dgrid-tool" (click)="typed.set({}); sought.set('')">Clear filters</button> }
            <button type="button" class="prg-dgrid-tool" [attr.aria-expanded]="sorting()" [attr.aria-controls]="sorting() ? uid + '-sort' : null" (click)="sorting.set(!sorting())">Sort</button>
            <button type="button" class="prg-dgrid-tool" [attr.aria-pressed]="filtering()" [attr.aria-controls]="filtering() ? uid + '-filters' : null" (click)="filtering.set(!filtering())">Filter</button>
          </span>
        </header>
        @if (search() || boxes()) {
          <div class="prg-dgrid-find">
            @if (search()) { <input #find type="search" [attr.placeholder]="say().search" [attr.aria-label]="say().search" [value]="sought()" (input)="sought.set(find.value)" /> }
            @if (boxes()) { <span class="prg-dgrid-chosen" aria-live="polite">{{ say().selected(picked()?.length ?? 0) }}</span> }
          </div>
        }
        @if (summary(); as above) { <ng-container [ngTemplateOutlet]="above" [ngTemplateOutletContext]="{ $implicit: view() }" /> }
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
              @if (lead()) { <span [style.grid-column]="'span ' + lead()"></span> }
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
          <div class="prg-dgrid-frame" role="grid" [attr.aria-labelledby]="uid" [attr.aria-rowcount]="n() + 1" [attr.aria-colcount]="t.columns.length + lead()" aria-multiselectable="true" (keydown)="keys($event)">
            <div class="prg-dgrid-row prg-dgrid-columns" role="row" aria-rowindex="1" [style.grid-template-columns]="template()" [style.min-width.px]="least()">
              @if (boxes()) { <div role="columnheader" aria-colindex="1"><span class="prg-sr">Selection</span></div> }
              @if (opens()) { <div role="columnheader" [attr.aria-colindex]="lead()"><span class="prg-sr">Details</span></div> }
              @for (h of heads(); track h.c.key; let k = $index) {
                <!-- Only one header may say it is sorted. The first key does; the others say their place in words. -->
                <div role="columnheader" [attr.aria-colindex]="k + 1 + lead()" [attr.aria-sort]="h.nth === 0 ? h.on : h.nth > 0 ? null : 'none'" [attr.aria-labelledby]="uid + '-c' + k" [attr.data-align]="h.c.kind === 'measure' ? 'end' : 'start'">
                  <button type="button" [attr.aria-label]="labels()?.sortBy?.(h.c.label) ?? null" [attr.aria-describedby]="h.place ? uid + '-n' + k : null" (click)="press(h.c, $event)">
                    <span class="prg-dgrid-name" [id]="uid + '-c' + k">{{ h.c.label }}</span>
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
            <div #body class="prg-dgrid-body" role="rowgroup" [style.height.px]="room()" [style.min-width.px]="least()" (scroll)="top.set(body.scrollTop)">
              <div [style.height.px]="total()" style="position: relative">
                @for (r of visible(); track idAt(order()[r]!)) {
                  <div class="prg-dgrid-row" role="row" [attr.aria-rowindex]="r + 2" [attr.aria-selected]="isSelected(r)" [style.grid-template-columns]="template()" [style.transform]="'translateY(' + places().yOf(r) + 'px)'">
                    @if (boxes()) {
                      <div role="gridcell" aria-colindex="1" class="prg-dgrid-lead"><input type="checkbox" class="prg-dgrid-box" [attr.aria-label]="say().select(nameOf(r))" [checked]="isSelected(r)" [attr.tabindex]="reach(r)" (change)="flip(chosen, r)" /></div>
                    }
                    @if (opens()) {
                      <div role="gridcell" [attr.aria-colindex]="lead()" class="prg-dgrid-lead"><button type="button" class="prg-dgrid-more" [attr.aria-label]="say().details(nameOf(r))" [attr.aria-expanded]="isOpen(r)" [attr.tabindex]="reach(r)" (click)="flip(opened, r)"></button></div>
                    }
                    @for (c of t.columns; track c.key; let k = $index) {
                      <div role="gridcell" [attr.aria-colindex]="k + 1 + lead()" [attr.data-cell]="r + ':' + k" [attr.data-align]="c.kind === 'measure' ? 'end' : 'start'" [attr.data-none]="c.kind === 'measure' && c.missing[order()[r]!] ? '' : null" [attr.tabindex]="here().row === r && here().col === k ? 0 : -1" (click)="go(r, k, $event.shiftKey)">{{ text(c, order()[r]!) }}</div>
                    }
                  </div>
                  @if (opens() && isOpen(r)) {
                    <div class="prg-dgrid-open" role="row" [style.transform]="'translateY(' + (places().yOf(r) + rowHeight) + 'px)'">
                      <div role="gridcell" [attr.aria-colspan]="t.columns.length + lead()" [attr.data-open]="idAt(order()[r]!)">
                        <div class="prg-dgrid-details"><ng-container [ngTemplateOutlet]="details()!" [ngTemplateOutletContext]="{ $implicit: order()[r]! }" /></div>
                      </div>
                    </div>
                  }
                }
              </div>
            </div>
          </div>
        </div>
        @if (n() === 0) { <p class="prg-dgrid-empty" role="note">No rows match these filters.</p> }
        @if (picked(); as rows) {
          <footer class="prg-dgrid-pick" aria-live="polite">
            <span>
              @if (!boxes()) { <b>{{ say().selected(rows.length) }}</b> }
              @if (hidden().length) { <span>{{ count(hidden().length) }} of them hidden by the filter</span> }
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
export class ParergonGrid implements DoCheck, OnDestroy {
  /** Names the table in the question that is asked. */
  readonly id = input.required<string>();
  readonly title = input.required<string>();
  readonly fields = input.required<readonly GridField[]>();
  /** Rows, or a column table such as an Apache Arrow table (`ColumnSource`), passed as it is. */
  readonly data = input.required<readonly unknown[] | ColumnSource | unknown>();
  /** The most height the rows take, in pixels, before they scroll. "all" puts every row in the page. */
  readonly height = input<number | "all">(360);
  /** The field that says which record a row is. With it, the reader's selection, open rows, focus and place follow the record. */
  readonly rowId = input<string>();
  /** A box in front of each row to select it. Needs `rowId`. */
  readonly checkboxes = input(false);
  /** What a row opens to show, given its place in the data as `let-row`. Needs `rowId`. */
  readonly details = input<TemplateRef<{ $implicit: number }>>();
  /** One box that finds text in any column. */
  readonly search = input(false);
  /** Words for cells with no figure: `{ null: "Not reported", withheld: "Withheld" }`. */
  readonly words = input<MissingWords>();
  /** Drawn above the rows from what they show, given a `GridView` as `let-view`, so the two never disagree. */
  readonly summary = input<TemplateRef<{ $implicit: GridView }>>();
  readonly labels = input<Partial<GridLabels>>();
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

  private readonly result = computed(() => columnize(this.id(), this.fields(), this.data(), this.words()));
  protected readonly table = computed(() => {
    const r = this.result();
    return r.ok ? r.table : undefined;
  });
  protected readonly refused = computed(() => {
    const r = this.result();
    return r.ok ? "" : r.reason;
  });

  private readonly known = computed<RowIds | undefined>(() => {
    const [rowId, t] = [this.rowId(), this.table()];
    return rowId && t ? identify(this.data(), rowId, t.rowCount) : undefined;
  });
  protected readonly boxes = computed(() => Boolean(this.checkboxes() && this.known()));
  protected readonly opens = computed(() => Boolean(this.details() && this.known()));
  protected readonly lead = computed(() => Number(this.boxes()) + Number(this.opens()));
  protected readonly say = computed((): GridLabels => ({ search: `Search ${this.title()}`, sortBy: (c) => c, select: (r) => `Select ${r}`, details: (r) => `Details for ${r}`, selected: (n) => `${count(n)} selected`, ...this.labels() }));

  protected readonly sort = signal(UNSORTED);
  protected readonly sorting = signal(false);
  protected readonly filtering = signal(false);
  protected readonly typed = signal<Record<string, Typed>>({});
  protected readonly sought = signal("");
  private readonly seeking = signal("");
  /** What was typed, applied a moment later where the table is big, so that typing never waits on it. */
  private readonly applied = signal<Record<string, Typed>>({});
  protected readonly filters = computed(() => typedFilters(this.applied(), new Map((this.table()?.columns ?? []).map((c) => [c.key, c.kind] as const))));
  protected readonly order = computed(() => {
    const t = this.table();
    if (!t) return new Uint32Array();
    const filters = this.filters();
    const kept = filters.length ? filterIndex(t, filters) : undefined;
    return sortIndex(t, this.sort(), this.seeking().trim() ? searchIndex(t, this.seeking(), kept) : kept);
  });
  protected readonly n = computed(() => this.order().length);

  protected readonly narrowed = computed(() => this.filters().length > 0 || this.seeking().trim() !== "");

  /** Without ids, new data has new rows, and nothing the reader did can be about them. */
  private readonly rows = computed(() => this.known() ?? this.data());
  private readonly kept = (was: ReadonlySet<RowKey> | undefined): ReadonlySet<RowKey> => {
    const known = this.known();
    return was?.size && known ? new Set([...was].filter((id) => known.at.has(id))) : NONE;
  };
  // A record that is gone takes its selection and its open row with it.
  protected readonly chosen = linkedSignal<unknown, ReadonlySet<RowKey>>({ source: this.rows, computation: (_, was) => this.kept(was?.value) });
  protected readonly opened = linkedSignal<unknown, ReadonlySet<RowKey>>({ source: this.rows, computation: (_, was) => this.kept(was?.value) });
  private readonly anchor = linkedSignal<Uint32Array, number | undefined>({ source: this.order, computation: () => undefined });
  private readonly active = signal<{ readonly id?: RowKey; readonly row: number; readonly col: number }>({ row: 0, col: 0 });
  /** Where the row in use is now. */
  private readonly place = computed(() => {
    const { id } = this.active();
    return id === undefined ? -1 : this.placeOf(id);
  });
  protected readonly here = computed(() => {
    const { row, col } = this.active();
    return { row: this.place() < 0 ? Math.min(row, Math.max(0, this.n() - 1)) : this.place(), col: Math.min(col, Math.max(0, (this.table()?.columns.length ?? 0) - 1)) };
  });

  private readonly tall = signal<ReadonlyMap<RowKey, number>>(new Map());
  /** Where each row is. Only rows that are open are not all of one height. */
  protected readonly places = computed(() => {
    const open = this.opens()
      ? [...this.opened()].flatMap((id) => {
          const at = this.placeOf(id);
          return at < 0 ? [] : [{ id, at, h: this.tall().get(id) ?? DETAILS }];
        })
      : [];
    return rowPlaces(open.sort((a, b) => a.at - b.at), ROW);
  });
  protected readonly total = computed(() => this.places().yOf(this.n()));
  protected readonly room = computed(() => {
    const height = this.height();
    return height === "all" ? this.total() : Math.min(height, this.total());
  });
  protected readonly top = signal(0);
  protected readonly visible = computed(() => {
    const all = this.height() === "all";
    const { rowAt } = this.places();
    const first = all ? 0 : Math.max(0, rowAt(this.top()) - OVERSCAN);
    const last = all ? this.n() : Math.min(this.n(), rowAt(this.top() + this.room()) + 1 + OVERSCAN);
    const rows = Array.from({ length: Math.max(0, last - first) }, (_, i) => first + i);
    // The row in use stays in the page wherever it goes, so it never loses focus.
    const place = this.place();
    return place >= 0 && place < first ? [place, ...rows] : place >= last ? [...rows, place] : rows;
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
  private readonly needs = linkedSignal<ColumnTable | undefined, ReadonlyMap<string, number>>({ source: this.table, computation: (t, was) => (t ? columnRoom(t, was?.value) : (was?.value ?? new Map())) });
  /** While filtering, a figure column keeps room for its lowest and highest boxes. */
  private readonly asks = (c: Column) => (this.filtering() && c.kind === "measure" && c.semantic !== "time" ? COL_RANGE : (this.needs().get(c.key) ?? COL_AUTO));
  protected readonly template = computed(() => `${LEAD}px `.repeat(this.lead()) + (this.table()?.columns ?? []).map((c) => (this.widths()[c.key] ? `${this.widths()[c.key]}px` : `minmax(${this.asks(c)}px, 1fr)`)).join(" "));
  protected readonly least = computed(() => (this.table()?.columns ?? []).reduce((sum, c) => sum + (this.widths()[c.key] ?? this.asks(c)), this.lead() * LEAD));

  private readonly seen = computed(() => (this.chosen().size ? this.order().filter((source) => this.chosen().has(this.idAt(source))) : EMPTY));
  protected readonly hidden = computed(() => {
    const [chosen, seen] = [this.chosen(), this.seen()];
    if (chosen.size <= seen.length) return [];
    const shown = new Set(seen);
    return [...chosen].map((id) => this.sourceOf(id)).filter((source): source is number => source !== undefined && !shown.has(source));
  });
  /** In the order shown, then those that are hidden. */
  protected readonly picked = computed(() => (this.seen().length + this.hidden().length ? Uint32Array.from([...this.seen(), ...this.hidden()]) : undefined));
  protected readonly view = computed((): GridView => ({ table: this.table()!, rows: this.order(), selected: this.picked() ?? EMPTY }));
  private readonly measures = computed(() => (this.table()?.columns ?? []).filter((c) => c.kind === "measure" && c.semantic !== "time" && c.semantic !== "year"));
  protected readonly totals = computed(() => {
    const [t, rows] = [this.table(), this.picked()];
    return t && rows ? this.measures().map((c) => ({ key: c.key, label: c.label, text: totalText(c, summarize(t, c.key, rows)) })) : [];
  });

  private focused: Element | null = null;
  private firstSeen: { readonly table: unknown; readonly id: RowKey; readonly by: number } | undefined;
  private watched = new Set<Element>();
  private readonly sizes = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(() => this.measureOpen());

  /** New data comes before the rows move, and a browser takes focus from what is moved. */
  ngDoCheck(): void {
    this.focused = typeof document === "undefined" ? null : document.activeElement;
  }
  ngOnDestroy(): void {
    this.sizes?.disconnect();
  }

  constructor() {
    afterEveryRender({
      write: () => {
        const el = this.body()?.nativeElement;
        if (!el) return;
        const had = this.focused;
        this.focused = null;
        if (had instanceof HTMLElement && document.activeElement === document.body && el.contains(had)) had.focus({ preventScroll: true });
        untracked(() => {
          this.keepPlace(el);
          const open = new Set(el.querySelectorAll("[data-open]"));
          for (const old of this.watched) if (!open.has(old)) this.sizes?.unobserve(old);
          for (const now of open) if (!this.watched.has(now)) this.sizes?.observe(now);
          this.watched = open;
          if (open.size) this.measureOpen();
        });
      },
    });
    effect((cleanup) => {
      const sought = this.sought();
      if ((this.table()?.rowCount ?? 0) < BIG || sought === "") {
        this.seeking.set(sought);
        return;
      }
      const timer = setTimeout(() => this.seeking.set(sought), PAUSE_MS);
      cleanup(() => clearTimeout(timer));
    });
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

  /** New data leaves the row at the top of the scrolled rows where it was. A new sort or filter does not. */
  private keepPlace(el: HTMLElement): void {
    if (!this.known()) return;
    const { yOf, rowAt } = this.places();
    const was = this.firstSeen;
    if (was && was.table !== this.table() && el.scrollTop > 0) {
      const now = this.placeOf(was.id);
      if (now >= 0) el.scrollTop = yOf(now) + was.by;
    }
    const row = Math.min(rowAt(el.scrollTop), this.n() - 1);
    this.firstSeen = row < 0 ? undefined : { table: this.table(), id: this.idAt(this.order()[row]!), by: el.scrollTop - yOf(row) };
  }
  private measureOpen(): void {
    const was = untracked(this.tall);
    const now = new Map(was);
    for (const el of this.watched) now.set(el.getAttribute("data-open")!, Math.ceil(el.getBoundingClientRect().height));
    if ([...now].some(([id, h]) => was.get(id) !== h)) this.tall.set(now);
  }

  protected idAt(source: number): RowKey {
    return this.known()?.ids[source] ?? source;
  }
  private sourceOf(id: RowKey): number | undefined {
    const known = this.known();
    return known ? known.at.get(id) : (id as number) < (this.table()?.rowCount ?? 0) ? (id as number) : undefined;
  }
  private placeOf(id: RowKey): number {
    const source = this.sourceOf(id);
    return source === undefined ? -1 : this.order().indexOf(source);
  }
  protected nameOf(r: number): string {
    const row = this.order()[r]!;
    return cellText(this.table()!.columns[0]!, row) || `row ${row + 1}`;
  }
  protected isSelected(r: number): boolean {
    return this.chosen().size > 0 && this.chosen().has(this.idAt(this.order()[r]!));
  }
  protected isOpen(r: number): boolean {
    return this.opened().has(this.idAt(this.order()[r]!));
  }
  protected reach(r: number): number {
    return this.n() <= TABBABLE || this.here().row === r ? 0 : -1;
  }
  protected flip(set: typeof this.chosen, r: number): void {
    const id = this.idAt(this.order()[r]!);
    set.update((s) => (s.has(id) ? new Set([...s].filter((x) => x !== id)) : new Set([...s, id])));
  }

  protected go(row: number, col: number, extend: boolean): void {
    const r = Math.max(0, Math.min(this.n() - 1, row));
    const c = Math.max(0, Math.min((this.table()?.columns.length ?? 0) - 1, col));
    const n = this.n();
    const from = extend && n ? Math.min(this.anchor() ?? this.here().row, n - 1) : undefined;
    this.active.set(n ? { id: this.idAt(this.order()[r]!), row: r, col: c } : { row: r, col: c });
    this.anchor.set(from);
    if (from !== undefined) this.chosen.set(new Set(Array.from(this.order().subarray(Math.min(from, r), Math.max(from, r) + 1), (i) => this.idAt(i))));
    const el = this.body()?.nativeElement;
    if (!el) return;
    const y = this.places().yOf(r);
    if (y < el.scrollTop) el.scrollTop = y;
    else if (y + ROW > el.scrollTop + el.clientHeight) el.scrollTop = y + ROW - el.clientHeight;
    // The row may only now be on its way into the page.
    this.top.set(el.scrollTop);
    afterNextRender({ write: () => el.querySelector<HTMLElement>(`[data-cell="${r}:${c}"]`)?.focus({ preventScroll: true }) }, { injector: this.injector });
  }

  protected keys(e: KeyboardEvent): void {
    // A box or a button in a row has keys of its own.
    if (!(e.target as HTMLElement).dataset["cell"]) return;
    const height = this.height();
    const page = Math.max(1, Math.floor((height === "all" ? 360 : height) / ROW) - 1);
    const { row, col } = this.here();
    const moves: Record<string, readonly [number, number]> = { ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowRight: [0, 1], ArrowLeft: [0, -1], PageDown: [page, 0], PageUp: [-page, 0] };
    const m = moves[e.key];
    if (m) this.go(row + m[0], col + m[1], e.shiftKey && m[0] !== 0);
    else if (e.key === "Home") this.go(e.ctrlKey ? 0 : row, 0, false);
    else if (e.key === "End") this.go(e.ctrlKey ? this.n() - 1 : row, Infinity, false);
    else if (e.key === "Escape" && this.chosen().size) this.chosen.set(NONE);
    else if (e.key === " " && this.boxes() && this.n()) this.flip(this.chosen, row);
    else if (e.key === "Enter" && this.opens() && this.n()) this.flip(this.opened, row);
    else if ((e.key === "a" || e.key === "A") && (e.ctrlKey || e.metaKey)) this.chosen.set(new Set(Array.from(this.order(), (i) => this.idAt(i))));
    else return;
    e.preventDefault();
  }

  protected ask(): void {
    const [t, rows, ask] = [this.table(), this.picked(), this.onAsk()];
    if (!t || !rows || !ask) return;
    const span = spanText(t, this.order(), rows);
    const filters = this.filters();
    ask(askAbout({ sourceId: t.id, title: this.title(), span, rows: rows.length, fields: this.measures().map((c) => ({ id: c.key, label: c.label })), figures: this.totals(), ...(filters.length ? { filters: filters.map((f) => filterText(t, f)) } : {}) }, { includeFigures: this.includeFigures() }));
  }

  protected type(key: string, part: keyof Typed, value: string): void {
    this.typed.update((t) => ({ ...t, [key]: { ...t[key], [part]: value } }));
  }
  protected press(c: Column, e: MouseEvent): void {
    // Another order is read from its top.
    this.active.set({ row: 0, col: 0 });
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
