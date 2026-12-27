/** Correcting what describeData worked out: a name, a unit, or not to show it. Each correction is a line of the code. */
import type { Fix, FixProblem, Fixes } from "@parergon/react/describe";
import { useId, useRef, useState } from "react";
import type { Field, Part } from "./own";

/** `fixes` with one path changed. A correction that says nothing is no correction. */
export function changed(fixes: Fixes, path: string, to: Fix | undefined): Fixes {
  const { [path]: _, ...rest } = fixes;
  const said = to === undefined ? undefined : to === false ? false : Object.fromEntries(Object.entries(to).filter(([, v]) => v !== undefined));
  return said === undefined || (said !== false && Object.keys(said).length === 0) ? rest : { ...rest, [path]: said };
}

interface Props {
  readonly fixes: Fixes;
  readonly onFix: (fixes: Fixes) => void;
}

/** One part of the data: what it became, and a button that opens its fields. */
export function PartRow({ part, fixes, onFix }: Props & { readonly part: Part }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const { path, drawn, why, at, fields, rows } = part;
  const whole = fixes[at] || undefined;
  return (
    <li
      data-part
      onKeyDown={(e) => {
        if (e.key !== "Escape" || !open) return;
        setOpen(false);
        button.current!.focus();
      }}
    >
      <code title={path}>{path}</code>
      <b>{drawn}</b>
      <span>{why}</span>
      {fields.length > 0 ? (
        <button ref={button} type="button" className="quiet" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
          {open ? "Done" : "Correct"}
          <span className="sr"> {path}</span>
        </button>
      ) : null}
      {open ? (
        <div className="fix" id={id}>
          {fields.map((field) => (
            <FieldRow key={field.path} field={field} fixes={fixes} onFix={onFix} />
          ))}
          {rows ? (
            <label className="tick">
              <input type="checkbox" checked={whole?.table === true} onChange={(e) => onFix(changed(fixes, at, { ...whole, table: e.target.checked ? true : undefined } as Fix))} />
              Keep these rows in a table
            </label>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

function FieldRow({ field, fixes, onFix }: Props & { readonly field: Field }) {
  const { path, name, label, unit, number } = field;
  const fix = fixes[path];
  const said = fix || undefined;
  const say = (to: { label?: string | undefined; unit?: string | null | undefined }) => onFix(changed(fixes, path, { ...said, ...to } as Fix));
  const hidden = fix === false;
  return (
    <fieldset data-hidden={hidden || undefined}>
      <legend>
        <code>{name}</code>
      </legend>
      {hidden ? null : (
        <>
          <label>
            Name
            <input type="text" value={said?.label ?? ""} placeholder={label} maxLength={60} autoComplete="off" onChange={(e) => say({ label: e.target.value || undefined })} />
          </label>
          {number ? (
            <label>
              Unit
              {/* An emptied unit goes back to the guess. A dash takes the guess away. */}
              <input type="text" value={said?.unit === null ? "-" : (said?.unit ?? "")} placeholder={unit ?? "none"} maxLength={12} autoComplete="off" list="units" onChange={(e) => say({ unit: e.target.value === "-" ? null : e.target.value || undefined })} />
            </label>
          ) : null}
        </>
      )}
      <button type="button" className="quiet" onClick={() => onFix(changed(fixes, path, hidden ? undefined : false))}>
        {hidden ? "Show" : "Hide"}
        <span className="sr"> {name}</span>
      </button>
    </fieldset>
  );
}

const WHY = { "nothing-there": "is not in this data", "not-a-number": "is not a number in every row, so its unit is not used", "mixed-currencies": "is in more than one currency, so its unit is not used", "not-a-date": "is not written as the other dates are, so there is no line", "nested-rows": "has its values further down", "not-shown": "is not shown", "no-amounts": "has no amounts of money in it" };

/** Whole amounts beside a currency may be cents. Only a person who knows the service can say, so they are asked. */
function Scale({ asked, fixes, onFix }: Props & { readonly asked: readonly FixProblem[] }) {
  const currency = asked[0]?.currency;
  if (currency === undefined) return null;
  const say = (unit: string) => onFix(asked.reduce((all, { path }) => changed(all, path, { ...(all[path] || undefined), unit }), fixes));
  return (
    <p role="group" aria-label="Whole amounts or cents">
      <span>
        {asked.length === 1 ? <code>{asked[0]!.path}</code> : `${asked.length} fields`} in {currency}: whole amounts, or cents?
      </span>
      <button type="button" className="quiet" onClick={() => say(currency)}>
        Whole {currency}
      </button>
      <button type="button" className="quiet" onClick={() => say(`${currency}/100`)}>
        Cents
      </button>
    </p>
  );
}

/** How many corrections there are, and any that did not fit this data. They stay, ready for data they do fit. */
export function Corrections({ fixes, problems, onFix }: Props & { readonly problems: readonly FixProblem[] }) {
  const count = Object.keys(fixes).length;
  const asked = problems.filter((p) => p.reason === "cents-or-whole" && p.currency === problems.find((q) => q.currency)?.currency);
  if (count === 0 && problems.length === 0) return null;
  return (
    <div className="corrections">
      <Scale asked={asked} fixes={fixes} onFix={onFix} />
      {count === 0 ? null : <p>
        <b>
          {count} {count === 1 ? "correction" : "corrections"}
        </b>
        <button type="button" className="quiet" onClick={() => onFix({})}>
          Remove all
        </button>
      </p>}
      {problems.map(({ path, reason }, i) => reason === "cents-or-whole" ? null : (
        <p key={i}>
          <code>{path}</code> {WHY[reason]}.
        </p>
      ))}
    </div>
  );
}

export function Units() {
  return (
    <datalist id="units">
      {["USD", "EUR", "GBP", "INR", "%", "ms", "s", "kg", "km", "kWh"].map((u) => (
        <option key={u} value={u} />
      ))}
    </datalist>
  );
}
