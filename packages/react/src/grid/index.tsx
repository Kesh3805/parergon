"use client";
/**
 * The analytical workspace in React (ADR-041). `ParergonGrid` shows a column table a window at a time:
 * only the rows in view are in the page, so a hundred thousand rows scroll like ten. It follows the
 * ARIA grid pattern: one cell takes focus, the arrow keys move it, Home and End go along a row,
 * Page Up and Down by a screen, a header sorts, and with Shift sorts within the columns before it; the
 * Sort button does the same without a mouse or a modifier key. Shift with a click or an arrow selects rows; the
 * selection is totalled where it can be, and can be handed to the host as a question.
 *
 * With `rowId` a row is a record and not a place in a list: what the reader selected, opened, focused and scrolled to
 * stays with it while the data is sorted, filtered, reordered or replaced, and goes when the record goes.
 */
import { askAbout, cellText, columnize, columnRoom, filterIndex, filterText, firstWay, identify, pressSort, rowPlaces, searchIndex, sortIndex, spanText, summarize, totalText, turned, typedFilters, wayWords, type AskContext, type Column, type ColumnSource, type ColumnTable, type GridField, type MissingWords, type RowKey, type SortKey, type Typed } from "@parergon/core/grid";
import { Fragment, useCallback, useDeferredValue, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { KeepFocus } from "../keep.js";
import { useParergon } from "../provider.js";

export * from "@parergon/core/grid";
export { KeepPlace, type KeepPlaceProps } from "../keep.js";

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

export interface ParergonGridProps {
  readonly id: string;
  readonly title: string;
  readonly fields: readonly GridField[];
  /** Rows, or a column table such as an Apache Arrow table (`ColumnSource`), passed as it is. */
  readonly data: readonly unknown[] | ColumnSource | unknown;
  /** The most height the rows take, in pixels, before they scroll. Default 360. "all" puts every row in the page. */
  readonly height?: number | "all";
  /** The field that says which record a row is. With it, the reader's selection, open rows, focus and place follow the record. */
  readonly rowId?: string;
  /** A box in front of each row to select it. Needs `rowId`. */
  readonly checkboxes?: boolean;
  /** What a row opens to show, given its place in the data. Needs `rowId`. */
  readonly details?: (row: number) => ReactNode;
  /** One box that finds text in any column. */
  readonly search?: boolean;
  /** Words for cells with no figure: `{ null: "Not reported", withheld: "Withheld" }`. */
  readonly words?: MissingWords;
  /** Drawn above the rows from what they show, such as totals or a chart, so the two never disagree. */
  readonly summary?: (view: GridView) => ReactNode;
  readonly labels?: Partial<GridLabels>;
  /** Called with a question about the selected rows. Without it, there is no Ask button. */
  readonly onAsk?: (ask: AskContext) => void;
  /** Send the selection's totals to the model as well as its shape. Default false. */
  readonly includeFigures?: boolean;
}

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

const NONE: ReadonlySet<RowKey> = new Set();
const EMPTY = new Uint32Array();
const without = (set: ReadonlySet<RowKey>, gone: (id: RowKey) => boolean): ReadonlySet<RowKey> => ([...set].some(gone) ? new Set([...set].filter((id) => !gone(id))) : set);
const toggled = (set: ReadonlySet<RowKey>, id: RowKey): ReadonlySet<RowKey> => (set.has(id) ? without(set, (x) => x === id) : new Set([...set, id]));

/** An open row's details, which say how tall they are. */
function Details({ id, top, cols, onSize, children }: { readonly id: RowKey; readonly top: number; readonly cols: number; readonly onSize: (id: RowKey, height: number) => void; readonly children: ReactNode }): ReactNode {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const tell = () => onSize(id, Math.ceil(el.getBoundingClientRect().height));
    tell();
    const watch = new ResizeObserver(tell);
    watch.observe(el);
    return () => watch.disconnect();
  }, [id, onSize]);
  return (
    <div className="prg-dgrid-open" role="row" style={{ transform: `translateY(${top}px)` }}>
      <div ref={box} role="gridcell" aria-colspan={cols}>
        <div className="prg-dgrid-details">{children}</div>
      </div>
    </div>
  );
}

