/**
 * The ordinary controls. They are in the first load: an answer drawn before anything else has arrived,
 * or on a server, still has its fields and buttons, at their size.
 */
import { useRef, type FormEvent } from "react";
import { UNAVAILABLE } from "../actions.js";
import { usePillSlide } from "../motion.js";
import type { ComponentRenderProps } from "../types.js";
import { ActionFeedback, busy } from "./action-feedback.js";
import { optionsOf } from "./options.js";

type P<T> = ComponentRenderProps<T>;

export function Button({ props, action }: P<{ label: string; onPress: unknown; variant?: "primary" | "secondary" | "danger" }>) {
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
export function Form({ props, children, action, idPrefix }: P<{ title?: string; submitLabel?: string; onSubmit: unknown }>) {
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

export function Select({ props, state, idPrefix }: P<{ label: string; options: unknown; stateKey: string; defaultValue?: string | number }>) {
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

type FieldKind = "text" | "multiline" | "number" | "date" | "time" | "datetime-local";

/** Keeps what was typed as text, whatever the kind. There is no password kind: an answer may not ask for one. */
export function TextField({ props, state, idPrefix }: P<{ label: string; stateKey: string; kind?: FieldKind; defaultValue?: string; placeholder?: string }>) {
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

export function Checkbox({ props, state, idPrefix }: P<{ label: string; stateKey: string; defaultValue?: boolean }>) {
  return (
    <div className="prg-field prg-field-inline">
      <input id={`${idPrefix}-c`} type="checkbox" checked={state.get(props.stateKey) === true} onChange={(e) => state.set(props.stateKey, e.target.checked)} />
      <label htmlFor={`${idPrefix}-c`}>{props.label}</label>
    </div>
  );
}

/** A choice of a few, all in view. Native radios, so arrows, forms and screen readers just work. */
export function Segmented({ props, state, idPrefix }: P<{ label: string; options: unknown; stateKey: string; defaultValue?: string | number }>) {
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
export function Switch({ props, state, idPrefix }: P<{ label: string; stateKey: string; defaultValue?: boolean }>) {
  return (
    <div className="prg-field prg-field-inline prg-switch">
      <label htmlFor={`${idPrefix}-w`}>{props.label}</label>
      <input id={`${idPrefix}-w`} type="checkbox" role="switch" checked={state.get(props.stateKey) === true} onChange={(e) => state.set(props.stateKey, e.target.checked)} />
    </div>
  );
}
