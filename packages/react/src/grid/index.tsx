"use client";
/**
 * The analytical workspace in React (ADR-041). `ParergonGrid` shows a column table a window at a time:
 * only the rows in view are in the page, so a hundred thousand rows scroll like ten. It follows the
 * ARIA grid pattern: one cell takes focus, the arrow keys move it, Home and End go along a row,
 * Page Up and Down by a screen, a header sorts, and with Shift sorts within the columns before it; the
 * Sort button does the same without a mouse or a modifier key. Shift with a click or an arrow selects rows; the
 * selection is totalled where it can be, and can be handed to the host as a question.
 */
import { askAbout, cellText, columnize, filterIndex, filterText, sortIndex, summarize, type AskContext, type Column, type ColumnSource, type FieldSpec, type Filter, type SortKey } from "@parergon/core/grid";
import { formatValue } from "@parergon/core/viz";
import { useCallback, useDeferredValue, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { useParergon } from "../provider.js";

export * from "@parergon/core/grid";

export interface ParergonGridProps {
  readonly id: string;
  readonly title: string;
  readonly fields: readonly FieldSpec[];
  /** Rows, or a column table such as an Apache Arrow table (`ColumnSource`), passed as it is. */
  readonly data: readonly unknown[] | ColumnSource | unknown;
  /** Height of the scrolling area in pixels. Default 360. */
  readonly height?: number;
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

/** What the reader typed into a column's filter: text for "contains", or a lowest and highest figure. */
type Typed = { readonly text?: string; readonly min?: string; readonly max?: string };

/** Typed filters become core filters; a figure that is not a number is left out, never guessed at. */
function toFilters(typed: Readonly<Record<string, Typed>>, kinds: ReadonlyMap<string, "measure" | "text">): Filter[] {
  const out: Filter[] = [];
  const num = (s: string | undefined) => {
    const t = s?.replace(/[,\s$€£%]/g, "");
    return t && /^-?\d+(\.\d+)?$/.test(t) ? Number(t) : undefined;
  };
  for (const [key, t] of Object.entries(typed)) {
    if (kinds.get(key) === "measure") {
      const min = num(t.min);
      const max = num(t.max);
      if (min !== undefined || max !== undefined) out.push({ key, op: "range", ...(min !== undefined ? { min } : {}), ...(max !== undefined ? { max } : {}) });
    } else if (t.text?.trim()) out.push({ key, op: "contains", text: t.text.trim() });
  }
  return out;
}

/** Before anyone has sorted: there is nothing to announce yet. */
const UNSORTED: readonly SortKey[] = [];

/** The way a column sorts first: figures from the largest, words from A. */
const firstWay = (c: Column): SortKey["direction"] => (c.kind === "measure" ? "descending" : "ascending");
const turned = (d: SortKey["direction"]): SortKey["direction"] => (d === "ascending" ? "descending" : "ascending");
const wayWords = (c: Column, d: SortKey["direction"]) => {
  const up = d === "ascending";
  if (c.semantic === "time" || c.semantic === "year") return up ? "oldest first" : "newest first";
  return c.kind === "measure" ? (up ? "smallest first" : "largest first") : up ? "A to Z" : "Z to A";
};

/**
 * The sort after a column is pressed: its first way, then the other, then not at all. On its own it
 * becomes the whole sort; with `further` the other columns stay, and a new one goes after them.
 */
function pressed(sort: readonly SortKey[], c: Column, further: boolean): readonly SortKey[] {
  const old = sort.find((k) => k.key === c.key);
  const next = !old ? { key: c.key, direction: firstWay(c) } : old.direction === firstWay(c) ? { key: c.key, direction: turned(old.direction) } : undefined;
  if (!further) return next ? [next] : [];
  if (!old) return [...sort, next!];
  return sort.flatMap((k) => (k !== old ? [k] : next ? [next] : []));
}

export function ParergonGrid({ id, title, fields, data, height = 360, onAsk, includeFigures = false }: ParergonGridProps): ReactNode {
  const { theme, brandStyle, brandName, motion } = useParergon();
  const result = useMemo(() => columnize(id, fields, data), [id, fields, data]);
  const [sort, setSort] = useState(UNSORTED);
  const [active, setActive] = useState({ row: 0, col: 0 });
  const [anchor, setAnchor] = useState<number | null>(null);
  const [selected, setSelected] = useState<{ from: number; to: number } | null>(null);
  const [top, setTop] = useState(0);
  const body = useRef<HTMLDivElement>(null);
  const label = useId();
  const table = result.ok ? result.table : undefined;
  // Filters in the header: typed at once, applied a moment later, so typing never waits on a big table.
  const [filtering, setFiltering] = useState(false);
  const [sorting, setSorting] = useState(false);
  const tools = useRef<HTMLDivElement>(null);
  const [typed, setTyped] = useState<Record<string, Typed>>({});
  const deferred = useDeferredValue(typed);
  const kinds = useMemo(() => new Map((table?.columns ?? []).map((c) => [c.key, c.kind] as const)), [table]);
  const filters = useMemo(() => toFilters(deferred, kinds), [deferred, kinds]);
  const order = useMemo(() => {
    if (!table) return new Uint32Array();
    const kept = filters.length ? filterIndex(table, filters) : undefined;
    return sortIndex(table, sort, kept);
  }, [table, sort, filters]);
  // Column widths the reader set; a column without one shares the room that is left.
  const [widths, setWidths] = useState<Record<string, number>>({});
  const drag = useRef<{ key: string; x: number; w: number; rtl: boolean } | null>(null);
  const n = order.length;
  const cols = table?.columns.length ?? 0;

  // A new table or order clears what was selected, since it no longer points at the same rows.
  useEffect(() => {
    setSelected(null);
    setAnchor(null);
    setActive((a) => ({ row: Math.min(a.row, Math.max(0, n - 1)), col: Math.min(a.col, Math.max(0, cols - 1)) }));
  }, [order, n, cols]);

  const reveal = useCallback(
    (row: number) => {
      const el = body.current;
      if (!el) return;
      const y = row * ROW;
      if (y < el.scrollTop) el.scrollTop = y;
      else if (y + ROW > el.scrollTop + el.clientHeight) el.scrollTop = y + ROW - el.clientHeight;
    },
    [],
  );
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
    setActive({ row: r, col: c });
    if (extend) {
      const from = anchor ?? active.row;
      setAnchor(from);
      setSelected({ from: Math.min(from, r), to: Math.max(from, r) });
    } else {
      setAnchor(null);
    }
    reveal(r);
    focusCell(r, c);
  };
  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    const page = Math.max(1, Math.floor(height / ROW) - 1);
    const moves: Record<string, [number, number]> = { ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowRight: [0, 1], ArrowLeft: [0, -1], PageDown: [page, 0], PageUp: [-page, 0] };
    const m = moves[e.key];
    if (m) go(active.row + m[0], active.col + m[1], e.shiftKey && m[0] !== 0);
    else if (e.key === "Home") go(e.ctrlKey ? 0 : active.row, 0, false);
    else if (e.key === "End") go(e.ctrlKey ? n - 1 : active.row, cols - 1, false);
    else if (e.key === "Escape" && selected) setSelected(null);
    else if ((e.key === "a" || e.key === "A") && (e.ctrlKey || e.metaKey)) setSelected({ from: 0, to: n - 1 });
    else return;
    e.preventDefault();
  };

  const first = Math.max(0, Math.floor(top / ROW) - OVERSCAN);
  const last = Math.min(n, Math.ceil((top + height) / ROW) + OVERSCAN);
  const visible: number[] = [];
  for (let r = first; r < last; r++) visible.push(r);
  const isSelected = (r: number) => selected !== null && r >= selected.from && r <= selected.to;
  const picked = selected ? order.subarray(selected.from, selected.to + 1) : undefined;
  const measures = table.columns.filter((c) => c.kind === "measure" && c.semantic !== "time" && c.semantic !== "year");
  const totals = picked ? measures.map((c) => ({ c, s: summarize(table, c.key, picked) })) : [];
  const words = (c: (typeof measures)[number], s: ReturnType<typeof summarize>) => (s.sum !== undefined ? `${c.label}, total ${formatValue(s.sum, c.semantic, c.unit)}` : s.mean !== undefined ? `${c.label}, average ${formatValue(s.mean, c.semantic, c.unit)}` : `${c.label}, no values`);
  const ask = () => {
    if (!picked || !onAsk) return;
    const head = table.columns[0]!;
    const span = picked.length === 1 ? cellText(head, picked[0]!) : `${picked.length.toLocaleString("en-US")} rows, from ${cellText(head, picked[0]!)} to ${cellText(head, picked[picked.length - 1]!)}`;
    onAsk(askAbout({ sourceId: table.id, title, span, rows: picked.length, fields: measures.map((c) => ({ id: c.key, label: c.label })), figures: totals.map(({ c, s }) => ({ label: c.label, text: words(c, s) })), ...(filters.length ? { filters: filters.map((f) => filterText(table, f)) } : {}) }, { includeFigures }));
  };
  // While filtering, a figure column keeps room for its lowest and highest boxes.
  const auto = (c: (typeof table.columns)[number]) => (filtering && c.kind === "measure" && c.semantic !== "time" ? COL_RANGE : COL_AUTO);
  const template = table.columns.map((c) => (widths[c.key] ? `${widths[c.key]}px` : `minmax(${auto(c)}px, 1fr)`)).join(" ");
  const least = table.columns.reduce((sum, c) => sum + (widths[c.key] ?? auto(c)), 0);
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
  const active_ = filters.length > 0;
  // New fields can take a sorted column away; what is left keeps its order.
  const sorted = sort.flatMap((k) => {
    const c = table.columns.find((c) => c.key === k.key);
    return c ? [{ c, k }] : [];
  });
  const many = sorted.length > 1;
  const said = sorted.length ? `Sorted by ${sorted.map(({ c, k }) => `${c.label}, ${wayWords(c, k.direction)}`).join("; then ")}` : sort === UNSORTED ? "" : "Not sorted";
  const rest = table.columns.filter((c) => !sorted.some((x) => x.c === c));
  const press = (c: Column) => (e: MouseEvent) => setSort(pressed(sort, c, e.shiftKey || e.ctrlKey || e.metaKey));
  const drop = (i: number) => {
    setSort(sort.filter((k) => k.key !== sorted[i]!.k.key));
    // Its button goes with it: focus moves to the one that takes its place, or to the list of columns.
    requestAnimationFrame(() => (tools.current?.querySelectorAll<HTMLElement>(".prg-dgrid-drop")[Math.min(i, sorted.length - 2)] ?? tools.current?.querySelector("select"))?.focus());
  };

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
              <button type="button" className="prg-dgrid-tool" onClick={() => setTyped({})}>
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
        <div className="prg-dgrid-frame" role="grid" aria-labelledby={label} aria-rowcount={n + 1} aria-colcount={cols} aria-multiselectable="true" onKeyDown={keys}>
          <div className="prg-dgrid-row prg-dgrid-columns" role="row" aria-rowindex={1} style={{ gridTemplateColumns: template, minWidth: least }}>
            {table.columns.map((c, k) => {
              const nth = sorted.findIndex((x) => x.c === c);
              const on = sorted[nth]?.k.direction;
              // Only one header may say it is sorted. The first key does; the others say their place in words.
              return (
                <div key={c.key} role="columnheader" aria-colindex={k + 1} aria-sort={nth === 0 ? on : nth > 0 ? undefined : "none"} aria-labelledby={`${label}-c${k}`} data-align={c.kind === "measure" ? "end" : "start"}>
                  <button type="button" id={`${label}-c${k}`} aria-describedby={many && nth >= 0 ? `${label}-n${k}` : undefined} onClick={press(c)}>
                    <span className="prg-dgrid-name">{c.label}</span>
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
          <div ref={body} className="prg-dgrid-body" role="rowgroup" style={{ height: n === 0 ? 0 : height, minWidth: least }} onScroll={(e) => setTop(e.currentTarget.scrollTop)}>
            <div style={{ height: n * ROW, position: "relative" }}>
              {visible.map((r) => {
                const row = order[r]!;
                return (
                  <div key={row} className="prg-dgrid-row" role="row" aria-rowindex={r + 2} aria-selected={isSelected(r)} style={{ gridTemplateColumns: template, transform: `translateY(${r * ROW}px)` }}>
                    {table.columns.map((c, k) => (
                      <div
                        key={c.key}
                        role="gridcell"
                        aria-colindex={k + 1}
                        data-cell={`${r}:${k}`}
                        data-align={c.kind === "measure" ? "end" : "start"}
                        tabIndex={active.row === r && active.col === k ? 0 : -1}
                        onClick={(e) => go(r, k, e.shiftKey)}
                      >
                        {cellText(c, row)}
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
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
              <b>{picked.length.toLocaleString("en-US")} selected</b>
              {totals.map(({ c, s }) => (
                <span key={c.key}>{words(c, s)}</span>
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