/** Before anyone has sorted: there is nothing to announce yet. */
const UNSORTED: readonly SortKey[] = [];

export function ParergonGrid({ id, title, fields, data, height = 360, rowId, checkboxes, details, search, words, summary, labels, onAsk, includeFigures = false }: ParergonGridProps): ReactNode {
  const { theme, brandStyle, brandName, motion } = useParergon();
  // Fields and words are often written in place, new at every render, so they are told apart by what they say.
  const spec = JSON.stringify([fields, words]);
  const result = useMemo(() => columnize(id, fields, data, words), [id, spec, data]);
  const table = result.ok ? result.table : undefined;
  const known = useMemo(() => (rowId && table ? identify(data, rowId, table.rowCount) : undefined), [rowId, data, table]);
  const idAt = (source: number): RowKey => known?.ids[source] ?? source;
  const sourceOf = (id: RowKey): number | undefined => (known ? known.at.get(id) : (id as number) < (table?.rowCount ?? 0) ? (id as number) : undefined);
  const [sort, setSort] = useState(UNSORTED);
  const [active, setActive] = useState<{ readonly id?: RowKey; readonly row: number; readonly col: number }>({ row: 0, col: 0 });
  const [anchor, setAnchor] = useState<number | null>(null);
  const [chosen, setChosen] = useState(NONE);
  const [opened, setOpened] = useState(NONE);
  const [tall, setTall] = useState<ReadonlyMap<RowKey, number>>(new Map());
  const [top, setTop] = useState(0);
  const body = useRef<HTMLDivElement>(null);
  const label = useId();
  // Filters in the header: typed at once, applied a moment later, so typing never waits on a big table.
  const [filtering, setFiltering] = useState(false);
  const [sorting, setSorting] = useState(false);
  const tools = useRef<HTMLDivElement>(null);
  const [typed, setTyped] = useState<Record<string, Typed>>({});
  const [sought, setSought] = useState("");
  const deferred = useDeferredValue(typed);
  const seeking = useDeferredValue(sought);
  const kinds = useMemo(() => new Map((table?.columns ?? []).map((c) => [c.key, c.kind] as const)), [table]);
  const filters = useMemo(() => typedFilters(deferred, kinds), [deferred, kinds]);
  const order = useMemo(() => {
    if (!table) return EMPTY;
    const kept = filters.length ? filterIndex(table, filters) : undefined;
    return sortIndex(table, sort, seeking.trim() ? searchIndex(table, seeking, kept) : kept);
  }, [table, sort, filters, seeking]);
  const asked = useRef<ReadonlyMap<string, number>>(new Map());
  const needs = useMemo(() => (asked.current = table ? columnRoom(table, asked.current) : asked.current), [table]);
  // Column widths the reader set; a column without one shares the room that is left.
  const [widths, setWidths] = useState<Record<string, number>>({});
  const drag = useRef<{ key: string; x: number; w: number; rtl: boolean } | null>(null);
  const n = order.length;
  const cols = table?.columns.length ?? 0;
  const placeOf = (id: RowKey): number => {
    const source = sourceOf(id);
    return source === undefined ? -1 : order.indexOf(source);
  };

  // A record that is gone takes its selection and its open row with it. Without ids, new data has new rows.
  const read = useRef(known ?? data);
  useEffect(() => {
    if (read.current === (known ?? data)) return;
    read.current = known ?? data;
    const gone = (id: RowKey) => !known?.at.has(id);
    setChosen((c) => without(c, gone));
    setOpened((o) => without(o, gone));
  }, [known, data]);
  useEffect(() => setAnchor(null), [order]);

  // Where each row is. Only rows that are open are not all of one height.
  const open = details && known ? [...opened].flatMap((id) => { const at = placeOf(id); return at < 0 ? [] : [{ id, at, h: tall.get(id) ?? DETAILS }]; }).sort((a, b) => a.at - b.at) : [];
  const { yOf, rowAt } = rowPlaces(open, ROW);
  const total = yOf(n);
  const room = height === "all" ? total : Math.min(height, total);
  const place = active.id === undefined ? -1 : placeOf(active.id);
  const here = { row: place < 0 ? Math.min(active.row, Math.max(0, n - 1)) : place, col: Math.min(active.col, Math.max(0, cols - 1)) };

  // New data leaves the row at the top of the scrolled rows where it was. A new sort or filter does not.
  const firstSeen = useRef<{ readonly table: unknown; readonly id: RowKey; readonly by: number } | null>(null);
  useLayoutEffect(() => {
    const el = body.current;
    if (!el || !known) return;
    const was = firstSeen.current;
    if (was && was.table !== table && el.scrollTop > 0) {
      const now = placeOf(was.id);
      if (now >= 0) el.scrollTop = yOf(now) + was.by;
    }
    const row = Math.min(rowAt(el.scrollTop), n - 1);
    firstSeen.current = row < 0 ? null : { table, id: idAt(order[row]!), by: el.scrollTop - yOf(row) };
  });

  const onSize = useCallback((id: RowKey, h: number) => setTall((t) => (t.get(id) === h ? t : new Map(t).set(id, h))), []);
  const reveal = (row: number) => {
    const el = body.current;
    if (!el) return;
    const y = yOf(row);
    if (y < el.scrollTop) el.scrollTop = y;
    else if (y + ROW > el.scrollTop + el.clientHeight) el.scrollTop = y + ROW - el.clientHeight;
  };
  const focusCell = useCallback((row: number, col: number) => {
    requestAnimationFrame(() => body.current?.querySelector<HTMLElement>(`[data-cell="${row}:${col}"]`)?.focus({ preventScroll: true }));
  }, []);

  if (!table) {
    return (
      <div className="prg-message" data-parergon-theme={theme} data-parergon-brand={brandName} data-prg-motion={motion} style={brandStyle}>
        <div className="prg-dgrid" data-state="refused" role="note">
          {title} could not be shown: {result.ok ? "" : result.reason}.
        </div>
      </div>
    );
  }

  const go = (row: number, col: number, extend: boolean) => {
    const r = Math.max(0, Math.min(n - 1, row));
    const c = Math.max(0, Math.min(cols - 1, col));
    setActive(n ? { id: idAt(order[r]!), row: r, col: c } : { row: r, col: c });
    if (extend && n) {
      const from = Math.min(anchor ?? here.row, n - 1);
      setAnchor(from);
      setChosen(new Set(Array.from(order.subarray(Math.min(from, r), Math.max(from, r) + 1), idAt)));
    } else {
      setAnchor(null);
    }
    reveal(r);
    focusCell(r, c);
  };
  const flip = (set: typeof setChosen, r: number) => set((s) => toggled(s, idAt(order[r]!)));
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    // A box or a button in a row has keys of its own.
    if (!(e.target as HTMLElement).dataset["cell"]) return;
    const active = here;
    const page = Math.max(1, Math.floor((height === "all" ? 360 : height) / ROW) - 1);
    const moves: Record<string, [number, number]> = { ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowRight: [0, 1], ArrowLeft: [0, -1], PageDown: [page, 0], PageUp: [-page, 0] };
    const m = moves[e.key];
    if (m) go(active.row + m[0], active.col + m[1], e.shiftKey && m[0] !== 0);
    else if (e.key === "Home") go(e.ctrlKey ? 0 : active.row, 0, false);
    else if (e.key === "End") go(e.ctrlKey ? n - 1 : active.row, cols - 1, false);
    else if (e.key === "Escape" && chosen.size) setChosen(NONE);
    else if (e.key === " " && boxes && n) flip(setChosen, active.row);
    else if (e.key === "Enter" && opens && n) flip(setOpened, active.row);
    else if ((e.key === "a" || e.key === "A") && (e.ctrlKey || e.metaKey)) setChosen(new Set(Array.from(order, idAt)));
    else return;
    e.preventDefault();
  };

  const boxes = Boolean(checkboxes && known);
  const opens = Boolean(details && known);
  const lead = Number(boxes) + Number(opens);
  const first = height === "all" ? 0 : Math.max(0, rowAt(top) - OVERSCAN);
  const last = height === "all" ? n : Math.min(n, rowAt(top + room) + 1 + OVERSCAN);
  const visible: number[] = [];
  for (let r = first; r < last; r++) visible.push(r);
  // The row in use stays in the page wherever it goes, so it never loses focus.
  if (place >= 0 && place < first) visible.unshift(place);
  else if (place >= last) visible.push(place);
  const isSelected = (r: number) => chosen.size > 0 && chosen.has(idAt(order[r]!));
  // In the order shown, then those that are hidden.
  const seen = chosen.size ? order.filter((source) => chosen.has(idAt(source))) : EMPTY;
  const shown = chosen.size > seen.length ? new Set(seen) : undefined;
  const hidden = shown ? [...chosen].map(sourceOf).filter((source): source is number => source !== undefined && !shown.has(source)) : [];
  const picked = chosen.size && seen.length + hidden.length ? Uint32Array.from([...seen, ...hidden]) : undefined;
  const say: GridLabels = { search: `Search ${title}`, sortBy: (c) => c, select: (r) => `Select ${r}`, details: (r) => `Details for ${r}`, selected: (count) => `${count.toLocaleString("en-US")} selected`, ...labels };
  const nameOf = (row: number) => cellText(table.columns[0]!, row) || `row ${row + 1}`;
  const measures = table.columns.filter((c) => c.kind === "measure" && c.semantic !== "time" && c.semantic !== "year");
  const totals = picked ? measures.map((c) => ({ c, s: summarize(table, c.key, picked) })) : [];
  const ask = () => {
    if (!picked || !onAsk) return;
    const span = spanText(table, order, picked);
    onAsk(askAbout({ sourceId: table.id, title, span, rows: picked.length, fields: measures.map((c) => ({ id: c.key, label: c.label })), figures: totals.map(({ c, s }) => ({ label: c.label, text: totalText(c, s) })), ...(filters.length ? { filters: filters.map((f) => filterText(table, f)) } : {}) }, { includeFigures }));
  };
  // While filtering, a figure column keeps room for its lowest and highest boxes.
  const auto = (c: (typeof table.columns)[number]) => (filtering && c.kind === "measure" && c.semantic !== "time" ? COL_RANGE : (needs.get(c.key) ?? COL_AUTO));
  const template = `${LEAD}px `.repeat(lead) + table.columns.map((c) => (widths[c.key] ? `${widths[c.key]}px` : `minmax(${auto(c)}px, 1fr)`)).join(" ");
  const least = table.columns.reduce((sum, c) => sum + (widths[c.key] ?? auto(c)), lead * LEAD);
  const widthOf = (key: string, el: HTMLElement | null) => widths[key] ?? Math.round(el?.closest<HTMLElement>("[role=columnheader]")?.getBoundingClientRect().width ?? COL_AUTO);
  const setWidth = (key: string, w: number) => setWidths((m) => ({ ...m, [key]: Math.round(Math.min(COL_MAX, Math.max(COL_MIN, w))) }));
  const resetWidth = (key: string) =>
    setWidths((m) => {
      const { [key]: _, ...rest } = m;
      return rest;
    });
  const edgeDown = (key: string) => (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    drag.current = { key, x: e.clientX, w: widthOf(key, e.currentTarget), rtl: getComputedStyle(e.currentTarget).direction === "rtl" };
  };
  const edgeMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    setWidth(d.key, d.w + (d.rtl ? -1 : 1) * (e.clientX - d.x));
  };
  const edgeUp = () => {
    drag.current = null;
  };
  const edgeKeys = (key: string) => (e: KeyboardEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const rtl = getComputedStyle(e.currentTarget).direction === "rtl";
    const w = widthOf(key, e.currentTarget);
    const step = e.shiftKey ? 64 : 16;
    if (e.key === (rtl ? "ArrowLeft" : "ArrowRight")) setWidth(key, w + step);
    else if (e.key === (rtl ? "ArrowRight" : "ArrowLeft")) setWidth(key, w - step);
    else if (e.key === "Home") setWidth(key, COL_MIN);
    else if (e.key === "End") setWidth(key, COL_MAX);
    else if (e.key === "Enter" || e.key === "Escape") resetWidth(key);
    else return;
    e.preventDefault();
  };
  const type = (key: string, part: keyof Typed, value: string) => setTyped((t) => ({ ...t, [key]: { ...t[key], [part]: value } }));
  const active_ = filters.length > 0 || seeking.trim() !== "";
  // New fields can take a sorted column away; what is left keeps its order.
  const sorted = sort.flatMap((k) => {
    const c = table.columns.find((c) => c.key === k.key);
    return c ? [{ c, k }] : [];
  });
  const many = sorted.length > 1;
  const said = sorted.length ? `Sorted by ${sorted.map(({ c, k }) => `${c.label}, ${wayWords(c, k.direction)}`).join("; then ")}` : sort === UNSORTED ? "" : "Not sorted";
  const rest = table.columns.filter((c) => !sorted.some((x) => x.c === c));
  const press = (c: Column) => (e: MouseEvent) => {
    // Another order is read from its top.
    setActive({ row: 0, col: 0 });
    setSort(pressSort(sort, c, e.shiftKey || e.ctrlKey || e.metaKey));
  };
  const drop = (i: number) => {
    setSort(sort.filter((k) => k.key !== sorted[i]!.k.key));
    // Its button goes with it: focus moves to the one that takes its place, or to the list of columns.
    requestAnimationFrame(() => (tools.current?.querySelectorAll<HTMLElement>(".prg-dgrid-drop")[Math.min(i, sorted.length - 2)] ?? tools.current?.querySelector("select"))?.focus());
  };

  const reach = (r: number) => (n <= TABBABLE || here.row === r ? 0 : -1);

  return (
    <div className="prg-message" data-parergon-theme={theme} data-parergon-brand={brandName} data-prg-motion={motion} style={brandStyle}>
      <section className="prg-dgrid" aria-labelledby={label}>
        <header className="prg-dgrid-head">
          <h3 id={label}>{title}</h3>
          <span className="prg-dgrid-tools">
            <span className="prg-dgrid-count" aria-live="polite">
              {active_ ? `${n.toLocaleString("en-US")} of ${table.rowCount.toLocaleString("en-US")} rows` : `${n.toLocaleString("en-US")} ${n === 1 ? "row" : "rows"}`}
            </span>
            {active_ ? (
              <button type="button" className="prg-dgrid-tool" onClick={() => {
                  setTyped({});
                  setSought("");
                }}
              >
                Clear filters
              </button>
            ) : null}
            <button type="button" className="prg-dgrid-tool" aria-expanded={sorting} aria-controls={sorting ? `${label}-sort` : undefined} onClick={() => setSorting((f) => !f)}>
              Sort
            </button>
            <button type="button" className="prg-dgrid-tool" aria-pressed={filtering} aria-controls={filtering ? `${label}-filters` : undefined} onClick={() => setFiltering((f) => !f)}>
              Filter
            </button>
          </span>
        </header>
        {search || boxes ? (
          <div className="prg-dgrid-find">
            {search ? <input type="search" placeholder={say.search} aria-label={say.search} value={sought} onChange={(e) => setSought(e.target.value)} /> : null}
            {boxes ? (
              <span className="prg-dgrid-chosen" aria-live="polite">
                {say.selected(picked?.length ?? 0)}
              </span>
            ) : null}
          </div>
        ) : null}
        {summary?.({ table, rows: order, selected: picked ?? EMPTY })}
        {/* There from the start, so a change in it is announced: one header at most can carry aria-sort. */}
        <span className="prg-sr" role="status">
          {said}
        </span>
        {sorting ? (
          <div ref={tools} className="prg-dgrid-sorts" id={`${label}-sort`} role="group" aria-label={`Sort ${title}`}>
            {sorted.length ? (
              <ol>
                {sorted.map(({ c, k }, i) => (
                  <li key={c.key}>
                    <button type="button" className="prg-dgrid-way" aria-label={`${c.label}, ${wayWords(c, k.direction)}. Turn around`} onClick={() => setSort(sort.map((x) => (x === k ? { key: k.key, direction: turned(k.direction) } : x)))}>
                      {many ? <span className="prg-dgrid-nth">{i + 1}</span> : null}
                      <b>{c.label}</b>
                      <span>{wayWords(c, k.direction)}</span>
                      <span className="prg-dgrid-sort" data-on={k.direction} aria-hidden="true" />
                    </button>
                    <button type="button" className="prg-dgrid-drop" aria-label={`Stop sorting by ${c.label}`} onClick={() => drop(i)} />
                  </li>
                ))}
              </ol>
            ) : null}
            {rest.length ? (
              <span className="prg-dgrid-add">
                <select
                  aria-label={sorted.length ? "Then sort by" : "Sort by"}
                  value=""
                  onChange={(e) => {
                    const c = rest.find((c) => c.key === e.target.value);
                    if (c) setSort([...sorted.map((x) => x.k), { key: c.key, direction: firstWay(c) }]);
                  }}
                >
                  <option value="" disabled>
                    {sorted.length ? "Then by" : "Sort by"}
                  </option>
                  {rest.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </span>
            ) : null}
            <span className="prg-dgrid-hint">Or hold Shift and press a header</span>
          </div>
        ) : null}
        <div className="prg-dgrid-scroll">
        {filtering ? (
          <div className="prg-dgrid-filters" id={`${label}-filters`} role="group" aria-label={`Filter ${title}`} style={{ gridTemplateColumns: template, minWidth: least }}>
            {lead ? <span style={{ gridColumn: `span ${lead}` }} /> : null}
            {table.columns.map((c) =>
              c.kind === "measure" && c.semantic !== "time" ? (
                <span key={c.key} className="prg-dgrid-range">
                  <input type="text" inputMode="decimal" placeholder="From" aria-label={`${c.label}, lowest`} value={typed[c.key]?.min ?? ""} onChange={(e) => type(c.key, "min", e.target.value)} />
                  <input type="text" inputMode="decimal" placeholder="To" aria-label={`${c.label}, highest`} value={typed[c.key]?.max ?? ""} onChange={(e) => type(c.key, "max", e.target.value)} />
                </span>
              ) : c.kind === "text" ? (
                <input key={c.key} type="search" placeholder="Contains" aria-label={`${c.label} contains`} value={typed[c.key]?.text ?? ""} onChange={(e) => type(c.key, "text", e.target.value)} />
              ) : (
                <span key={c.key} />
              ),
            )}
          </div>
        ) : null}
        <div className="prg-dgrid-frame" role="grid" aria-labelledby={label} aria-rowcount={n + 1} aria-colcount={cols + lead} aria-multiselectable="true" onKeyDown={keys}>
          <div className="prg-dgrid-row prg-dgrid-columns" role="row" aria-rowindex={1} style={{ gridTemplateColumns: template, minWidth: least }}>
            {boxes ? (
              <div role="columnheader" aria-colindex={1}>
                <span className="prg-sr">Selection</span>
              </div>
            ) : null}
            {opens ? (
              <div role="columnheader" aria-colindex={lead}>
                <span className="prg-sr">Details</span>
              </div>
            ) : null}
            {table.columns.map((c, k) => {
              const nth = sorted.findIndex((x) => x.c === c);
              const on = sorted[nth]?.k.direction;
              // Only one header may say it is sorted. The first key does; the others say their place in words.
              return (
                <div key={c.key} role="columnheader" aria-colindex={k + 1 + lead} aria-sort={nth === 0 ? on : nth > 0 ? undefined : "none"} aria-labelledby={`${label}-c${k}`} data-align={c.kind === "measure" ? "end" : "start"}>
                  <button type="button" aria-label={labels?.sortBy?.(c.label)} aria-describedby={many && nth >= 0 ? `${label}-n${k}` : undefined} onClick={press(c)}>
                    <span className="prg-dgrid-name" id={`${label}-c${k}`}>
                      {c.label}
                    </span>
                    <span className="prg-dgrid-sort" data-on={on} aria-hidden="true" />
                    {many && nth >= 0 ? (
                      <span className="prg-dgrid-nth" aria-hidden="true">
                        {nth + 1}
                      </span>
                    ) : null}
                  </button>
                  {many && nth >= 0 ? (
                    <span id={`${label}-n${k}`} hidden>
                      {`Sort key ${nth + 1} of ${sorted.length}, ${wayWords(c, on!)}`}
                    </span>
                  ) : null}
                  <div
                    className="prg-dgrid-edge"
                    role="separator"
                    aria-orientation="vertical"
                    aria-label={`${c.label} column width`}
                    aria-valuemin={COL_MIN}
                    aria-valuemax={COL_MAX}
                    aria-valuenow={widths[c.key] ?? COL_AUTO}
                    aria-valuetext={widths[c.key] ? `${widths[c.key]} pixels` : "Shares the room"}
                    tabIndex={0}
                    onPointerDown={edgeDown(c.key)}
                    onPointerMove={edgeMove}
                    onPointerUp={edgeUp}
                    onPointerCancel={edgeUp}
                    onDoubleClick={() => resetWidth(c.key)}
                    onKeyDown={edgeKeys(c.key)}
                  />
                </div>
              );
            })}
          </div>
          <div ref={body} className="prg-dgrid-body" role="rowgroup" style={{ height: room, minWidth: least }} onScroll={(e) => setTop(e.currentTarget.scrollTop)}>
            <KeepFocus>
            <div style={{ height: total, position: "relative" }}>
              {visible.map((r) => {
                const row = order[r]!;
                const key = idAt(row);
                return (
                  <Fragment key={key}>
                    <div className="prg-dgrid-row" role="row" aria-rowindex={r + 2} aria-selected={isSelected(r)} style={{ gridTemplateColumns: template, transform: `translateY(${yOf(r)}px)` }}>
                      {boxes ? (
                        <div role="gridcell" aria-colindex={1} className="prg-dgrid-lead">
                          <input type="checkbox" className="prg-dgrid-box" aria-label={say.select(nameOf(row))} checked={isSelected(r)} tabIndex={reach(r)} onChange={() => flip(setChosen, r)} />
                        </div>
                      ) : null}
                      {opens ? (
                        <div role="gridcell" aria-colindex={lead} className="prg-dgrid-lead">
                          <button type="button" className="prg-dgrid-more" aria-label={say.details(nameOf(row))} aria-expanded={opened.has(key)} tabIndex={reach(r)} onClick={() => flip(setOpened, r)} />
                        </div>
                      ) : null}
                      {table.columns.map((c, k) => (
                        <div
                          key={c.key}
                          role="gridcell"
                          aria-colindex={k + 1 + lead}
                          data-cell={`${r}:${k}`}
                          data-align={c.kind === "measure" ? "end" : "start"}
                          data-none={c.kind === "measure" && c.missing[row] ? "" : undefined}
                          tabIndex={here.row === r && here.col === k ? 0 : -1}
                          onClick={(e) => go(r, k, e.shiftKey)}
                        >
                          {cellText(c, row)}
                        </div>
                      ))}
                    </div>
                    {opens && opened.has(key) ? (
                      <Details id={key} top={yOf(r) + ROW} cols={cols + lead} onSize={onSize}>
                        {details!(row)}
                      </Details>
                    ) : null}
                  </Fragment>
                );
              })}
            </div>
            </KeepFocus>
          </div>
        </div>
        </div>
        {n === 0 ? (
          <p className="prg-dgrid-empty" role="note">
            No rows match these filters.
          </p>
        ) : null}
        {picked ? (
          <footer className="prg-dgrid-pick" aria-live="polite">
            <span>
              {boxes ? null : <b>{say.selected(picked.length)}</b>}
              {hidden.length ? <span>{hidden.length.toLocaleString("en-US")} of them hidden by the filter</span> : null}
              {totals.map(({ c, s }) => (
                <span key={c.key}>{totalText(c, s)}</span>
              ))}
            </span>
            {onAsk ? (
              <button type="button" className="prg-dgrid-ask" onClick={ask}>
                Ask about {picked.length === 1 ? "this row" : "these rows"}
              </button>
            ) : null}
          </footer>
        ) : null}
      </section>
    </div>
  );
}
