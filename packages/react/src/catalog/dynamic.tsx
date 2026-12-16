/**
 * Components that show change: they keep their marks when the data moves, so a filter, a slider or a
 * patch reads as one thing becoming another. Figures come from bound data only, as everywhere.
 */
import { useRef, type CSSProperties } from "react";
import { DataTable } from "../charts/index.js";
import { Icon } from "../icons.js";
import { onGrid, usePillSlide, useReorder } from "../motion.js";
import type { CatalogEntry, ComponentRenderProps } from "../types.js";
import { Figure, ValueOrState } from "./figure.js";
import { formatCell, formatLabel, formatNumber, maxOf, noRows, rowsOf, STATE_LABEL, stateOf } from "./format.js";
import { isPlain, optionsOf } from "./interactive.js";
import { s } from "./schema.js";

type P<T> = ComponentRenderProps<T>;
const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** A choice of a few, all in view. Native radios, so arrows, forms and screen readers just work. */
function Segmented({ props, state, idPrefix }: P<{ label: string; options: unknown; stateKey: string; defaultValue?: string | number }>) {
  const options = optionsOf(props.options);
  const current = state.get(props.stateKey);
  const list = useRef<HTMLDivElement>(null);
  usePillSlide(list, options.findIndex((o) => o.value === current));
  return (
    <div className="prg-field">
      <span className="prg-field-name" id={`${idPrefix}-g`}>
        {props.label}
      </span>
      <div ref={list} className="prg-segmented" role="radiogroup" aria-labelledby={`${idPrefix}-g`}>
        {options.map((o, i) => (
          <label key={i}>
            <input type="radio" name={`${idPrefix}-g`} checked={o.value === current} onChange={() => state.set(props.stateKey, o.value)} />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

/** Takes effect at once, where a checkbox waits for a form. */
function Switch({ props, state, idPrefix }: P<{ label: string; stateKey: string; defaultValue?: boolean }>) {
  return (
    <div className="prg-field prg-field-inline prg-switch">
      <label htmlFor={`${idPrefix}-w`}>{props.label}</label>
      <input id={`${idPrefix}-w`} type="checkbox" role="switch" checked={state.get(props.stateKey) === true} onChange={(e) => state.set(props.stateKey, e.target.checked)} />
    </div>
  );
}

/** A small count, one step at a time. */
function Stepper({ props, state, idPrefix }: P<{ label: string; min: number; max: number; step?: number; stateKey: string; defaultValue?: number; unit?: string }>) {
  const raw = state.get(props.stateKey);
  const value = isNumber(raw) ? raw : props.min;
  const step = props.step && props.step > 0 ? props.step : 1;
  const button = (sign: 1 | -1, name: string) => {
    const to = onGrid(value + sign * step, props.min, step);
    // A value that starts outside the range comes back to its edge.
    const next = value < props.min || value > props.max ? Math.min(Math.max(to, props.min), props.max) : to;
    const end = next < props.min || next > props.max || (next - value) * sign <= 0;
    return (
      <button type="button" aria-label={`${name} ${props.label}`} aria-disabled={end || undefined} onClick={() => end || state.set(props.stateKey, next)}>
        <Icon name={sign > 0 ? "plus" : "flat"} />
      </button>
    );
  };
  return (
    <div className="prg-field" role="group" aria-labelledby={`${idPrefix}-n`}>
      <span className="prg-field-name" id={`${idPrefix}-n`}>
        {props.label}
      </span>
      <div className="prg-stepper">
        {button(-1, "Decrease")}
        <output>
          <Figure value={value} unit={props.unit} />
        </output>
        {button(1, "Increase")}
      </div>
    </div>
  );
}

/** Options from host data, each with its own words and figure, to pick one of. */
function Choices({ props, node, state, idPrefix }: P<{ label: string; options: unknown; stateKey: string; valueKey: string; labelKey?: string; detailKey?: string; amountKey?: string; unit?: string; amountLabel?: string; defaultValue?: string | number }>) {
  const rows = rowsOf(props.options).filter((row) => isPlain(row[props.valueKey]));
  const current = state.get(props.stateKey);
  return (
    <fieldset className="prg-choices">
      <legend>{props.label}</legend>
      {rows.length === 0 ? <p className="prg-value-state">{noRows(node, "/options", "No options")}</p> : null}
      <div className="prg-choice-list">
        {rows.map((row, i) => {
          const value = row[props.valueKey];
          const amount = props.amountKey ? row[props.amountKey] : undefined;
          return (
            <label key={i} className="prg-choice">
              <input type="radio" name={`${idPrefix}-o`} checked={value === current} onChange={() => state.set(props.stateKey, value as never)} />
              <span className="prg-choice-name">{formatLabel(row[props.labelKey ?? props.valueKey])}</span>
              {props.amountKey ? (
                <span className="prg-choice-amount">
                  {isNumber(amount) ? <Figure value={amount} unit={props.unit} /> : <span className="prg-value-state">{STATE_LABEL.null}</span>}
                  {isNumber(amount) && props.amountLabel ? <small> {props.amountLabel}</small> : null}
                </span>
              ) : null}
              {props.detailKey ? <span className="prg-choice-detail">{formatCell(row[props.detailKey])}</span> : null}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

const MAX_RANKED = 20;

/** Largest first. When the data changes, each row keeps its identity and travels to its new place. */
function Ranking({ props, node }: P<{ title: string; data: unknown; label: string; value: string; unit?: string; change?: string; changeUnit?: string }>) {
  const list = useRef<HTMLOListElement>(null);
  const all = rowsOf(props.data);
  const rows = all
    .map((row, i) => ({ row, i, value: row[props.value] }))
    .sort((a, b) => (isNumber(b.value) ? b.value : -Infinity) - (isNumber(a.value) ? a.value : -Infinity) || a.i - b.i);
  const seen = new Map<string, number>();
  const keys = rows.map(({ row }) => {
    const name = String(row[props.label]);
    const n = seen.get(name) ?? 0;
    seen.set(name, n + 1);
    return `${n} ${name}`;
  });
  const most = Math.max(...rows.map((r) => (isNumber(r.value) ? Math.abs(r.value) : 0)));
  const shares = rows.map((r) => (isNumber(r.value) && most > 0 ? Math.abs(r.value) / most : 0));
  useReorder(list, keys, shares);
  const columns = [props.label, props.value, ...(props.change ? [props.change] : [])];
  if (all.length > MAX_RANKED) return <DataTable rows={rows.map((r) => r.row)} columns={columns} caption={props.title} unit={{ [props.value]: props.unit, ...(props.change ? { [props.change]: props.changeUnit } : {}) }} />;
  return (
    <figure className="prg-chart prg-ranking">
      <figcaption className="prg-chart-title">{props.title}</figcaption>
      {rows.length === 0 ? <p className="prg-value-state">{noRows(node, "/data", "No rows")}</p> : null}
      <ol ref={list}>
        {rows.map(({ row, value }, i) => {
          const change = props.change ? row[props.change] : undefined;
          return (
            <li key={keys[i]}>
              <span className="prg-ranking-name">{formatLabel(row[props.label])}</span>
              {isNumber(change) ? (
                <span className="prg-ranking-change">
                  <Icon name={change > 0 ? "up" : change < 0 ? "down" : "flat"} />
                  <span className="prg-sr">{change > 0 ? "up " : change < 0 ? "down " : ""}</span>
                  {formatNumber(Math.abs(change), props.changeUnit)}
                </span>
              ) : null}
              <span className="prg-ranking-value">{isNumber(value) ? <Figure value={value} unit={props.unit} /> : STATE_LABEL.null}</span>
              <span className="prg-ranking-track" aria-hidden="true">
                <i data-bar="" data-negative={(isNumber(value) && value < 0) || undefined} style={{ "--prg-share": shares[i] } as CSSProperties} />
              </span>
            </li>
          );
        })}
      </ol>
    </figure>
  );
}

/** How far along one figure is, as an arc that sweeps to each new value. */
function Gauge({ props, node, idPrefix }: P<{ label: string; value?: number | null; max?: number; unit?: string }>) {
  const max = maxOf(props.max, node);
  const value = isNumber(props.value) ? props.value : undefined;
  const share = value === undefined || !max ? 0 : Math.min(Math.max(value / max, 0), 1);
  const arc = "M22.5,97.5A53,53 0 1 1 97.5,97.5";
  return (
    <div className="prg-chart prg-gauge" role="group" aria-labelledby={`${idPrefix}-l`}>
      <div className="prg-gauge-dial">
        <svg viewBox="0 0 120 108" aria-hidden="true">
          <path d={arc} pathLength={100} />
          <path d={arc} pathLength={100} data-empty={share === 0 || undefined} style={{ strokeDashoffset: 100 - share * 100 }} />
        </svg>
        <div className="prg-gauge-value" style={{ "--prg-chars": value === undefined ? 14 : formatNumber(value, props.unit).length } as CSSProperties}>
          <ValueOrState value={props.value} state={stateOf(node, "/value")} unit={props.unit} />
        </div>
      </div>
      <div>
        <div className="prg-gauge-label" id={`${idPrefix}-l`}>
          {props.label}
        </div>
        {props.max && max && value !== undefined ? <div className="prg-gauge-max">of {formatNumber(max, props.unit)}</div> : null}
      </div>
    </div>
  );
}

const STEP_WORDS = { done: "done", active: "in progress", failed: "failed", todo: "not started" } as const;

/** Where a process stands. The line fills as steps finish. A status with no mark of its own is shown in the host's word. */
function Steps({ props, node, idPrefix }: P<{ title?: string; items: unknown; labelKey: string; statusKey: string; detailKey?: string }>) {
  const items = rowsOf(props.items);
  return (
    <section className="prg-steps" aria-labelledby={props.title ? `${idPrefix}-h` : undefined}>
      {props.title ? (
        <h3 className="prg-section-title" id={`${idPrefix}-h`}>
          {props.title}
        </h3>
      ) : null}
      {items.length === 0 ? <p className="prg-value-state">{noRows(node, "/items", "No steps")}</p> : null}
      <ol>
        {items.map((item, i) => {
          const raw = item[props.statusKey];
          const status = typeof raw === "string" && Object.hasOwn(STEP_WORDS, raw) ? (raw as keyof typeof STEP_WORDS) : undefined;
          const word = status ? STEP_WORDS[status] : isPlain(raw) ? raw : undefined;
          return (
            <li key={i} data-status={status} aria-current={status === "active" ? "step" : undefined}>
              <span className="prg-step-mark"><Icon name={status === "failed" ? "cross" : "check"} /></span>
              <span className="prg-step-label">
                {formatCell(item[props.labelKey])}
                {word === undefined ? null : <span className={status ? "prg-sr" : "prg-step-word"}> ({word})</span>}
              </span>
              {props.detailKey && item[props.detailKey] != null ? <span className="prg-step-detail">{formatCell(item[props.detailKey])}</span> : null}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

const named = { nameProp: "label" } as const;

export const dynamicEntries: Record<string, CatalogEntry<never>> = {
  Segmented: {
    definition: { type: "Segmented", role: "interactive", props: s.object({ label: s.string(), options: s.array(s.any()), stateKey: s.string(), defaultValue: s.any().optional() }), bindable: ["options", "defaultValue"], a11y: named },
    component: Segmented as never,
  },
  Switch: {
    definition: { type: "Switch", role: "interactive", props: s.object({ label: s.string(), stateKey: s.string(), defaultValue: s.boolean().optional() }), a11y: named },
    component: Switch as never,
  },
  Stepper: {
    definition: { type: "Stepper", role: "interactive", props: s.object({ label: s.string(), min: s.number(), max: s.number(), step: s.number().optional(), stateKey: s.string(), defaultValue: s.number().optional(), unit: s.string().optional() }), bindable: ["min", "max", "defaultValue"], a11y: named },
    component: Stepper as never,
  },
  Choices: {
    definition: { type: "Choices", role: "interactive", props: s.object({ label: s.string(), options: s.array(s.any()).optional(), stateKey: s.string(), valueKey: s.string(), labelKey: s.string().optional(), detailKey: s.string().optional(), amountKey: s.string().optional(), unit: s.string().optional(), amountLabel: s.string().optional(), defaultValue: s.any().optional() }), bindable: ["options", "defaultValue"], requiresBinding: ["options"], a11y: named },
    component: Choices as never,
  },
  Ranking: {
    definition: { type: "Ranking", role: "data", props: s.object({ title: s.string(), data: s.array(s.any()).optional(), label: s.string(), value: s.string(), unit: s.string().optional(), change: s.string().optional(), changeUnit: s.string().optional() }), bindable: ["data"], requiresBinding: ["data"], a11y: { nameProp: "title" } },
    component: Ranking as never,
  },
  Gauge: {
    definition: { type: "Gauge", role: "data", props: s.object({ label: s.string(), value: s.nullableNumber().optional(), max: s.number().optional(), unit: s.string().optional() }), bindable: ["value", "max"], requiresBinding: ["value", "max"], a11y: named },
    component: Gauge as never,
  },
  Steps: {
    definition: { type: "Steps", role: "planning", props: s.object({ title: s.string().optional(), items: s.array(s.any()).optional(), labelKey: s.string(), statusKey: s.string(), detailKey: s.string().optional() }), bindable: ["items"], requiresBinding: ["items"] },
    component: Steps as never,
  },
};
