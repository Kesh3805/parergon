import { Fragment, useRef } from "react";
import { later } from "./later.js";
import { BarChart, DataTable, LineChart, Pick, pickedOf } from "../charts/index.js";
import { Icon } from "../icons.js";
import { useNewRows } from "../motion.js";
import type { CatalogEntry, ComponentRenderProps } from "../types.js";
import { Titled, ValueOrState } from "./figure.js";
import { formatNumber, formatField, headOf, isLong, isTotal, rowsOf, STATE_LABEL, stateOf, maxOf } from "./format.js";
import { s } from "./schema.js";

type P<T> = ComponentRenderProps<T>;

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
  /** Said once, over each group. */
  group?: boolean;
}

function Table({ props, node, state: local }: P<{ caption: string; rows: unknown; columns: Column[]; rowKey?: string; groupBy?: string; selectKey?: string }>) {
  const rows = rowsOf(props.rows);
  const { rowKey, selectKey } = props;
  const picked = pickedOf(local, selectKey);
  const cell = (c: Column, r: Record<string, unknown>) => formatField(c.key, r[c.key], c.unit, c.key === rowKey || undefined);
  const state = stateOf(node, "/rows");
  const body = useRef<HTMLTableSectionElement>(null);
  const keys = rows.map((r, i) => String(rowKey && /^(string|number)$/.test(typeof r[rowKey]) ? r[rowKey] : i));
  const by = props.columns.length > 1 ? props.columns.find((c) => c.key === props.groupBy) : undefined;
  const own = (c: Column) => c !== by && !(by && c.group);
  const columns = props.columns.filter(own);
  const heads = rows.map((_, i) => headOf(rows, i, by, props.columns.filter((c) => c !== by && !own(c))));
  useNewRows(body, keys.flatMap((k, i) => (heads[i] ? [`${k} head`, k] : [k])));
  return (
    <div className="prg-scroll" tabIndex={0} role="region" aria-label={props.caption}>
      <table className="prg-table">
        <caption>
          <span>{props.caption}</span>
        </caption>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} scope="col" data-align={c.align ?? (rows.some((r) => typeof r[c.key] === "number") ? "end" : "start")}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody ref={body}>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length}>{state === "present" ? "No rows" : STATE_LABEL[state]}</td>
            </tr>
          ) : (
            rows.map((r, i) => {
              // A row that can be chosen is named by its key, which every part sharing the selection knows it by.
              const id = rowKey && selectKey ? String(r[rowKey]) : undefined;
              const on = id !== undefined && id === picked;
              return (
                <Fragment key={keys[i]}>
                {heads[i] ? <tr className="prg-group"><th scope="colgroup" colSpan={columns.length}><span>{heads[i]}</span></th></tr> : null}
                <tr data-picked={on || undefined} data-total={(columns[0] && isTotal(cell(columns[0], r), i === rows.length - 1)) || undefined}>
                  {columns.map((c, j) => {
                    const Cell = j === 0 ? "th" : "td"; // So that reading down a column says whose figure it is.
                    const text = cell(c, r);
                    return (
                    <Cell key={c.key} scope={j === 0 ? "row" : undefined} data-align={c.align ?? (typeof r[c.key] === "number" ? "end" : "start")} data-long={isLong(text) || undefined}>
                      {j === 0 && id !== undefined ? <Pick on={on} set={() => local.set(selectKey!, on ? null : id)} text={text} /> : text}
                    </Cell>
                    );
                  })}
                </tr>
                </Fragment>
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
    <Titled kind="keyvalue" title={props.title} idPrefix={idPrefix}>
      <dl>
        {fields.map((f) => (
          <div key={f.key} className="prg-kv-row">
            <dt>{f.label}</dt>
            <dd>{formatField(f.key, record[f.key], f.unit)}</dd>
          </div>
        ))}
      </dl>
    </Titled>
  );
}

function Progress({ props, node }: P<{ label: string; value?: number | null; max?: number; unit?: string }>) {
  const max = maxOf(props.max, node);
  const value = max && typeof props.value === "number" ? Math.min(Math.max(props.value, 0), max) : undefined;
  return (
    <div className="prg-progress">
      <div className="prg-progress-head">
        <span>{props.label}</span>
        <span>
          <ValueOrState value={props.value} state={stateOf(node, "/value")} unit={props.max && value !== undefined ? undefined : props.unit} />
          {props.max && value !== undefined ? ` of ${formatNumber(props.max, props.unit)}` : ""}
        </span>
      </div>
      {max ? <progress max={max} value={value} aria-label={props.label} /> : null}
    </div>
  );
}

/** Drawn by a part loaded on demand, with the other rarely needed components. */
const Calculation = later("Calculation");

/** A shared selection: the state key that holds the chosen id, and the id chosen at first. */
const pick = { selectKey: s.string().optional(), defaultSelected: s.any().optional() };
const xy = s.object({ title: s.string(), data: s.array(s.any()), x: s.string(), y: s.array(s.string()), unit: s.string().optional(), labels: s.array(s.string()).optional(), xLabel: s.string().optional(), ...pick });
const chart = { bindable: ["data", "defaultSelected"], requiresBinding: ["data"], a11y: { nameProp: "title", requiresTextAlternative: true } } as const;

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
    fallbackText: ((p: { label: string; value?: number | null; unit?: string }) => (typeof p.value === "number" ? `${p.label ?? ""}: ${formatNumber(p.value, p.unit)}`.replace(/^: /, "") : (p.label ?? ""))) as never,
  },
  Table: {
    definition: {
      type: "Table",
      role: "data",
      props: s.object({ caption: s.string(), rows: s.array(s.any()).optional(), columns: s.array(s.object({ key: s.string(), label: s.string(), unit: s.string().optional(), align: s.literal("start", "end").optional(), group: s.boolean().optional() })), rowKey: s.string().optional(), groupBy: s.string().optional(), ...pick }),
      bindable: ["rows", "defaultSelected"],
      requiresBinding: ["rows"],
      a11y: { nameProp: "caption" },
    },
    component: Table as never,
  },
  KeyValue: {
    definition: { type: "KeyValue", role: "data", props: s.object({ title: s.string().optional(), data: s.any(), fields: s.array(s.object({ key: s.string(), label: s.string(), unit: s.string().optional() })).optional() }), bindable: ["data"], requiresBinding: ["data"] },
    component: KeyValue as never,
  },
  Progress: {
    definition: { type: "Progress", role: "data", props: s.object({ label: s.string(), value: s.nullableNumber().optional(), max: s.number().optional(), unit: s.string().optional() }), bindable: ["value", "max"], requiresBinding: ["value", "max"] },
    component: Progress as never,
  },
  Calculation: {
    definition: {
      type: "Calculation",
      role: "data",
      props: s.object({ label: s.string(), stateKey: s.string(), how: s.literal("add", "subtract", "multiply", "divide", "min", "max"), terms: s.array(s.object({ label: s.string(), value: s.any().optional(), unit: s.string().optional() })), unit: s.string().optional(), note: s.string().optional() }),
      bindable: ["terms"],
      a11y: { nameProp: "label" },
    },
    component: Calculation as never,
  },
  LineChart: {
    definition: { type: "LineChart", role: "data", props: xy, ...chart },
    component: LineChart as never,
  },
  BarChart: {
    definition: { type: "BarChart", role: "data", props: xy, ...chart },
    component: BarChart as never,
  },
  DonutChart: {
    definition: { type: "DonutChart", role: "data", props: s.object({ title: s.string(), data: s.array(s.any()), label: s.string(), value: s.string(), unit: s.string().optional(), ...pick }), ...chart },
    component: later("DonutChart") as never,
  },
  Sparkline: {
    definition: { type: "Sparkline", role: "data", props: s.object({ label: s.string(), data: s.array(s.any()), y: s.string(), unit: s.string().optional() }), bindable: ["data"], requiresBinding: ["data"] },
    component: later("Sparkline") as never,
  },
};

export { DataTable };
