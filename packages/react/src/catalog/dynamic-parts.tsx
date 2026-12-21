/**
 * How the components in dynamic.tsx are drawn. Loaded on demand (the provider asks for it as it
 * mounts), so it is not in the first load; their definitions, and so validation, are.
 */
import { useRef, useState, type CSSProperties, type FormEvent } from "react";
import type * as Actions from "../actions.js";
import { ActionFeedback, busy } from "./action-feedback.js";
import type { calculate } from "@parergon/core";
import calculation from "../sets/calculation.js";
import type { useStreaming } from "../streaming.js";
import type * as Charts from "../charts/index.js";
import type * as Icons from "../icons.js";
import type * as Motion from "../motion.js";
import type { ComponentRenderProps } from "../types.js";
import type * as FigureParts from "./figure.js";
import type * as Format from "./format.js";
import type * as Interactive from "./options.js";

/**
 * What these components use from the first load, handed over when the part loads rather than imported:
 * imported, a bundler would split the shared code into a chunk of its own, and the first load would grow.
 */
export interface Deps {
  readonly DataTable: typeof Charts.DataTable;
  readonly Pick: typeof Charts.Pick;
  readonly pickedOf: typeof Charts.pickedOf;
  readonly Icon: typeof Icons.Icon;
  readonly onGrid: typeof Motion.onGrid;
  readonly usePillSlide: typeof Motion.usePillSlide;
  readonly useReorder: typeof Motion.useReorder;
  readonly Figure: typeof FigureParts.Figure;
  readonly Titled: typeof FigureParts.Titled;
  readonly ValueOrState: typeof FigureParts.ValueOrState;
  readonly formatCell: typeof Format.formatCell;
  readonly formatLabel: typeof Format.formatLabel;
  readonly formatNumber: typeof Format.formatNumber;
  readonly maxOf: typeof Format.maxOf;
  readonly noRows: typeof Format.noRows;
  readonly rowsOf: typeof Format.rowsOf;
  readonly STATE_LABEL: typeof Format.STATE_LABEL;
  readonly stateOf: typeof Format.stateOf;
  readonly isPlain: typeof Interactive.isPlain;
  readonly optionsOf: typeof Interactive.optionsOf;
  readonly useGlide: typeof Motion.useGlide;
  readonly calculate: typeof calculate;
  readonly useStreaming: typeof useStreaming;
  readonly UNAVAILABLE: typeof Actions.UNAVAILABLE;
}

type P<T> = ComponentRenderProps<T>;
const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export default function parts({ DataTable, Pick, pickedOf, Icon, onGrid, usePillSlide, useReorder, Figure, Titled, ValueOrState, formatCell, formatLabel, formatNumber, maxOf, noRows, rowsOf, STATE_LABEL, stateOf, isPlain, optionsOf, useGlide, calculate, useStreaming, UNAVAILABLE }: Deps) {

function Button({ props, action }: P<{ label: string; onPress: unknown; variant?: "primary" | "secondary" | "danger" }>) {
  const a = action("onPress");
  const button = useRef<HTMLButtonElement>(null);
  // aria-disabled, not disabled: a disabled button drops keyboard focus to the page.
  return (
    <div className="prg-action">
      <button ref={button} type="button" className="prg-button" data-variant={props.variant ?? "secondary"} aria-disabled={busy(a.state) || a.state === UNAVAILABLE || undefined} onClick={a.run}>
        {props.label}
      </button>
      <ActionFeedback action={a} trigger={button} />
    </div>
  );
}

/** A form groups controls; on submit it dispatches its action with the payload plus the named state values. */
function Form({ props, children, action, idPrefix }: P<{ title?: string; submitLabel?: string; onSubmit: unknown }>) {
  const a = action("onSubmit");
  const button = useRef<HTMLButtonElement>(null);
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    a.run();
  };
  return (
    <form className="prg-form" onSubmit={onSubmit} aria-labelledby={props.title ? `${idPrefix}-h` : undefined}>
      {props.title ? (
        <h3 className="prg-section-title" id={`${idPrefix}-h`}>
          {props.title}
        </h3>
      ) : null}
      {children}
      <div className="prg-action">
        <button ref={button} type="submit" className="prg-button" data-variant="primary" aria-disabled={busy(a.state) || a.state === UNAVAILABLE || undefined}>
          {props.submitLabel ?? "Submit"}
        </button>
        <ActionFeedback action={a} trigger={button} />
      </div>
    </form>
  );
}

  const Calculation = calculation({ calculate, Figure, formatNumber, stateOf, STATE_LABEL, useStreaming });
