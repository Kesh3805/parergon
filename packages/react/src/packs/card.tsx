"use client";
/**
 * One-line cards. A model writes the card's name and where the record is; the card finds its own fields,
 * works out what follows from them, and lays itself out. There is little left to get wrong.
 *
 * Fields are found by name only: `price`, or one of the few other names a card lists for it, whatever the
 * case or punctuation. A value is never guessed from what it looks like. `fields` settles any other name.
 */
import { checkUrl, DEFAULT_LIMITS } from "@parergon/core";
import { useRef, type ReactNode } from "react";
import { UNAVAILABLE } from "../actions.js";
import { formatDate, formatNumber, isCurrency, stateOf, STATE_LABEL } from "../catalog/format.js";
import { ActionFeedback, busy } from "../catalog/interactive.js";
import { actionRef, s } from "../catalog/schema.js";
import { useParergon } from "../provider.js";
import { isNumber, None, vars, type P } from "../sets/shared.js";
import { words } from "../statement.js";
import type { CatalogEntry } from "../types.js";

type Kind = "text" | "number" | "list" | "any";
export interface FieldSpec {
  readonly is: Kind;
  /** Other names it goes by. */
  readonly or?: readonly string[];
  readonly needed?: boolean;
}
export type Spec = { readonly [name: string]: FieldSpec };
type Value<F extends FieldSpec> = F["is"] extends "text" ? string : F["is"] extends "number" ? number : F["is"] extends "list" ? readonly unknown[] : unknown;
export type Read<S extends Spec> = { readonly [K in keyof S]: Value<S[K]> | undefined };

export const text = (or: readonly string[] = [], needed = false) => ({ is: "text", or, needed }) as const;
export const num = (or: readonly string[] = [], needed = false) => ({ is: "number", or, needed }) as const;
export const list = (or: readonly string[] = [], needed = false) => ({ is: "list", or, needed }) as const;
export const any = (or: readonly string[] = [], needed = false) => ({ is: "any", or, needed }) as const;

const plain = (key: string) => key.toLowerCase().replace(/[^a-z0-9]/g, "");
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const fits = (kind: Kind, v: unknown) => (kind === "number" ? isNumber(v) : kind === "list" ? Array.isArray(v) : kind === "text" ? (typeof v === "string" && v !== "") || isNumber(v) : v !== undefined && v !== null);

/** The record in the card's own names. A field that is absent, or of another kind, is undefined. */
export function read<S extends Spec>(record: unknown, spec: S, fields: Record<string, unknown> = {}): Read<S> {
  const source = isRecord(record) ? record : {};
  const keys = new Map(Object.keys(source).map((k) => [plain(k), k]));
  const out: Record<string, unknown> = {};
  for (const [name, field] of Object.entries(spec)) {
    const own = fields[name];
    const key = typeof own === "string" ? own : [name, ...(field.or ?? [])].map((n) => keys.get(plain(n))).find((k) => k !== undefined && fits(field.is, source[k]));
    const v = key !== undefined && Object.hasOwn(source, key) ? source[key] : undefined;
    if (fits(field.is, v)) out[name] = field.is === "text" ? String(v) : v;
  }
  return out as Read<S>;
}

/** Whether a record holds everything a card needs: how many of its fields, or 0 when it will not do. */
export function score(record: unknown, spec: Spec): number {
  const found = read(record, spec);
  if (Object.entries(spec).some(([name, f]) => f.needed && found[name] === undefined)) return 0;
  return Object.values(found).filter((v) => v !== undefined).length;
}

export interface Meta {
  readonly title: string | undefined;
  /** A currency or unit: the record's own, or the one the model named. */
  readonly unit: string | undefined;
  readonly id: string;
  readonly foot: ReactNode;
}
interface CardProps {
  readonly data: unknown;
  readonly title?: string;
  readonly unit?: string;
  readonly fields?: Record<string, unknown>;
  readonly onPress?: unknown;
  readonly pressLabel?: string;
}

/** What a card is, apart from how it looks: kept beside it so that data can be matched to cards. */
export interface Blueprint {
  readonly spec: Spec;
  readonly many: boolean;
}
export const blueprints = new WeakMap<object, Blueprint>();

function Foot({ action, label }: { readonly action: ReturnType<P<CardProps>["action"]>; readonly label: string }) {
  const button = useRef<HTMLButtonElement>(null);
  return (
    <div className="prg-o-foot">
      <span className="prg-action">
        <button ref={button} type="button" className="prg-button" data-variant="primary" aria-disabled={busy(action.state) || action.state === UNAVAILABLE || undefined} onClick={action.run}>
          {label}
        </button>
        <ActionFeedback action={action} trigger={button} />
      </span>
    </div>
  );
}

