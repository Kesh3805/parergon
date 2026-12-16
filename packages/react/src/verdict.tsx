"use client";
/**
 * A label the data has to earn. A model may say what is being judged ("Lightest"); it cannot say who
 * won. The winner is worked out from the host's rows, with its measure beside it, and changes when
 * they do. Ties are called ties, and rows with no value are counted as not compared.
 */
import { useId, useState, type KeyboardEvent } from "react";
import { Figure } from "./catalog/figure.js";
import { formatNumber, formatPoint, noRows, rowsOf } from "./catalog/format.js";
import { s } from "./catalog/schema.js";
import { Icon } from "./icons.js";
import { words } from "./statement.js";
import type { CatalogEntry, ComponentRenderProps } from "./types.js";

/** The others are listed up to here; past it they are counted. */
const MAX_OTHERS = 8;

interface VerdictProps {
  readonly label: string;
  readonly data: unknown;
  readonly name: string;
  readonly by: string;
  readonly pick: "min" | "max";
  readonly unit?: string;
}

function Verdict({ props, node }: ComponentRenderProps<VerdictProps>) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const rows = rowsOf(props.data);
  const ranked = rows
    .flatMap((row) => {
      const value = row[props.by];
      return typeof value === "number" && Number.isFinite(value) ? [{ name: formatPoint(row[props.name]), value }] : [];
    })
    .sort((a, b) => (props.pick === "min" ? a.value - b.value : b.value - a.value));
  const best = ranked[0];
  if (!best) {
    return (
      <div className="prg-verdict">
        <span className="prg-verdict-label">{props.label}</span>
        <span className="prg-value-state">{noRows(node, "/data", "Nothing to compare")}</span>
      </div>
    );
  }
  const winners = ranked.filter((r) => r.value === best.value);
  const others = ranked.slice(winners.length);
  const unknown = (Array.isArray(props.data) ? props.data.length : 0) - ranked.length;
  const behind = (value: number) => {
    const gap = Number((value - best.value).toPrecision(12));
    // Two percentages are points apart, not a percentage.
    return `${gap > 0 ? "+" : ""}${formatNumber(gap, props.unit === "%" ? "points" : props.unit)}`;
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== "Escape" || !open) return;
    e.stopPropagation();
    setOpen(false);
  };
  return (
    <div className="prg-verdict" onKeyDown={onKey}>
      <div aria-live="polite" aria-atomic="true">
        <span className="prg-verdict-label">
          {props.label}
          {winners.length > 1 ? `, ${winners.length} tied` : ""}
        </span>
        <div className="prg-verdict-won">
          <strong>{winners.map((w) => w.name).join(", ")}</strong>
          <span>
            <Figure value={best.value} unit={props.unit} />
          </span>
        </div>
      </div>
      <div className="prg-verdict-foot">
        {/* What it was judged on is always in view: a label without it is only an opinion. */}
        <span>
          {props.pick === "min" ? "Lowest" : "Highest"} {words(props.by)}, {ranked.length} compared
          {unknown > 0 ? `. ${unknown} without a value ${unknown === 1 ? "is" : "are"} not` : ""}
        </span>
        {others.length > 0 ? (
          <button type="button" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(!open)}>
            <Icon name={open ? "cross" : "plus"} />
            {open ? "Hide the others" : `${others.length} other${others.length === 1 ? "" : "s"}`}
          </button>
        ) : null}
      </div>
      {open && others.length > 0 ? (
        <div className="prg-unfold" id={id}>
          <ul>
            {others.slice(0, MAX_OTHERS).map((r, i) => (
              <li key={i}>
                <span>{r.name}</span>
                <span>{formatNumber(r.value, props.unit)}</span>
                <span>{behind(r.value)}</span>
              </li>
            ))}
            {others.length > MAX_OTHERS ? <li>And {others.length - MAX_OTHERS} more</li> : null}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

export const verdict: CatalogEntry<never> = {
  definition: {
    type: "Verdict",
    role: "data",
    description: "A label the data earns, such as Lightest. data: the rows to compare; name: the field that names a row; by: the field compared; pick: min or max. The component finds the winner: never name it in the label.",
    props: s.object({ label: s.string(), data: s.array(s.any()).optional(), name: s.string(), by: s.string(), pick: s.literal("min", "max"), unit: s.string().optional() }),
    bindable: ["data"],
    requiresBinding: ["data"],
    a11y: { nameProp: "label" },
  },
  component: Verdict as never,
};
