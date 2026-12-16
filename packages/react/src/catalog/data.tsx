import { useRef } from "react";
import { BarChart, DataTable, DonutChart, LineChart, Sparkline } from "../charts/index.js";
import { Icon } from "../icons.js";
import { useNewRows, useRoll } from "../motion.js";
import { useStreaming } from "../streaming.js";
import type { CatalogEntry, ComponentRenderProps } from "../types.js";
import { formatCell, formatLabel, formatNumber, isYearField, rowsOf, STATE_LABEL, stateOf } from "./format.js";
import { s } from "./schema.js";

type P<T> = ComponentRenderProps<T>;

/** A figure that rolls to its next value. A unit written after the number is set smaller than it. */
function Figure({ value, unit }: { readonly value: number; readonly unit?: string | undefined }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [number = "", ...rest] = formatNumber(value, unit).split(" ");
  useRoll(ref, number, value);
  return (
    <>
      <span ref={ref} className="prg-figure">
        {number}
      </span>
      {rest.length ? <span className="prg-figure-unit"> {rest.join(" ")}</span> : null}
    </>
  );
}

function ValueOrState({ value, state, unit }: { readonly value: unknown; readonly state: ReturnType<typeof stateOf>; readonly unit?: string | undefined }) {
  const streaming = useStreaming();
  if (state !== "present" || typeof value !== "number") {
    // Each value state is visibly distinct (PRD §8), not only announced: "No value" ≠ "Not available".
    // Until the message ends, a value that is not there yet may still be on its way.
    const label = state === "present" ? STATE_LABEL.null : STATE_LABEL[state === "missing" && streaming ? "loading" : state];
    return (
      <span className="prg-value-state" data-state={state}>
        {label}
      </span>
    );
  }
  return <Figure value={value} unit={unit} />;
}

function Kpi({ props, node, idPrefix }: P<{ label: string; value?: number | null; unit?: string; delta?: number | null; deltaLabel?: string; goodWhen?: "up" | "down" }>) {
  const deltaState = stateOf(node, "/delta");
  const delta = typeof props.delta === "number" && deltaState === "present" ? props.delta : undefined;
  const direction = delta === undefined || delta === 0 ? "flat" : delta > 0 ? "up" : "down";
  // Up is not always good: without goodWhen the change is shown, and not judged.
  const tone = direction === "flat" || !props.goodWhen ? undefined : direction === props.goodWhen ? "good" : "bad";
  return (
    <div className="prg-kpi" role="group" aria-labelledby={`${idPrefix}-l`}>
      <div className="prg-kpi-label" id={`${idPrefix}-l`}>
        {props.label}
      </div>
      <div className="prg-kpi-value">
        <ValueOrState value={props.value} state={stateOf(node, "/value")} unit={props.unit} />
      </div>
      {delta !== undefined ? (
        <div className="prg-kpi-delta" data-direction={direction} data-tone={tone}>
          <span className="prg-kpi-change">
            <Icon name={direction} />
            {formatNumber(Math.abs(delta), props.unit)}
            <span className="prg-sr">{direction === "up" ? " increase" : direction === "down" ? " decrease" : " no change"}</span>
          </span>
          {props.deltaLabel ? <span className="prg-kpi-context"> {props.deltaLabel}</span> : null}
        </div>
      ) : null}
    </div>
  );
}

interface Column {
  key: string;
  label: string;
  unit?: string;
  align?: "start" | "end";
}

