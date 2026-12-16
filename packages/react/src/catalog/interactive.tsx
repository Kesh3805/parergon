/**
 * Interactive controls write surface-local state (P07) or dispatch host actions (P08).
 * Native form elements are used for built-in keyboard and screen-reader support.
 */
import { useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent, type RefObject } from "react";
import { UNAVAILABLE } from "../actions.js";
import { Icon } from "../icons.js";
import { useGlide } from "../motion.js";
import type { ActionState, CatalogEntry, ComponentRenderProps } from "../types.js";
import { formatNumber } from "./format.js";
import { actionRef, s } from "./schema.js";

type P<T> = ComponentRenderProps<T>;

export const isPlain = (v: unknown): v is string | number => typeof v === "string" || typeof v === "number";
/** Options are a value, or a value with a name. Anything else is left out, so one bad option never takes the rest with it. */
export function optionsOf(raw: unknown): { readonly value: string | number; readonly label: string }[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((o) => {
    const { value, label } = typeof o === "object" && o !== null ? (o as Record<string, unknown>) : { value: o, label: o };
    return isPlain(value) ? [{ value, label: String(isPlain(label) ? label : value) }] : [];
  });
}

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

type Controller = ReturnType<ComponentRenderProps["action"]>;
type Trigger = RefObject<HTMLButtonElement | null>;
export const busy = (s: ActionState) => s.status === "pending" || s.status === "confirming";

/** The question takes focus when it opens and gives it back to the control when it closes. */
function Confirm({ action: a, trigger }: { readonly action: Controller; readonly trigger: Trigger }) {
  const box = useRef<HTMLDivElement>(null);
  const yes = useRef<HTMLButtonElement>(null);
  // Layout effect: its cleanup runs while the question, and focus inside it, is still in the page.
  useLayoutEffect(() => {
    const node = box.current;
    const opener = trigger.current;
    yes.current?.focus();
    return () => {
      if (node?.contains(document.activeElement)) opener?.focus();
    };
  }, [trigger]);
  return (
    <div
      ref={box}
      className="prg-confirm"
      role="alertdialog"
      aria-label={a.confirmText}
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.stopPropagation();
        a.cancel();
      }}
    >
      <span>{a.confirmText}</span>
      <button ref={yes} type="button" className="prg-button" data-variant="primary" onClick={a.confirm}>
        Confirm
      </button>
      <button type="button" className="prg-button" onClick={a.cancel}>
        Cancel
      </button>
    </div>
  );
}

/** What the host says happened, when its result carries a message. */
function messageOf(result: unknown): string | undefined {
  const message = typeof result === "object" && result !== null ? (result as { message?: unknown }).message : undefined;
  return typeof message === "string" && message ? message : undefined;
}

export function ActionFeedback({ action: a, trigger }: { readonly action: Controller; readonly trigger: Trigger }) {
  const { status, error, result } = a.state;
  return (
    <>
      {status === "confirming" ? <Confirm action={a} trigger={trigger} /> : null}
      <span className="prg-action-status" role="status" data-status={status}>
        {status === "success" ? <Icon name="success" /> : null}
        {status === "pending" ? "Working…" : status === "success" ? (messageOf(result) ?? "Done") : status === "error" ? (error ?? "Failed") : ""}
      </span>
    </>
  );
}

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

const option = s.any();

export const interactiveEntries: Record<string, CatalogEntry<never>> = {
  Select: {
    definition: { type: "Select", role: "interactive", props: s.object({ label: s.string(), options: s.array(option), stateKey: s.string(), defaultValue: s.any().optional() }), bindable: ["options", "defaultValue"], a11y: { nameProp: "label" } },
    component: Select as never,
  },
  Slider: {
    definition: { type: "Slider", role: "interactive", props: s.object({ label: s.string(), min: s.number(), max: s.number(), step: s.number().optional(), stateKey: s.string(), defaultValue: s.number().optional(), unit: s.string().optional() }), bindable: ["min", "max", "defaultValue"], a11y: { nameProp: "label" } },
    component: Slider as never,
  },
  TextField: {
    definition: { type: "TextField", role: "interactive", props: s.object({ label: s.string(), stateKey: s.string(), kind: s.literal("text", "multiline", "number", "date", "time", "datetime-local").optional(), defaultValue: s.string().optional(), placeholder: s.string().optional() }), bindable: ["defaultValue"], a11y: { nameProp: "label" } },
    component: TextField as never,
  },
  Checkbox: {
    definition: { type: "Checkbox", role: "interactive", props: s.object({ label: s.string(), stateKey: s.string(), defaultValue: s.boolean().optional() }), a11y: { nameProp: "label" } },
    component: Checkbox as never,
  },
  Button: {
    definition: { type: "Button", role: "interactive", props: s.object({ label: s.string(), onPress: actionRef(), variant: s.literal("primary", "secondary", "danger").optional() }), actionProps: ["onPress"], a11y: { nameProp: "label" } },
    component: Button as never,
  },
  Form: {
    definition: { type: "Form", role: "interactive", props: s.object({ title: s.string().optional(), submitLabel: s.string().optional(), onSubmit: actionRef() }), children: ["Select", "Slider", "Checkbox", "TextField", "Segmented", "Switch", "Stepper", "Choices", "Text", "Callout", "Stack", "Row"], actionProps: ["onSubmit"] },
    component: Form as never,
  },
};
