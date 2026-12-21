"use client";
/**
 * One-line cards. A model writes the card's name and where the record is; the card finds its own fields,
 * works out what follows from them, and lays itself out. There is little left to get wrong.
 *
 * Fields are found by name only: `price`, or one of the few other names a card lists for it, whatever the
 * case or punctuation. A value is never guessed from what it looks like. `fields` settles any other name.
 */
import { checkUrl, DEFAULT_LIMITS, type StandardSchemaV1 } from "@parergon/core";
import { useRef, type ReactNode } from "react";
import { UNAVAILABLE } from "../actions.js";
import { formatDate, isCurrency, stateOf, STATE_LABEL } from "../catalog/format.js";
import { fits } from "../catalog/fits.js";
import { ActionFeedback, busy } from "../catalog/action-feedback.js";
import { actionRef, s } from "../catalog/schema.js";
import { useParergon } from "../provider.js";
import { isNumber, None, vars, type P } from "../sets/shared.js";
import { words } from "../statement.js";
import type { CatalogEntry } from "../types.js";

type Kind = "text" | "number" | "list" | "lines" | "flag" | "any";
export interface FieldSpec {
  readonly is: Kind;
  /** Other names it goes by. */
  readonly or?: readonly string[];
  readonly needed?: boolean;
  /** What the rows of a list must have for data to suit the card. */
  readonly of?: Spec;
}
export type Spec = { readonly [name: string]: FieldSpec };
type Value<F extends FieldSpec> = F["is"] extends "text" ? string : F["is"] extends "number" ? number : F["is"] extends "list" | "lines" ? readonly unknown[] : F["is"] extends "flag" ? boolean : unknown;
export type Read<S extends Spec> = { readonly [K in keyof S]: Value<S[K]> | undefined };

export const text = (or: readonly string[] = [], needed = false) => ({ is: "text", or, needed }) as const;
export const num = (or: readonly string[] = [], needed = false) => ({ is: "number", or, needed }) as const;
export const list = (or: readonly string[] = [], needed = false, of: Spec = {}) => ({ is: "list", or, needed, of }) as const;
/** A list of texts. One text alone is a list of one. */
export const lines = (or: readonly string[] = []) => ({ is: "lines", or }) as const;
export const flag = (or: readonly string[] = [], needed = false) => ({ is: "flag", or, needed }) as const;
export const any = (or: readonly string[] = [], needed = false) => ({ is: "any", or, needed }) as const;

const plain = (key: string) => key.toLowerCase().replace(/[^a-z0-9]/g, "");
export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** Many services send decimals as text, "108.50", so that none is lost. One with a sign or word in it is not a number. */
const DECIMAL = /^-?(0|[1-9]\d{0,14})(\.\d{1,12})?$/;
/** A value as the kind a field is, or undefined when it is not one. */
function as(kind: Kind, v: unknown): unknown {
  if (kind === "number") return isNumber(v) ? v : typeof v === "string" && DECIMAL.test(v) ? Number(v) : undefined;
  if (kind === "list") return Array.isArray(v) ? v : undefined;
  if (kind === "lines") return Array.isArray(v) ? v : typeof v === "string" && v.trim() !== "" ? [v] : undefined;
  if (kind === "flag") return /^(true|yes|1)$/i.test(String(v)) ? true : /^(false|no|0)$/i.test(String(v)) ? false : undefined;
  if (kind === "text") return (typeof v === "string" && v !== "") || isNumber(v) ? String(v) : undefined;
  return v ?? undefined;
}
/** An item of a plain list as a number, when it is one. */
export const figure = (v: unknown) => as("number", v) as number | undefined;

const NONE: ReadonlySet<string> = new Set();
/**
 * Where a record keeps each of a card's fields. The name as written comes before one that only looks like it.
 * A name in `gone` that has no value was held back, and the search stops there: another field's value is not it.
 */
