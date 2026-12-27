"use client";
/**
 * A tool's result as an answer, in one line. Put it where your chat shows that result now, once the tool has finished.
 * One stylesheet has all of its looks: `@parergon/react/tool-answer.css`.
 */
import type { Fixes, Problem } from "@parergon/core";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ParergonMessage } from "../message.js";
import { businessCatalog } from "../packs/index.js";
import { ParergonContext, registryFromCatalog, useParergon } from "../provider.js";
import type { Catalog } from "../types.js";
import { useBeforePaint } from "../arrival.js";
import { inBubble } from "./bubble.js";
import { inspectResult, type Inspected } from "./inspect.js";

export { inspectResult, type Inspected, type InspectOptions } from "./inspect.js";

export interface ToolAnswerProps {
  /** What the tool gave back: JSON, JSON as text, or a result of the Model Context Protocol. */
  readonly result: unknown;
  /** What stands there when the result is words, an error or empty: what your chat shows today. */
  readonly fallback?: ReactNode;
  /** What whole amounts of money are in, for all of the result. Say it for any tool that returns money: 2500 beside "USD" is $2,500 in one service and $25.00 in the next. */
  readonly amounts?: "whole" | "cents";
  /** Corrections, as `readResult` takes them: `{ "/total": { unit: "USD/100" } }` for an amount in cents. */
  readonly fixes?: Fixes;
  /** With false, a result never becomes a finished card, such as a receipt. */
  readonly cards?: boolean;
  /** Told of everything worth looking at. `inspectResult(result).problems` is the same list. */
  readonly onProblem?: (problem: Problem) => void;
  /**
   * Without cards of its own, for an answer in a chat bubble. Left out, it looks whether it is in one. A finished card,
   * such as a receipt, keeps its frame.
   */
  readonly flat?: boolean;
  readonly className?: string;
}

const NONE: Fixes = {};
const merged = new WeakMap<Catalog, Catalog>();
/** The app's own components come first, so a card it has restyled stays restyled. */
const withCards = (own: Catalog) => {
  if (!merged.has(own)) merged.set(own, { ...businessCatalog, ...own });
  return merged.get(own)!;
};

/** The same value for as long as it says the same: a chat makes its messages anew with each word that arrives. */
function useSame<T>(value: T): T {
  const [kept, setKept] = useState(value);
  const same = useMemo(() => kept === value || JSON.stringify(kept) === JSON.stringify(value), [kept, value]);
  if (!same) setKept(value);
  return same ? kept : value;
}

export function ToolAnswer({ result, fallback = null, amounts, fixes = NONE, cards = true, onProblem, flat, className }: ToolAnswerProps) {
  const [given, said] = [useSame(result), useSame(fixes)];
  const seen = useMemo(() => inspectResult(given, { amounts, fixes: said, cards }), [given, amounts, said, cards]);
  const report = useRef(onProblem);
  useEffect(() => { report.current = onProblem; });
  useEffect(() => { for (const p of seen.problems) report.current?.(p); }, [seen]);
  const box = useRef<HTMLDivElement>(null);
  useBeforePaint(() => {
    const el = box.current;
    if (el) el.toggleAttribute("data-flat", !seen.card && (flat ?? inBubble(el)));
  }, [seen, flat]);
  if (!seen.draws.length) return <>{fallback}</>;
  return (
    <div ref={box} className={className ? `prg-tool-answer ${className}` : "prg-tool-answer"}>
      {seen.error ? <ParergonMessage message={seen.error.message as never} /> : null}
      {seen.card ? <CardAnswer card={seen.card} seen={seen} /> : seen.descriptors.length ? <ParergonMessage message="" data={seen.data} descriptors={seen.descriptors} /> : null}
    </div>
  );
}

/** A card shows what matters, so everything else in the result is one press away. */
function CardAnswer({ card, seen }: { readonly card: NonNullable<Inspected["card"]>; readonly seen: Inspected }) {
  const host = useParergon();
  const [open, setOpen] = useState(false);
  const value = useMemo(() => {
    const catalog = withCards(host.catalog);
    return { ...host, catalog, registry: registryFromCatalog(catalog) };
  }, [host]);
  return (
    <>
      <ParergonContext.Provider value={value}>
        <ParergonMessage message={card.message as never} data={card.data} />
      </ParergonContext.Provider>
      <details className="prg-tool-all" onToggle={(event) => setOpen(event.currentTarget.open)}>
        <summary>All fields</summary>
        {open ? <ParergonMessage message="" data={seen.data} descriptors={seen.descriptors} /> : null}
      </details>
    </>
  );
}