function Table({ props, node }: P<{ caption: string; rows: unknown; columns: Column[]; rowKey?: string }>) {
  const rows = rowsOf(props.rows);
  const state = stateOf(node, "/rows");
  const body = useRef<HTMLTableSectionElement>(null);
  const keys = rows.map((r, i) => (props.rowKey && (typeof r[props.rowKey] === "string" || typeof r[props.rowKey] === "number") ? String(r[props.rowKey]) : String(i)));
  useNewRows(body, keys);
  return (
    <div className="prg-scroll" tabIndex={0} role="region" aria-label={props.caption}>
      <table className="prg-table">
        <caption>{props.caption}</caption>
        <thead>
          <tr>
            {props.columns.map((c) => (
              <th key={c.key} scope="col" data-align={c.align ?? (rows.some((r) => typeof r[c.key] === "number") ? "end" : "start")}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody ref={body}>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={props.columns.length}>{state === "present" ? "No rows" : STATE_LABEL[state]}</td>
            </tr>
          ) : (
            rows.map((r, i) => {
              return (
                <tr key={keys[i]}>
                  {props.columns.map((c) => (
                    <td key={c.key} data-align={c.align ?? (typeof r[c.key] === "number" ? "end" : "start")}>
                      {c.key === props.rowKey || (!c.unit && isYearField(c.key)) ? formatLabel(r[c.key]) : formatCell(r[c.key], c.unit)}
                    </td>
                  ))}
                </tr>
              );
            })
          )}
        </tbody>
      </table>
    </div>
  );
}

function KeyValue({ props, idPrefix }: P<{ title?: string; data: unknown; fields?: Column[] }>) {
  const record = props.data && typeof props.data === "object" && !Array.isArray(props.data) ? (props.data as Record<string, unknown>) : {};
  const fields: Column[] = props.fields ?? Object.keys(record).map((key) => ({ key, label: key }));
  return (
    <section className="prg-keyvalue" aria-labelledby={props.title ? `${idPrefix}-h` : undefined}>
      {props.title ? (
        <h3 className="prg-section-title" id={`${idPrefix}-h`}>
          {props.title}
        </h3>
      ) : null}
      <dl>
        {fields.map((f) => (
          <div key={f.key} className="prg-kv-row">
            <dt>{f.label}</dt>
            <dd>{!f.unit && isYearField(f.key) ? formatLabel(record[f.key]) : formatCell(record[f.key], f.unit)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Progress({ props, node }: P<{ label: string; value?: number | null; max?: number; unit?: string }>) {
  const max = props.max && props.max > 0 ? props.max : 100;
  const value = typeof props.value === "number" ? Math.min(Math.max(props.value, 0), max) : undefined;
  return (
    <div className="prg-progress">
      <div className="prg-progress-head">
        <span>{props.label}</span>
        <span>
          <ValueOrState value={props.value} state={stateOf(node, "/value")} unit={props.max && value !== undefined ? undefined : props.unit} />
          {props.max && value !== undefined ? ` of ${formatNumber(props.max, props.unit)}` : ""}
        </span>
      </div>
      <progress max={max} value={value} aria-label={props.label} />
    </div>
  );
}

const xy = s.object({ title: s.string(), data: s.array(s.any()), x: s.string(), y: s.array(s.string()), unit: s.string().optional(), labels: s.array(s.string()).optional(), xLabel: s.string().optional() });
const chartFallback = ((p: { title: string }) => p.title) as never;

export const dataEntries: Record<string, CatalogEntry<never>> = {
  Kpi: {
    definition: {
      type: "Kpi",
      role: "data",
      props: s.object({ label: s.string(), value: s.nullableNumber().optional(), unit: s.string().optional(), delta: s.nullableNumber().optional(), deltaLabel: s.string().optional(), goodWhen: s.literal("up", "down").optional() }),
      bindable: ["value", "delta", "unit"],
      requiresBinding: ["value", "delta"],
      a11y: { nameProp: "label" },
    },
    component: Kpi as never,
    fallbackText: ((p: { label: string; value?: number | null; unit?: string }) => (typeof p.value === "number" ? `${p.label}: ${formatNumber(p.value, p.unit)}` : p.label)) as never,
  },
  Table: {
    definition: {
      type: "Table",
      role: "data",
      props: s.object({ caption: s.string(), rows: s.array(s.any()).optional(), columns: s.array(s.object({ key: s.string(), label: s.string(), unit: s.string().optional(), align: s.literal("start", "end").optional() })), rowKey: s.string().optional() }),
      bindable: ["rows"],
      requiresBinding: ["rows"],
      a11y: { nameProp: "caption" },
    },
    component: Table as never,
    fallbackText: ((p: { caption: string }) => p.caption) as never,
  },
  KeyValue: {
    definition: { type: "KeyValue", role: "data", props: s.object({ title: s.string().optional(), data: s.any(), fields: s.array(s.object({ key: s.string(), label: s.string(), unit: s.string().optional() })).optional() }), bindable: ["data"], requiresBinding: ["data"] },
    component: KeyValue as never,
    fallbackText: ((p: { title?: string }) => p.title ?? "") as never,
  },
  Progress: {
    definition: { type: "Progress", role: "data", props: s.object({ label: s.string(), value: s.nullableNumber().optional(), max: s.number().optional(), unit: s.string().optional() }), bindable: ["value", "max"], requiresBinding: ["value", "max"] },
    component: Progress as never,
    fallbackText: ((p: { label: string }) => p.label) as never,
  },
  LineChart: {
    definition: { type: "LineChart", role: "data", props: xy, bindable: ["data"], requiresBinding: ["data"], a11y: { nameProp: "title", requiresTextAlternative: true } },
    component: LineChart as never,
    fallbackText: chartFallback,
  },
  BarChart: {
    definition: { type: "BarChart", role: "data", props: xy, bindable: ["data"], requiresBinding: ["data"], a11y: { nameProp: "title", requiresTextAlternative: true } },
    component: BarChart as never,
    fallbackText: chartFallback,
  },
  DonutChart: {
    definition: { type: "DonutChart", role: "data", props: s.object({ title: s.string(), data: s.array(s.any()), label: s.string(), value: s.string(), unit: s.string().optional() }), bindable: ["data"], requiresBinding: ["data"], a11y: { nameProp: "title", requiresTextAlternative: true } },
    component: DonutChart as never,
    fallbackText: chartFallback,
  },
  Sparkline: {
    definition: { type: "Sparkline", role: "data", props: s.object({ label: s.string(), data: s.array(s.any()), y: s.string(), unit: s.string().optional() }), bindable: ["data"], requiresBinding: ["data"] },
    component: Sparkline as never,
    fallbackText: ((p: { label: string }) => p.label) as never,
  },
};

export { DataTable };
