"use client";
/** What the sets share: a panel with a title, the state of a missing list, and one way to move between cells. */
import type { CatalogEntry, ComponentRenderProps } from "../types.js";
import { useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { formatNumber, noRows } from "../catalog/format.js";

export type P<T> = ComponentRenderProps<T>;
export type Entry = CatalogEntry<never>;
/** A name a row can be grouped by. */
export const isName = (v: unknown) => v !== null && v !== undefined && v !== "" && typeof v !== "object";
export const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
/** Custom properties, which React's own type does not know. */
export const vars = (v: Record<`--${string}`, string | number>) => v as CSSProperties;
/** Adding decimals leaves dust: 0.1 + 0.2 is 0.3 to the person reading it. */
export const tidy = (n: number) => (Number.isSafeInteger(n) ? n : Number(n.toPrecision(12)));
/** How far apart two figures are, and in what. Two percentages are points apart, not a percentage. */
export const gapOf = (n: number, unit: string | undefined): readonly [number, string | undefined] => (unit === "ratio" ? [tidy(n * 100), "points"] : [tidy(n), unit === "%" ? "points" : unit]);

/** How many rows the host gave. One withheld whole is no longer a row, and still counts. */
export const sizeOf = (data: unknown) => (Array.isArray(data) ? data.length : 0);
/** Longer than this and a name has a line to itself. */
export const LONG = 20;
/** A share to one decimal. Rounding never makes some into none, nor nearly all into all. */
export function percent(part: number, whole: number) {
  const share = Math.round((1000 * part) / whole) / 10;
  if (share === 0 && part > 0) return "<0.1%";
  if (share === 100 && part < whole) return ">99.9%";
  return formatNumber(share, "%");
}
/** A short fact about the whole, beside the title. Like every figure with a word, it keeps its order in text that runs the other way. */
export const Tag = ({ children }: { readonly children: ReactNode }) => (
  <span className="prg-x-tag">
    <bdi>{children}</bdi>
  </span>
);
export const plural = (n: number, word: string, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;

/** A set of data with a title. Alone it is a panel; in a card it lies flat. */
export function Panel({ kind, title, idPrefix, aside, children }: { readonly kind: string; readonly title: string; readonly idPrefix: string; readonly aside?: ReactNode; readonly children: ReactNode }) {
  return (
    <section className={`prg-x prg-${kind}`} aria-labelledby={`${idPrefix}-h`}>
      <div className="prg-x-head">
        <h3 className="prg-section-title" id={`${idPrefix}-h`}>
          {title}
        </h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** In place of rows: the reason there are none. */
export const None = ({ node, pointer = "/data", text = "Nothing to show" }: { readonly node: P<unknown>["node"]; readonly pointer?: string; readonly text?: string }) => <p className="prg-value-state">{noRows(node, pointer, text)}</p>;

/** Rows that could not be drawn are counted, not dropped in silence. */
export const LeftOut = ({ count, what = "has no value" }: { readonly count: number; readonly what?: string }) => (count > 0 ? <p className="prg-x-note">{count === 1 ? `1 row ${what}` : `${count} rows ${what.replace(/^has/, "have").replace(/^is/, "are")}`}, so {count === 1 ? "it is" : "they are"} not drawn.</p> : null);

/** The way from a claim to the sum behind it, for whoever wants to check. What changes how the claim is read stays outside. */
export const How = ({ children }: { readonly children: readonly ReactNode[] }) => (
  <details className="prg-how">
    <summary>How this is worked out</summary>
    <ul>
      {children.filter(Boolean).map((said, i) => (
        <li key={i}>{said}</li>
      ))}
    </ul>
  </details>
);

/**
 * Many small marks, one stop for the Tab key: arrows go from one to the next, by `columns` up and down.
 * The one under the pointer or in focus is the one being read.
 */
export function useCells(count: number, columns: number) {
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const [read, setRead] = useState<number>();
  const stop = Math.min(at, Math.max(0, count - 1));
  const onKeyDown = (e: KeyboardEvent) => {
    const cells = [...(box.current?.querySelectorAll<HTMLElement>("[data-cell]") ?? [])];
    const from = cells.indexOf(e.target as HTMLElement);
    if (from < 0) return;
    const ahead = getComputedStyle(box.current!).direction === "rtl" ? -1 : 1;
    const step = { ArrowRight: ahead, ArrowLeft: -ahead, ArrowDown: columns, ArrowUp: -columns }[e.key];
    const to = e.key === "Home" ? 0 : e.key === "End" ? cells.length - 1 : step === undefined ? -1 : from + step;
    if (e.key === "Home" || e.key === "End" || step !== undefined) e.preventDefault();
    cells[to]?.focus();
  };
  return {
    read: read !== undefined && read < count ? read : undefined,
    group: { ref: box, role: "group", onKeyDown, onPointerLeave: () => setRead(undefined), onBlur: () => setRead(undefined) } as const,
    cell: (i: number) =>
      ({
        type: "button",
        "data-cell": "",
        "data-read": read === i || undefined,
        tabIndex: i === stop ? 0 : -1,
        onPointerEnter: () => setRead(i),
        onClick: () => setRead(i),
        onFocus: () => {
          setAt(i);
          setRead(i);
        },
      }) as const,
  };
}
