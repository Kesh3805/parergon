"use client";
/**
 * A sentence whose figures are the host's: "Revenue came to {revenue}." They change with the cards
 * around it, and each can be pressed to see how it was made and where it came from.
 */
import { isBinding, type Binding, type PipeOp } from "@parergon/core";
import { useContext, useId, useState, type KeyboardEvent } from "react";
import { ValueOrState } from "./catalog/figure.js";
import { formatCell, stateOf } from "./catalog/format.js";
import { s } from "./catalog/schema.js";
import { DescriptorsContext, sourceOf } from "./sources.js";
import type { CatalogEntry, ComponentRenderProps } from "./types.js";

/** "unitPrice" and "unit_price" as words. */
export const words = (field: string) =>
  field
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .toLowerCase();

const MADE = { sum: "sum of", avg: "average", min: "lowest", max: "highest" } as const;
const IS = { eq: "is", ne: "is not", gte: "is at least", lte: "is at most" } as const;

/** How a figure was made, read from its pointer: "Sum of revenue in months, where quarter is Q2". */
export function describe(binding: Binding, read: (key: string) => unknown): string {
  const path = binding.path.split("/").filter((part) => part && !/^\d+$/.test(part));
  const place = words((path[path.length - 1] ?? "data").replace(/~1/g, "/").replace(/~0/g, "~"));
  let what = "";
  const how: string[] = [];
  for (const op of (binding.pipe ?? []) as readonly PipeOp[]) {
    if ("filter" in op) {
      const { field, in: among, ...tests } = op.filter;
      for (const [test, is] of Object.entries(IS)) {
        const to = tests[test as keyof typeof IS];
        if (to !== undefined) how.push(`where ${words(field)} ${is} ${formatCell(typeof to === "object" && to !== null ? read(to.state) : to)}`);
      }
      if (among) how.push(`where ${words(field)} is one of ${among.map((v) => formatCell(v)).join(", ")}`);
    } else if ("sort" in op) how.push(`${op.sort.dir === "desc" ? "highest" : "lowest"} ${words(op.sort.field)} first`);
    else if ("limit" in op) how.push(`the first ${op.limit}`);
    else if ("select" in op) what = op.select.map(words).join(", ");
    else if ("count" in op) what = "number of rows";
    else for (const [key, made] of Object.entries(MADE)) if (key in op) what = `${made} ${words((op as Record<string, string>)[key]!)}`;
  }
  const line = [what ? `${what} in ${place}` : place, ...how].join(", ");
  return line.charAt(0).toUpperCase() + line.slice(1);
}

/**
 * What a filter and a select leave when they leave one thing: the region of the one row that matches.
 * The field is the one the pointer asks for. The row is not asked: with a withheld field taken out, what is left is another's figure.
 */
function one(value: unknown, binding: unknown): unknown {
  if (!Array.isArray(value)) return value;
  const select = isBinding(binding) ? binding.pipe?.flatMap((op) => ("select" in op ? [op.select] : [])).pop() : undefined;
  const row = value[0] as Record<string, unknown> | null | undefined;
  return value.length === 1 && select?.length === 1 && typeof row === "object" ? row?.[select[0]!] : undefined;
}

function Statement({ props, node, state: local }: ComponentRenderProps<{ text: string; values?: Record<string, unknown>; units?: Record<string, string> }>) {
  const [asked, setAsked] = useState<number>();
  const descriptors = useContext(DescriptorsContext);
  const id = useId();
  const parts = props.text.split(/\{(\w+)\}/);
  const bindings = (node.source.props["values"] ?? {}) as Record<string, unknown>;
  // Only a figure that is there has a story to tell.
  const toldBy = (i: number | undefined) => (i !== undefined && i % 2 === 1 && one(props.values?.[parts[i]!], bindings[parts[i]!]) != null && isBinding(bindings[parts[i]!]) ? (bindings[parts[i]!] as Binding) : undefined);
  const told = toldBy(asked);
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || !told) return;
    e.stopPropagation();
    setAsked(undefined);
  };
  return (
    <div className="prg-statement" onKeyDown={onKey}>
      <p className="prg-text">
        {parts.map((part, i) => {
          if (i % 2 === 0) return part;
          const value = one(props.values?.[part], bindings[part]);
          const state = stateOf(node, `/values/${part}`);
          const shown = typeof value === "string" ? formatCell(value) : <ValueOrState value={value} state={value === undefined && state === "present" ? "missing" : state} unit={props.units?.[part]} />;
          return toldBy(i) ? (
            <button key={i} type="button" aria-expanded={asked === i} aria-controls={asked === i ? id : undefined} onClick={() => setAsked(asked === i ? undefined : i)}>
              {shown}
            </button>
          ) : (
            <strong key={i}>{shown}</strong>
          );
        })}
      </p>
      {told ? (
        // Keyed by the figure, so asking about another opens its own answer.
        <div className="prg-unfold" key={asked} id={id}>
          <dl className="prg-trace" role="status">
            <div>
              <dt>Made from</dt>
              <dd>{describe(told, local.get)}</dd>
            </div>
            <div>
              <dt>Source</dt>
              <dd>{sourceOf(told.path, descriptors ?? []) ?? "Not named by this app"}</dd>
            </div>
          </dl>
        </div>
      ) : null}
    </div>
  );
}

export const statement: CatalogEntry<never> = {
  definition: {
    type: "Statement",
    role: "text",
    description: "A sentence with figures from the data. text holds {names}; values binds each name; units may give each a unit. A reader can press a figure to see how it was made and its source.",
    props: s.object({ text: s.string(), values: s.any().optional(), units: s.any().optional() }),
    bindable: ["values"],
    requiresBindings: ["values"],
  },
  component: Statement as never,
  fallbackText: (props: { text?: unknown }) => String(props.text ?? "").replace(/\{\w+\}/g, "…"),
};