function locate(source: Record<string, unknown>, spec: Spec, fields: Record<string, unknown> = {}, gone = NONE): [name: string, key: string | undefined][] {
  const keys = new Map(Object.keys(source).map((k) => [plain(k), k]));
  return Object.entries(spec).flatMap(([name, field]): [string, string | undefined][] => {
    const own = fields[name];
    let first: string | undefined;
    for (const n of typeof own === "string" ? [own] : [name, ...(field.or ?? [])]) {
      const key = Object.hasOwn(source, n) ? n : typeof own === "string" ? undefined : keys.get(plain(n));
      const v = key === undefined ? undefined : source[key];
      if (v === null || v === undefined || v === "") {
        if (gone.has(plain(n))) return [[name, undefined]];
        continue;
      }
      if (as(field.is, v) !== undefined) return [[name, key!]];
      first ??= key;
      // "price": "On request" is an answer. An amount kept under a looser name is not the price.
      if (n === name && field.is !== "text") break;
    }
    return first === undefined ? [] : [[name, first]];
  });
}

const UNREAD = Symbol("unread");
/** The record in the card's own names. A field that is absent, or of another kind, is undefined. */
export function read<S extends Spec>(record: unknown, spec: S, fields?: Record<string, unknown>, gone?: ReadonlySet<string>): Read<S> {
  const source = isRecord(record) ? record : {};
  const out: Record<string, unknown> = {};
  const not: string[] = [];
  for (const [name, key] of locate(source, spec, fields, gone)) {
    const v = key === undefined ? undefined : as(spec[name]!.is, source[key]);
    if (v === undefined) not.push(name);
    else out[name] = v;
  }
  return Object.defineProperty(out, UNREAD, { value: not }) as Read<S>;
}
/** Whether a field is there but could not be read, or was held back: a sum without it would be wrong. */
export const unread = (r: object, ...names: string[]) => names.some((n) => ((r as { [UNREAD]?: string[] })[UNREAD] ?? []).includes(n));

const CURRENCY = { currency: text(["ccy", "currencyCode"]) };
/** What a record holds beside the fields a card found: nothing in it may go unsaid where a person has to agree. */
export function restOf(record: Record<string, unknown>, spec: Spec): [name: string, value: unknown][] {
  const used = new Set([...locate(record, spec), ...locate(record, CURRENCY)].map(([, key]) => key));
  return Object.entries(record).filter(([k, v]) => !used.has(k) && v !== null && v !== undefined && v !== "");
}
/** Whether a field, under any of its names, holds something that could not be read as what it should be. */
export const unclear = (record: Record<string, unknown>, spec: Spec, name: string) => {
  const names = new Set([name, ...(spec[name]!.or ?? [])].map(plain));
  return Object.entries(record).some(([k, v]) => names.has(plain(k)) && v !== null && v !== undefined && v !== "" && as(spec[name]!.is, v) === undefined);
};