function Select({ props, state, idPrefix }: P<{ label: string; options: unknown; stateKey: string; defaultValue?: string | number }>) {
  const options = optionsOf(props.options);
  const current = state.get(props.stateKey);
  const index = options.findIndex((o) => o.value === current);
  return (
    <div className="prg-field">
      <label htmlFor={`${idPrefix}-s`}>{props.label}</label>
      <select id={`${idPrefix}-s`} value={index >= 0 ? String(index) : ""} onChange={(e) => state.set(props.stateKey, options[Number(e.target.value)]!.value)}>
        {index < 0 ? <option value="">Choose…</option> : null}
        {options.map((o, i) => (
          <option key={i} value={String(i)}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function Slider({ props, state, idPrefix }: P<{ label: string; min: number; max: number; step?: number; stateKey: string; defaultValue?: number; unit?: string }>) {
  const raw = state.get(props.stateKey);
  const value = typeof raw === "number" ? raw : props.min;
  const step = props.step && props.step > 0 ? props.step : 1;
  const input = useRef<HTMLInputElement>(null);
  const glide = useGlide(input, value, props.min, props.max, step);
  // The first position only: after that the thumb belongs to useGlide.
  const [first] = useState({ value, style: { "--prg-fill": `${(100 * (value - props.min)) / (props.max - props.min || 1)}%` } as CSSProperties });
  return (
    <div className="prg-field">
      <div className="prg-field-head">
        <label htmlFor={`${idPrefix}-r`}>{props.label}</label>
        <output htmlFor={`${idPrefix}-r`} aria-hidden="true">
          {formatNumber(value, props.unit)}
        </output>
      </div>
      <input
        ref={input}
        id={`${idPrefix}-r`}
        type="range"
        min={props.min}
        max={props.max}
        step={step}
        defaultValue={first.value}
        style={first.style}
        aria-valuetext={formatNumber(value, props.unit)}
        onPointerDown={glide.onPointerDown}
        onKeyDown={glide.onKeyDown}
        onChange={(e) => {
          const next = glide.read(Number(e.target.value));
          if (next !== raw) state.set(props.stateKey, next);
        }}
      />
    </div>
  );
}

type FieldKind = "text" | "multiline" | "number" | "date" | "time" | "datetime-local";

/** Keeps what was typed as text, whatever the kind. There is no password kind: an answer may not ask for one. */
function TextField({ props, state, idPrefix }: P<{ label: string; stateKey: string; kind?: FieldKind; defaultValue?: string; placeholder?: string }>) {
  const raw = state.get(props.stateKey);
  const kind = props.kind ?? "text";
  const field = {
    id: `${idPrefix}-t`,
    value: typeof raw === "string" ? raw : "",
    placeholder: props.placeholder,
    onChange: (e: { readonly target: { readonly value: string } }) => state.set(props.stateKey, e.target.value),
  };
  return (
    <div className="prg-field">
      <label htmlFor={field.id}>{props.label}</label>
      {kind === "multiline" ? <textarea rows={3} {...field} /> : <input type={kind} {...field} />}
    </div>
  );
}

function Checkbox({ props, state, idPrefix }: P<{ label: string; stateKey: string; defaultValue?: boolean }>) {
  return (
    <div className="prg-field prg-field-inline">
      <input id={`${idPrefix}-c`} type="checkbox" checked={state.get(props.stateKey) === true} onChange={(e) => state.set(props.stateKey, e.target.checked)} />
      <label htmlFor={`${idPrefix}-c`}>{props.label}</label>
    </div>
  );
}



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
              {props.detailKey && row[props.detailKey] != null ? <span className="prg-choice-detail">{formatCell(row[props.detailKey])}</span> : null}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

const MAX_RANKED = 20;

/** Largest first. When the data changes, each row keeps its identity and travels to its new place. */
function Ranking({ props, node, state }: P<{ title: string; data: unknown; label: string; value: string; unit?: string; change?: string; changeUnit?: string; selectKey?: string }>) {
  const picked = pickedOf(state, props.selectKey);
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
    <figure className="prg-chart prg-ranking" data-picking={rows.some(({ row }) => String(row[props.label]) === picked) || undefined}>
      <figcaption className="prg-chart-title">{props.title}</figcaption>
      {rows.length === 0 ? <p className="prg-value-state">{noRows(node, "/data", "No rows")}</p> : null}
      <ol ref={list}>
        {rows.map(({ row, value }, i) => {
          const change = props.change ? row[props.change] : undefined;
          const id = String(row[props.label]);
          const on = id === picked;
          const name = formatLabel(row[props.label]);
          return (
            <li key={keys[i]} data-picked={on || undefined}>
              <span className="prg-ranking-name">{props.selectKey ? <Pick on={on} set={() => state.set(props.selectKey!, on ? null : id)} text={name} /> : name}</span>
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
    <Titled kind="steps" title={props.title} idPrefix={idPrefix}>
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
    </Titled>
  );
}

  return { Button, Form, Calculation, Select, Slider, TextField, Checkbox, Segmented, Switch, Stepper, Choices, Ranking, Gauge, Steps };
}