function make(type: string, about: string, spec: Spec, many: boolean, body: (found: never, meta: Meta) => ReactNode, role: "data" | "interactive" | "planning"): CatalogEntry<never> {
  const needed = Object.keys(spec).filter((k) => spec[k]!.needed);
  const rest = Object.keys(spec).filter((k) => !spec[k]!.needed);
  const Body = body as unknown as (found: unknown, meta: Meta) => ReactNode;
  function Card({ props, node, action, idPrefix }: P<CardProps>) {
    const press = action("onPress");
    const foot = props.onPress ? <Foot action={press} label={props.pressLabel ?? "Continue"} /> : null;
    const records = many ? (Array.isArray(props.data) ? props.data : []) : [props.data];
    const found = records.map((r) => read(r, spec, props.fields)).filter((r) => needed.every((k) => r[k] !== undefined));
    const first = records.find(isRecord);
    const currency = first && read(first, { currency: text(["unit", "ccy"]) }).currency;
    const state = stateOf(node, "/data");
    if (found.length === 0) {
      const lacks = needed.filter((k) => !records.some((r) => read(r, spec, props.fields)[k] !== undefined)).map((k) => words(k).toLowerCase());
      return (
        <section className="prg-x prg-o" aria-label={props.title ?? words(type)}>
          {state !== "present" || records.length === 0 || lacks.length === 0 ? many ? <None node={node} /> : <p className="prg-value-state">{state === "present" ? "Nothing to show" : STATE_LABEL[state]}</p> : <p className="prg-value-state">{`Not shown: there is no ${lacks.join(" or ")}.`}</p>}
        </section>
      );
    }
    const left = many ? records.length - found.length : 0;
    return (
      <section className={`prg-x prg-o prg-${type.toLowerCase()}`} aria-labelledby={`${idPrefix}-h`}>
        <Draw body={Body} found={many ? found : found[0]} meta={{ title: props.title, unit: currency ?? props.unit, id: idPrefix, foot }} />
        {left > 0 ? <p className="prg-x-note">{left === 1 ? "1 row is left out: it lacks" : `${left} rows are left out: they lack`} a {needed.map((k) => words(k).toLowerCase()).join(" or ")}.</p> : null}
        {foot}
      </section>
    );
  }
  const entry: CatalogEntry<never> = {
    definition: {
      type,
      role,
      description: `${about} data: ${many ? "a list of records" : "a record"} with ${needed.join(", ")}${rest.length ? `, and if known ${rest.join(", ")}` : ""}. Give only data unless a field has another name: then fields: { ${needed[0]}: "its name" }.`,
      props: s.object({ data: s.any().optional(), title: s.string().optional(), unit: s.string().optional(), fields: s.any().optional(), onPress: actionRef().optional(), pressLabel: s.string().optional() }),
      bindable: ["data"],
      requiresBinding: ["data"],
      actionProps: ["onPress"],
    },
    component: Card as never,
  };
  blueprints.set(entry, { spec, many });
  return entry;
}
/** A component of its own, so that a card's hooks run only when there is something to draw. */
const Draw = ({ body, found, meta }: { readonly body: (found: unknown, meta: Meta) => ReactNode; readonly found: unknown; readonly meta: Meta }) => body(found, meta);

export const one = <const S extends Spec>(type: string, about: string, spec: S, body: (r: Read<S>, meta: Meta) => ReactNode, role: "data" | "interactive" | "planning" = "data") => make(type, about, spec, false, body as never, role);
export const many = <const S extends Spec>(type: string, about: string, spec: S, body: (rows: readonly Read<S>[], meta: Meta) => ReactNode, role: "data" | "interactive" | "planning" = "data") => make(type, about, spec, true, body as never, role);

/* What the cards are made of ---------------------------------------------------------------------- */

/** A line beside the point. Isolated, so "36 votes" keeps its order on a page that runs the other way. */
export const Quiet = ({ children }: { readonly children: ReactNode }) => (
  <p className="prg-o-quiet">
    <bdi>{children}</bdi>
  </p>
);

/** The card's name, with a quiet line over or under it and a fact beside it. */
export function Head({ id, over, name, under, aside }: { readonly id: string; readonly over?: ReactNode; readonly name: ReactNode; readonly under?: ReactNode; readonly aside?: ReactNode }) {
  return (
    <header className="prg-o-head">
      <div>
        {over ? <Quiet>{over}</Quiet> : null}
        <h3 id={`${id}-h`}>
          <bdi>{name}</bdi>
        </h3>
        {under ? <Quiet>{under}</Quiet> : null}
      </div>
      {aside}
    </header>
  );
}

