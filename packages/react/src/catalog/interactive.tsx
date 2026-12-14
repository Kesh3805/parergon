/**
 * Interactive controls write surface-local state (P07) or dispatch host actions (P08).
 * Native form elements are used for built-in keyboard and screen-reader support.
 */
import type { FormEvent } from "react";
import type { CatalogEntry, ComponentRenderProps } from "../types.js";
import { formatNumber } from "./format.js";
import { actionRef, s } from "./schema.js";

type P<T> = ComponentRenderProps<T>;
type Option = string | number | { label: string; value: string | number };

const optionValue = (o: Option) => (typeof o === "object" ? o.value : o);
const optionLabel = (o: Option) => (typeof o === "object" ? o.label : String(o));

function Select({ props, state, idPrefix }: P<{ label: string; options: Option[]; stateKey: string; defaultValue?: string | number }>) {
  const options = Array.isArray(props.options) ? props.options : [];
  const current = state.get(props.stateKey);
  const index = options.findIndex((o) => optionValue(o) === current);
  return (
    <div className="prg-field">
      <label htmlFor={`${idPrefix}-s`}>{props.label}</label>
      <select id={`${idPrefix}-s`} value={index >= 0 ? String(index) : ""} onChange={(e) => state.set(props.stateKey, optionValue(options[Number(e.target.value)]!))}>
        {index < 0 ? <option value="">Choose…</option> : null}
        {options.map((o, i) => (
          <option key={i} value={String(i)}>
            {optionLabel(o)}
          </option>
        ))}
      </select>
    </div>
  );
}

function Slider({ props, state, idPrefix }: P<{ label: string; min: number; max: number; step?: number; stateKey: string; defaultValue?: number; unit?: string }>) {
  const raw = state.get(props.stateKey);
  const value = typeof raw === "number" ? raw : props.min;
  return (
    <div className="prg-field">
      <div className="prg-field-head">
        <label htmlFor={`${idPrefix}-r`}>{props.label}</label>
        <output htmlFor={`${idPrefix}-r`} aria-hidden="true">
          {formatNumber(value, props.unit)}
        </output>
      </div>
      <input
        id={`${idPrefix}-r`}
        type="range"
        min={props.min}
        max={props.max}
        step={props.step ?? 1}
        value={value}
        aria-valuetext={formatNumber(value, props.unit)}
        onChange={(e) => state.set(props.stateKey, Number(e.target.value))}
      />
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

function ActionFeedback({ status, error, confirmText, confirm, cancel }: { status: string; error?: string | undefined; confirmText?: string | undefined; confirm: () => void; cancel: () => void }) {
  if (status === "confirming") {
    return (
      <div className="prg-confirm" role="alertdialog" aria-label="Confirm action">
        <span>{confirmText}</span>
        <button type="button" className="prg-button" data-variant="primary" onClick={confirm}>
          Confirm
        </button>
        <button type="button" className="prg-button" onClick={cancel}>
          Cancel
        </button>
      </div>
    );
  }
  return (
    <span className="prg-action-status" role="status" data-status={status}>
      {status === "pending" ? "Working…" : status === "success" ? "Done" : status === "error" ? error ?? "Failed" : ""}
    </span>
  );
}

function Button({ props, action }: P<{ label: string; onPress: unknown; variant?: "primary" | "secondary" | "danger" }>) {
  const a = action("onPress");
  return (
    <div className="prg-action">
      <button type="button" className="prg-button" data-variant={props.variant ?? "secondary"} disabled={a.state.status === "pending" || a.state.status === "confirming"} aria-disabled={a.state.status === "error" && a.state.error === "This action is not available." ? true : undefined} onClick={a.run}>
        {props.label}
      </button>
      <ActionFeedback status={a.state.status} error={a.state.error} confirmText={a.confirmText} confirm={a.confirm} cancel={a.cancel} />
    </div>
  );
}

/** A form groups controls; on submit it dispatches its action with the payload plus the named state values. */
function Form({ props, children, action, idPrefix }: P<{ title?: string; submitLabel?: string; onSubmit: unknown }>) {
  const a = action("onSubmit");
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
        <button type="submit" className="prg-button" data-variant="primary" disabled={a.state.status === "pending" || a.state.status === "confirming"}>
          {props.submitLabel ?? "Submit"}
        </button>
        <ActionFeedback status={a.state.status} error={a.state.error} confirmText={a.confirmText} confirm={a.confirm} cancel={a.cancel} />
      </div>
    </form>
  );
}

const option = s.any();

export const interactiveEntries: Record<string, CatalogEntry<never>> = {
  Select: {
    definition: { type: "Select", role: "interactive", props: s.object({ label: s.string(), options: s.array(option), stateKey: s.string(), defaultValue: s.any().optional() }), bindable: ["options", "defaultValue"], a11y: { nameProp: "label" } },
    component: Select as never,
    fallbackText: ((p: { label: string }) => p.label) as never,
  },
  Slider: {
    definition: { type: "Slider", role: "interactive", props: s.object({ label: s.string(), min: s.number(), max: s.number(), step: s.number().optional(), stateKey: s.string(), defaultValue: s.number().optional(), unit: s.string().optional() }), bindable: ["min", "max", "defaultValue"], a11y: { nameProp: "label" } },
    component: Slider as never,
    fallbackText: ((p: { label: string }) => p.label) as never,
  },
  Checkbox: {
    definition: { type: "Checkbox", role: "interactive", props: s.object({ label: s.string(), stateKey: s.string(), defaultValue: s.boolean().optional() }), a11y: { nameProp: "label" } },
    component: Checkbox as never,
    fallbackText: ((p: { label: string }) => p.label) as never,
  },
  Button: {
    definition: { type: "Button", role: "interactive", props: s.object({ label: s.string(), onPress: actionRef(), variant: s.literal("primary", "secondary", "danger").optional() }), actionProps: ["onPress"], a11y: { nameProp: "label" } },
    component: Button as never,
    fallbackText: ((p: { label: string }) => p.label) as never,
  },
  Form: {
    definition: { type: "Form", role: "interactive", props: s.object({ title: s.string().optional(), submitLabel: s.string().optional(), onSubmit: actionRef() }), children: ["Select", "Slider", "Checkbox", "Text", "Stack", "Row"], actionProps: ["onSubmit"] },
    component: Form as never,
    fallbackText: ((p: { title?: string }) => p.title ?? "") as never,
  },
};
