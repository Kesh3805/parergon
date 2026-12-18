"use client";
/**
 * The analytical workspace in React (ADR-041). `ParergonGrid` shows a column table a window at a time:
 * only the rows in view are in the page, so a hundred thousand rows scroll like ten. It follows the
 * ARIA grid pattern: one cell takes focus, the arrow keys move it, Home and End go along a row,
 * Page Up and Down by a screen, a header sorts. Shift with a click or an arrow selects rows; the
 * selection is totalled where it can be, and can be handed to the host as a question.
 */
import { askAbout, cellText, columnize, sortIndex, summarize, type AskContext, type FieldSpec, type SortKey } from "@parergon/core/grid";
import { formatValue } from "@parergon/core/viz";
import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useParergon } from "../provider.js";

export * from "@parergon/core/grid";

export interface ParergonGridProps {
  readonly id: string;
  readonly title: string;
  readonly fields: readonly FieldSpec[];
  readonly data: unknown;
  /** Height of the scrolling area in pixels. Default 360. */
  readonly height?: number;
  /** Called with a question about the selected rows. Without it, there is no Ask button. */
  readonly onAsk?: (ask: AskContext) => void;
  /** Send the selection's totals to the model as well as its shape. Default false. */
  readonly includeFigures?: boolean;
}

const ROW = 40;
const OVERSCAN = 6;

export function ParergonGrid({ id, title, fields, data, height = 360, onAsk, includeFigures = false }: ParergonGridProps): ReactNode {
  const { theme, brandStyle, brandName, motion } = useParergon();
  const result = useMemo(() => columnize(id, fields, data), [id, fields, data]);
  const [sort, setSort] = useState<SortKey | null>(null);
  const [active, setActive] = useState({ row: 0, col: 0 });
  const [anchor, setAnchor] = useState<number | null>(null);
  const [selected, setSelected] = useState<{ from: number; to: number } | null>(null);
  const [top, setTop] = useState(0);
  const body = useRef<HTMLDivElement>(null);
  const label = useId();
  const table = result.ok ? result.table : undefined;
  const order = useMemo(() => (table ? sortIndex(table, sort ? [sort] : []) : new Uint32Array()), [table, sort]);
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
    onAsk(askAbout({ sourceId: table.id, title, span, rows: picked.length, fields: measures.map((c) => ({ id: c.key, label: c.label })), figures: totals.map(({ c, s }) => ({ label: c.label, text: words(c, s) })) }, { includeFigures }));
  };
  const template = `repeat(${cols}, minmax(120px, 1fr))`;

  return (
    <div className="prg-message" data-parergon-theme={theme} data-parergon-brand={brandName} data-prg-motion={motion} style={brandStyle}>
      <section className="prg-dgrid" aria-labelledby={label}>
        <header className="prg-dgrid-head">
          <h3 id={label}>{title}</h3>
          <span className="prg-dgrid-count">{n.toLocaleString("en-US")} {n === 1 ? "row" : "rows"}</span>
        </header>
        <div className="prg-dgrid-frame" role="grid" aria-labelledby={label} aria-rowcount={n + 1} aria-colcount={cols} aria-multiselectable="true" onKeyDown={keys}>
          <div className="prg-dgrid-row prg-dgrid-columns" role="row" aria-rowindex={1} style={{ gridTemplateColumns: template }}>
            {table.columns.map((c, k) => {
              const on = sort?.key === c.key ? sort.direction : undefined;
              return (
                <div key={c.key} role="columnheader" aria-colindex={k + 1} aria-sort={on ?? "none"} data-align={c.kind === "measure" ? "end" : "start"}>
                  <button type="button" onClick={() => setSort(on === undefined ? { key: c.key, direction: c.kind === "measure" ? "descending" : "ascending" } : on === (c.kind === "measure" ? "descending" : "ascending") ? { key: c.key, direction: on === "ascending" ? "descending" : "ascending" } : null)}>
                    {c.label}
                    <span className="prg-dgrid-sort" data-on={on} aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
          <div ref={body} className="prg-dgrid-body" role="rowgroup" style={{ height }} onScroll={(e) => setTop(e.currentTarget.scrollTop)}>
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