/** Names that say nothing about what kind of thing a record is. */
const COMMON = new Set(["name", "title", "label", "value", "amount", "total", "count", "date", "time", "at", "id", "type", "status", "state", "description", "category", "code", "items", "unit", "last", "min", "max", "low", "high", "from", "to", "events", "history", "updates", "steps"]);
/** Whether any field found is one that tells this kind of record from others. */
export const tells = (record: unknown, spec: Spec): boolean =>
  isRecord(record) &&
  locate(record, spec).some(([name, key]) => {
    const [rows, of] = [record[key!], spec[name]!.of];
    return !COMMON.has(plain(key!)) || (of !== undefined && Array.isArray(rows) && rows.length > 0 && rows.every((r) => score(r, of) > 0 && tells(r, of)));
  });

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
  /** The unit of one row, when rows may each have their own. */
  readonly unitOf: (row: object) => string | undefined;
  /** Why nothing may be added across the rows: they are in different currencies, or in one that is not known. */
  readonly mixed: string | undefined;
  /** Every row could be read. Without one of them a sum would be wrong. */
  readonly whole: boolean;
  /** Reads a record in a list inside this one, knowing what was held back there. */
  readonly read: <S extends Spec>(record: unknown, spec: S) => Read<S>;
  /** The currency of a record inside this one: undefined when it has none, null when that is not known. */
  readonly currency: (record: unknown) => string | null | undefined;
  /** Whether the host withheld any of these or is still loading it, here or in a list inside. A figure worked out without it would be wrong. */
  readonly hides: (names: readonly string[], of?: Spec) => boolean;
  /** Whether anything was held back in or under these: "input" when only its amount was. */
  readonly within: (names: readonly string[], of?: Spec) => boolean;
  /** Whether anything was held back outside all of the card's fields. */
  readonly beyond: boolean;
  /** The record as your app gave it. For a card of many, the first. */
  readonly raw: Record<string, unknown>;
  /** Something a card keeps for as long as it is on the page, whatever its data does meanwhile. */
  readonly kept: { current: unknown };
  readonly id: string;
  /** One of the card's own actions, when the plan gives it, and what it would send. */
  readonly act: (name: string) => Act | undefined;
}
export interface Act {
  /** The action of the app's that it names. */
  readonly name: string;
  readonly action: ReturnType<P<unknown>["action"]>;
  readonly payload: Readonly<Record<string, unknown>> | undefined;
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
const known = new WeakMap<object, Blueprint>();
/** A card wrapped or restyled by an app keeps its definition, and is still the same card. */
export const blueprintOf = (entry: CatalogEntry<never>) => known.get(entry.definition);

const DIGIT = /\p{N}/u;
type Loose = Readonly<Record<string, unknown>>;
/** A schema with one more look at the whole. */
export const checked = (base: StandardSchemaV1, look: (value: Loose, say: (message: string, ...path: (string | number)[]) => void, issues: StandardSchemaV1.Issue[]) => void) => ({
  ...base,
  "~standard": {
    ...base["~standard"],
    validate(value: unknown) {
      const first = base["~standard"].validate(value) as StandardSchemaV1.Result<unknown>;
      if (first.issues) return first;
      const issues: StandardSchemaV1.Issue[] = [];
      if (DIGIT.test(String((value as Loose)["unit"] ?? ""))) issues.push({ message: "a unit is words or a currency, not a figure", path: ["unit"] });
      look(value as Loose, (message, ...path) => void issues.push({ message, path }), issues);
      return issues.length > 0 ? { issues } : { value };
    },
  },
});
export const currencyOf = (record: unknown, gone?: ReadonlySet<string>) => {
  const r = read(record, CURRENCY, undefined, gone);
  const c = r.currency;
  return unread(r, "currency") ? null : c && /^[a-z]{3}$/i.test(c) ? c.toUpperCase() : c;
};
/** "price", "price or name". */
const named = (names: readonly string[]) => names.map((k) => words(k).toLowerCase()).join(" or ");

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

type Role = "data" | "interactive" | "planning";
function make(type: string, about: string, spec: Spec, many: boolean, body: (found: never, meta: Meta) => ReactNode, role: Role, acts: readonly string[] | null | undefined): CatalogEntry<never> {
  const needed = Object.keys(spec).filter((k) => spec[k]!.needed);
  const rest = Object.keys(spec).filter((k) => !spec[k]!.needed);
  const Body = body as unknown as (found: unknown, meta: Meta) => ReactNode;
  function Card({ props: given, node, action, idPrefix }: P<CardProps>) {
    const props: CardProps = acts ? { data: given.data } : given;
    const press = action("onPress");
    const kept = useRef<unknown>(undefined);
    const foot = props.onPress && acts !== null ? <Foot action={press} label={props.pressLabel ?? "Continue"} /> : null;
    const records = many ? (Array.isArray(props.data) ? props.data : []) : [props.data];
    const fields = isRecord(props.fields) ? props.fields : {};
    const units = new Map<object, string | undefined>();
    // The names on the way to each value held back. Its row is not used: a pipe may have moved it.
    const ways = node.bindings.flatMap((b) => (b.propPointer === "/data" ? (b.withheld ?? []) : [])).map((p) => p.split("/").filter((t) => !/^\d*$/.test(t)).map(plain));
    const gone = ways.map((w) => w[w.length - 1] ?? "");
    const [here, inside] = [new Set(ways.flatMap((w) => (w.length === 1 ? w : []))), new Set(ways.flatMap((w) => (w.length > 1 ? w.slice(-1) : [])))];
    let unsure = false;
    const found = records.flatMap((r) => {
      const own = read(r, spec, fields, here);
      if (!needed.every((k) => own[k] !== undefined)) return [];
      const currency = currencyOf(r, here);
      // An amount whose currency was held back is not in the one the model named.
      unsure ||= currency === null;
      units.set(own, currency === null ? undefined : (currency ?? props.unit));
      return [own];
    });
    const all = [...new Set(units.values())];
    const mixed = unsure ? "A currency here is not known, so nothing is added up." : all.length > 1 ? "These are in different currencies, so they are not added up." : undefined;
    const hides = (names: readonly string[], of: Spec = spec) => gone.some((g) => g === "" || names.some((n) => [n, ...(of[n]?.or ?? []), ...(of === spec && typeof fields[n] === "string" ? [fields[n]] : [])].some((x) => plain(x) === g)));
    const known = (names: readonly string[], of: Spec = spec) => new Set(names.flatMap((n) => [n, ...(of[n]?.or ?? []), ...(of === spec && typeof fields[n] === "string" ? [fields[n]] : [])]).map(plain));
    const within = (names: readonly string[], of?: Spec) => ways.some((w) => w.length === 0 || w.some((t) => known(names, of).has(t)));
    const beyond = ways.some((w) => w.length > 0 && !known([...Object.keys(spec), "currency", "ccy", "currencyCode"]).has(w[0]!));
    const act = (name: string): Act | undefined => {
      const ref = (given as unknown as Record<string, unknown>)[name];
      return isRecord(ref) ? { name: String(ref["action"]), action: action(name), payload: isRecord(ref["payload"]) ? ref["payload"] : undefined } : undefined;
    };
    const state = stateOf(node, "/data");
    if (found.length === 0) {
      const lacks = needed.filter((k) => !records.some((r) => read(r, spec, fields, here)[k] !== undefined));
      return (
        <section className="prg-x prg-o" aria-label={props.title ?? words(type)}>
          {state !== "present" || records.length === 0 || lacks.length === 0 ? many ? <None node={node} /> : <p className="prg-value-state">{state === "present" ? "Nothing to show" : STATE_LABEL[state]}</p> : <p className="prg-value-state">{`Not shown: ${hides(lacks) ? `${named(lacks)} is withheld or still loading` : `there is no ${named(lacks)} that can be read`}.`}</p>}
        </section>
      );
    }
    const left = many ? records.length - found.length : 0;
    return (
      <section className={`prg-x prg-o prg-${type.toLowerCase()}`} aria-labelledby={`${idPrefix}-h`}>
        <Draw body={Body} found={many ? found : found[0]} meta={{ title: props.title, unit: all[0], unitOf: (r) => units.get(r), mixed, whole: left === 0, read: (r, of) => read(r, of, undefined, inside), currency: (r) => currencyOf(r, inside), hides, within, beyond, raw: isRecord(records[0]) ? records[0] : {}, kept, id: idPrefix, act }} />
        {left > 0 ? <p className="prg-x-note">{left === 1 ? "1 row is left out: it has" : `${left} rows are left out: they have`} no {named(needed)} that can be read.</p> : null}
        {foot}
      </section>
    );
  }
  const entry: CatalogEntry<never> = {
    definition: {
      type,
      role,
      description: `${about} data: ${many ? "a list of records" : "a record"} with ${needed.join(", ")}${rest.length ? `, and if known ${rest.join(", ")}` : ""}.`,
      // A card that asks for an answer takes nothing from the plan but the record: no other name for a field, which could hide a risk, and no currency.
      props: checked(s.object({ data: s.any().optional(), ...(acts ? Object.fromEntries(acts.map((name) => [name, actionRef().optional()])) : { title: s.string().optional(), unit: s.string().optional(), fields: s.any().optional(), ...(acts === null ? {} : { onPress: actionRef().optional(), pressLabel: s.string().optional() }) }) }), ({ fields }: { fields?: unknown }, say) => {
        if (fields === undefined || fields === null) return;
        if (!isRecord(fields)) return say("expected { the card's name for a field: your name for it }", "fields");
        for (const [k, v] of Object.entries(fields)) {
          if (!Object.hasOwn(spec, k)) say(`this card has no ${k}; it knows ${Object.keys(spec).join(", ")}`, "fields", k);
          else if (typeof v !== "string") say("expected the name of a field", "fields", k);
        }
      }) as never,
      bindable: ["data"],
      requiresBinding: ["data"],
      // With null it takes no action at all: a button with any label could send an approval.
      actionProps: acts ?? (acts === null ? [] : ["onPress"]),
    },
    component: Card as never,
  };
  known.set(entry.definition, { spec, many });
  fits.set(entry.definition, (data, named) => {
    const records = (many ? (Array.isArray(data) ? data : []) : [data]).map((r) => read(r, spec, isRecord(named) ? named : {}));
    if (many && Array.isArray(data) && data.length === 0) return undefined;
    if (records.some((r) => needed.every((k) => r[k] !== undefined))) return undefined;
    const lacks = needed.filter((k) => !records.some((r) => r[k] !== undefined));
    return `${type} needs ${many ? "a list of records" : "a record"} with ${(lacks.length > 0 ? lacks : needed).join(", ")}. If the data has it under another name, say so in fields`;
  });
  return entry;
}
/** A component of its own, so that a card's hooks run only when there is something to draw. */
const Draw = ({ body, found, meta }: { readonly body: (found: unknown, meta: Meta) => ReactNode; readonly found: unknown; readonly meta: Meta }) => body(found, meta);

export const one = <const S extends Spec>(type: string, about: string, spec: S, body: (r: Read<S>, meta: Meta) => ReactNode, role: Role = "data", acts?: readonly string[] | null) => make(type, about, spec, false, body as never, role, acts);
export const many = <const S extends Spec>(type: string, about: string, spec: S, body: (rows: readonly Read<S>[], meta: Meta) => ReactNode, role: Role = "data", acts?: readonly string[] | null) => make(type, about, spec, true, body as never, role, acts);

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

const codes = typeof Intl.supportedValuesOf === "function" ? new Set(Intl.supportedValuesOf("currency")) : undefined;
/** A currency there is. "BPM" has the shape of one, and is not. */
export const isMoney = (unit: string | undefined) => isCurrency(unit) && (codes?.has(unit!) ?? true);

const formats = new Map<string, Intl.NumberFormat>();
function write(v: number, unit: string | undefined, least: number, most: number): string {
  const currency = isMoney(unit) ? unit : undefined;
  const key = `${currency}${least}/${most}`;
  let f = formats.get(key);
  if (!f) {
    if (formats.size >= 200) formats.clear();
    f = new Intl.NumberFormat("en-US", { minimumFractionDigits: least, maximumFractionDigits: most, ...(currency ? { style: "currency", currency } : {}) });
    formats.set(key, f);
  }
  const n = f.format(v).replace("-", "\u2212");
  return !unit || currency ? n : unit === "%" ? `${n}%` : `${n} ${unit}`;
}
/** How many decimals a number was given with. The last digits of 0.1 + 0.2 are the machine's, not the host's. */
const decimals = (given: number) => {
  const v = Number(given.toPrecision(15));
  for (let n = 0; n < 12; n++) if (Number(v.toFixed(n)) === v) return n;
  return 12;
};
const coins = new Map<string, number>();
/** The decimals of a currency: two for most, none for yen, three for dinars. */
export function coin(unit: string | undefined) {
  if (!isMoney(unit)) return 2;
  if (!coins.has(unit!)) coins.set(unit!, new Intl.NumberFormat("en-US", { style: "currency", currency: unit! }).resolvedOptions().maximumFractionDigits ?? 2);
  return coins.get(unit!)!;
}
/** Amounts of one column, to the same decimals, so that they line up. */
export const inColumn = (amounts: readonly number[], unit: string | undefined) => {
  const most = Math.max(0, ...amounts.map(decimals));
  const least = most === 0 ? 0 : Math.max(most, isMoney(unit) ? coin(unit) : 0);
  return (v: number) => write(v, unit, least, least);
};
/** A figure as it was given. Rounding a rate, a reading or a small price would make another figure of it. */
export const price = (v: number, unit?: string) => {
  const most = decimals(v);
  const least = most > 0 && isMoney(unit) ? coin(unit) : 0;
  return write(v, unit, least, Math.max(most, least));
};
/** A figure worked out by dividing: whole when it is large, and never rounded to nothing. */
export const near = (v: number) => (Math.abs(v) >= 100 ? Math.round(v) : Math.abs(v) >= 1 ? Math.round(v * 100) / 100 : Number(v.toPrecision(2)));

export const Money = ({ value, unit }: { readonly value: number; readonly unit: string | undefined }) => <bdi>{price(value, unit)}</bdi>;

/** The figure a card is about. */
export const Big = ({ children }: { readonly children: string }) => (
  <strong className="prg-o-big" style={vars({ "--prg-chars": children.length })}>
    <bdi>{children}</bdi>
  </strong>
);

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

const WHEN = /^(\d{4}-\d\d-\d\d)?(?:[T ]?(\d{1,2}):(\d\d)(?::\d\d(?:\.\d+)?)?(?: ?([ap])\.?m\.?)?)?(Z|[+-]\d\d:?\d\d)?$/i;
/**
 * "2026-06-03T09:30+02:00", "2026-06-03", "09:30" or "9:30 am": what was written, with no time zone guessed.
 * A time in UTC says so. The year is always written, unless it is `year`, which is already in view.
 */
export function moment(value: string | undefined, year?: string) {
  const [, on, hour, minute, half, zone] = WHEN.exec(value?.trim() ?? "") ?? [];
  const day = on && formatDate(on) ? on : undefined;
  const h = hour === undefined ? NaN : half ? (Number(hour) % 12) + (half.toLowerCase() === "p" ? 12 : 0) : Number(hour);
  const clock = h < 24 && Number(minute) < 60 && !(half && Number(hour) > 12) ? `${String(h).padStart(2, "0")}:${minute}` : undefined;
  const utc = clock && zone?.toUpperCase() === "Z" ? "UTC" : undefined;
  return {
    day,
    date: formatDate(day),
    year: day?.slice(0, 4),
    clock,
    utc,
    /** When it was, to the minute, for a time that says its zone. */
    at: day && clock && zone ? Date.parse(`${day}T${clock}${zone.toUpperCase()}`) : undefined,
    // "24:00" and "25:10" are written as they came: the day alone would hide that there was a time.
    text: (hour !== undefined && !clock ? undefined : [formatDate(day, day?.slice(0, 4) !== year), [clock, utc].filter(Boolean).join(" ")].filter(Boolean).join(", ")) || value,
  };
}
/** Whole days from one date to another. */
export const daysBetween = (from: string | undefined, to: string | undefined) => (from && to ? Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) : undefined);
export const lasting = (given: number) => {
  const minutes = Math.round(given);
  const [d, h, m] = [Math.floor(minutes / 1440), Math.floor((minutes % 1440) / 60), minutes % 60];
  return [d ? `${d} d` : "", h ? `${h} h` : "", m || minutes === 0 ? `${m} min` : ""].filter(Boolean).join(" ");
};
/** Rows of a list inside a record that could not be read: counted, never dropped in silence. */
export const Dropped = ({ count, what }: { readonly count: number; readonly what: string }) => (count > 0 ? <p className="prg-x-note">{count === 1 ? `1 ${what} could not be read, so it is left out.` : `${count} ${what}s could not be read, so they are left out.`}</p> : null);