/** Facts in a row: a quiet name over each. Those without a value are left out. */
export function Facts({ of }: { readonly of: readonly (readonly [name: string, value: ReactNode | undefined])[] }) {
  const known = of.filter(([, v]) => v !== undefined && v !== null && v !== "" && v !== false);
  return known.length === 0 ? null : (
    <dl className="prg-o-facts">
      {known.map(([name, v]) => (
        <div key={name}>
          <dt>
            <bdi>{name}</bdi>
          </dt>
          <dd>
            <bdi>{v}</bdi>
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** A picture from an origin the app allows; nothing at all from any other (threat model T8). */
export function Picture({ src, alt }: { readonly src: string | undefined; readonly alt: string }) {
  const { policy } = useParergon();
  return src && (policy.url?.origins?.length ?? 0) > 0 && checkUrl(src, policy.url, DEFAULT_LIMITS).ok ? <img className="prg-o-picture" src={src} alt={alt} loading="lazy" /> : null;
}

/** A pill whose meaning is in its words; the colour only repeats it. */
export const Pill = ({ tone, children }: { readonly tone?: "good" | "bad" | "warn" | undefined; readonly children: ReactNode }) => (
  <span className="prg-o-pill" data-tone={tone}>
    <bdi>{children}</bdi>
  </span>
);

/** Money to its smallest coin, whole amounts too. A unit that is not a currency keeps its own way. */
const exact = (v: number, unit: string | undefined) => (isCurrency(unit) ? new Intl.NumberFormat("en-US", { style: "currency", currency: unit! }).format(v).replace("-", "\u2212") : formatNumber(v, unit));
/** How to write the amounts of one column: all with cents when any has them, so that they line up. */
export const inColumn = (amounts: readonly number[], unit: string | undefined) => (amounts.every(Number.isInteger) ? (v: number) => formatNumber(v, unit) : (v: number) => exact(v, unit));

/** A price that may be a small part of a coin: rounding one to nothing would be a false figure. */
export const price = (v: number, unit: string | undefined) => {
  if (v === 0 || Math.abs(v) >= 0.01) return formatNumber(v, unit);
  const small = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 4, ...(isCurrency(unit) ? { style: "currency" as const, currency: unit! } : {}) }).format(v).replace("-", "\u2212");
  return !unit || isCurrency(unit) ? small : `${small} ${unit}`;
};

export const Money = ({ value, unit }: { readonly value: number; readonly unit: string | undefined }) => <bdi>{price(value, unit)}</bdi>;

/** A line through figures, in a box of its own shape. */
export function Curve({ values, tall = 64, fill = true }: { readonly values: readonly number[]; readonly tall?: number; readonly fill?: boolean }) {
  if (values.length < 2) return null;
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const x = (i: number) => (300 * i) / (values.length - 1);
  const y = (v: number) => (high > low ? tall - 4 - ((tall - 8) * (v - low)) / (high - low) : tall / 2);
  // Through every point, level at each turn, so that it never shows a high or a low the data does not have.
  const d = values.map((v, i) => (i === 0 ? `M0,${y(v)}` : `C${(x(i - 1) + x(i)) / 2},${y(values[i - 1]!)} ${(x(i - 1) + x(i)) / 2},${y(v)} ${x(i)},${y(v)}`)).join("");
  return (
    <svg className="prg-o-curve" viewBox={`0 0 300 ${tall}`} preserveAspectRatio="none" aria-hidden="true" style={{ height: tall }}>
      {fill ? <path className="prg-o-under" d={`${d}L300,${tall}L0,${tall}Z`} /> : null}
      <path className="prg-o-line" d={d} />
    </svg>
  );
}

/** A bar from the start to a share of its track. Past the whole it fills the track, and a notch shows where the whole was. */
export const Bar = ({ share, i = 0 }: { readonly share: number; readonly i?: number }) => (
  <span className="prg-o-bar" aria-hidden="true" data-over={share > 1 || undefined} style={vars({ "--prg-share": Math.min(1, Math.max(0, share)), "--prg-whole": share > 1 ? 1 / share : 1, "--prg-i": i })}>
    <i />
  </span>
);

/** "2026-06-03T09:30+02:00", "2026-06-03", or "09:30": what was written, with no time zone guessed. */
export function moment(value: string | undefined) {
  const [, day, clock, zone] = /^(\d{4}-\d\d-\d\d)?(?:T?(\d\d:\d\d)(?::\d\d(?:\.\d+)?)?)?(Z|[+-]\d\d:?\d\d)?$/.exec(value ?? "") ?? [];
  const date = day && formatDate(day) ? day : undefined;
  return { day: date, date: formatDate(date), short: formatDate(date, false), clock, at: date && clock && zone ? Date.parse(value!) : undefined, text: [formatDate(date, false), clock].filter(Boolean).join(", ") || value };
}
/** Whole days from one date to another. */
export const daysBetween = (from: string | undefined, to: string | undefined) => (from && to ? Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) : undefined);
export const lasting = (minutes: number) => [minutes >= 1440 ? `${Math.floor(minutes / 1440)} d` : "", minutes % 1440 >= 60 ? `${Math.floor((minutes % 1440) / 60)} h` : "", minutes % 60 || minutes === 0 ? `${Math.round(minutes % 60)} min` : ""].filter(Boolean).join(" ");
