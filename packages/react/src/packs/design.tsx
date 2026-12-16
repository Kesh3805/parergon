"use client";
/**
 * A card the model designs. It says what goes beside what, and which field plays which part; the parts are
 * ours, so whatever it draws keeps the type, the spacing, the contrast and the reading order of the rest.
 * It never writes markup or styles, and the only words it adds are labels. A label cannot hold a figure.
 */
import type { StandardSchemaV1 } from "@parergon/core";
import type { ReactNode } from "react";
import { formatCell, formatLabel, isYearField, stateOf, STATE_LABEL } from "../catalog/format.js";
import { s } from "../catalog/schema.js";
import { isNumber, vars, type P } from "../sets/shared.js";
import { words } from "../statement.js";
import type { CatalogEntry } from "../types.js";
import { Bar, checked, currencyOf, Curve, isMoney, Picture, Pill, price, Quiet } from "./card.js";

const GROUPS = ["column", "row", "split", "grid"] as const;
const FIELDS = ["title", "figure", "text", "quiet", "pill", "fact", "bar", "curve", "picture"] as const;
type Group = (typeof GROUPS)[number];
type Field = (typeof FIELDS)[number];
/**
 * One part: a group of parts, a field in a role, a list drawn part by part, or a label. A bare string is a
 * field as text. A plain list is a column, and a list straight inside a column is a row, and so on by turns:
 * short to write, and it nests deep without reaching the limit on how deep props may go.
 */
export type Part = string | readonly Part[] | { readonly [K in Group]?: readonly Part[] } | ({ readonly [K in Field]?: string } & { readonly of?: string; readonly label?: string; readonly unit?: string }) | { readonly each: string; readonly show: Part } | { readonly label: string };

const MAX_DEPTH = 6;
const MAX_PARTS = 60;
const MAX_ROWS = 50;
/** Any script's digits, and signs that stand for numbers, such as ½ and ⑫. */
const DIGIT = /\p{N}/u;
type Loose = Readonly<Record<string, unknown>>;
const isLoose = (v: unknown): v is Loose => typeof v === "object" && v !== null && !Array.isArray(v);
const kindOf = (p: Loose) => [...GROUPS, "each", ...FIELDS, "label"].filter((k) => Object.hasOwn(p, k)).find((k, _, all) => k !== "label" || all.length === 1);

/** What is wrong with a layout, said so that a model can put it right. */
function check(part: unknown, path: (string | number)[], issues: StandardSchemaV1.Issue[], seen: { parts: number }, depth: number): void {
  const say = (message: string, ...at: (string | number)[]) => void issues.push({ message, path: [...path, ...at] });
  if (++seen.parts > MAX_PARTS) return seen.parts === MAX_PARTS + 1 ? say(`a layout holds at most ${MAX_PARTS} parts`) : undefined;
  if (depth > MAX_DEPTH) return say(`parts go at most ${MAX_DEPTH} deep`);
  if (typeof part === "string") return part === "" ? say("a field needs a name") : undefined;
  if (Array.isArray(part)) {
    if (part.length === 0) say("a list of parts holds at least one");
    part.forEach((p, i) => check(p, [...path, i], issues, seen, depth + 1));
    return;
  }
  const kind = isLoose(part) ? kindOf(part) : undefined;
  if (!isLoose(part) || !kind) return say(`expected a field name, a list of parts, or an object with one of ${[...GROUPS, "each", ...FIELDS, "label"].join(", ")}`);
  if (part["label"] !== undefined && (typeof part["label"] !== "string" || DIGIT.test(part["label"]))) say("a label is words; a figure comes from a field", "label");
  for (const extra of ["of", "unit"]) if (part[extra] !== undefined && typeof part[extra] !== "string") say(`${extra} is text`, extra);
  if (typeof part["unit"] === "string" && DIGIT.test(part["unit"])) say("a unit is words or a currency, not a figure", "unit");
  if (kind === "label") return;
  const value = part[kind];
  if ((GROUPS as readonly string[]).includes(kind)) {
    if (!Array.isArray(value) || value.length === 0) return say(`${kind} is a list of parts`, kind);
    if (kind === "split" && value.length !== 2) say("split has two sides", kind);
    value.forEach((p, i) => check(p, [...path, kind, i], issues, seen, depth + 1));
    return;
  }
  if (typeof value !== "string" || value === "") say(`${kind} is the name of a field`, kind);
  if (kind === "each") check(part["show"], [...path, "show"], issues, seen, depth + 1);
  if (kind === "bar" && part["of"] === undefined) say("bar needs of: the field that is the whole", "of");
}

const base = s.object({ data: s.any().optional(), layout: s.any(), title: s.string().optional(), unit: s.string().optional(), across: s.boolean().optional() });
const props = checked(base, (value, _, issues) => check(value["layout"], ["layout"], issues, { parts: 0 }, 1));

/** A field by its name, or by the way to it: "customer/name". Only what the record itself holds. A plain value in a list is its own only field. */
const at = (record: unknown, field: string): unknown => typeof record !== "object" ? record : field.split("/").reduce<unknown>((v, key) => (typeof v === "object" && v !== null && Object.hasOwn(v, key) ? (v as Loose)[key] : undefined), record);

/** Field names that hold money. The record's currency is for these alone: "beds" is not in dollars. */
const MONEY = /\b(price|cost|amount|subtotal|fee|fees|fare|tax|vat|tip|discount|balance|spent|budget|due|paid|revenue|income|salary|rent|deposit|refund|shipping|saving|savings|profit)\b|(^|grand )total$/;

function Design({ props: given, node, idPrefix }: P<{ data?: unknown; layout: Part; title?: string; unit?: string; across?: boolean }>) {
  const { data, layout, title, across } = given;
  const state = stateOf(node, "/data");
  if (state !== "present" || typeof data !== "object" || data === null || (Array.isArray(data) && data.length === 0)) {
    return (
      <section className="prg-x prg-o" aria-label={title ?? "Card"}>
        <p className="prg-value-state">{state === "present" ? "Nothing to show" : STATE_LABEL[state]}</p>
      </section>
    );
  }
  // A currency the host held back is not replaced by the one the model named.
  const gone = node.bindings.some((b) => b.propPointer === "/data" && b.withheld?.some((p) => /\/(currency|ccy|currency_?code)$/i.test(p)));
  let named = false;
  const draw = (part: Part, record: unknown, key: number, deep: boolean, turn: "column" | "row" = "column"): ReactNode => {
    const group = (kind: Group, parts: readonly Part[]) => <div key={key} className={`prg-d-${kind}`}>{parts.map((x, i) => draw(x, record, i, deep, kind === "column" ? "row" : "column"))}</div>;
    if (Array.isArray(part)) return group(turn, part as readonly Part[]);
    const p = (typeof part === "string" ? { text: part } : part) as Loose;
    const kind = kindOf(p)!;
    const label = p["label"] as string | undefined;
    if (kind === "label") return <p key={key} className="prg-o-quiet">{label}</p>;
    if ((GROUPS as readonly string[]).includes(kind)) return group(kind as Group, p[kind] as readonly Part[]);
    const field = p[kind] as string;
    const v = at(record, field);
    if (kind === "each") return list(v, p["show"] as Part, key, false);
    // Its own unit, or the record's, or the one named for the card: a figure in the wrong currency is a wrong figure.
    const last = field.split("/").pop()!;
    const own = currencyOf(record) ?? currencyOf(data);
    const asked = (p["unit"] as string | undefined) ?? (kind === "figure" ? given.unit : undefined);
    const money = asked === undefined ? MONEY.test(words(last).toLowerCase()) : isMoney(asked);
    const unit = !money ? asked : gone ? undefined : (own ?? asked);
    // A year, an id or a code is a name written in digits, so its digits are not grouped.
    const names = isYearField(last) || /(^|[_-])id$|[a-z0-9]I[dD]$/.test(last) || /(number|code|zip|phone|sku)$/i.test(last);
    // Only the host's own field names are shown. One the record does not have is the model's word, and could hold a figure.
    const called = label ?? (v === undefined ? undefined : words(last));
    const none = v === undefined || v === null || v === "";
    const shown = none ? "No value" : typeof v === "object" ? "Not a single value" : isNumber(v) ? (names ? formatLabel(v) : price(v, unit)) : formatCell(v);
    const said = <bdi data-none={none || undefined}>{shown}</bdi>;
    switch (kind as Field) {
      case "title": {
        // The first title names the card; inside a list each item has its own, one level down.
        const Tag = deep || title ? "h4" : "h3";
        const id = !named && !deep && !title ? `${idPrefix}-h` : undefined;
        named ||= id !== undefined;
        return <Tag key={key} id={id} className="prg-d-title">{said}</Tag>;
      }
      case "figure":
        return (
          <p key={key} className="prg-d-figure">
            {label ? <small>{label}</small> : null}
            <strong className={none ? "prg-value-state" : "prg-o-big"} style={vars({ "--prg-chars": String(shown).length })}>{said}</strong>
          </p>
        );
      case "pill":
        return none ? null : <Pill key={key}>{label ? `${label} ${shown}` : shown}</Pill>;
      case "fact":
        return (
          <p key={key} className="prg-d-fact">
            {called ? <small>{called}</small> : null}
            {said}
          </p>
        );
      case "bar": {
        const whole = at(record, p["of"] as string);
        return isNumber(v) && isNumber(whole) && whole > 0 ? (
          <div key={key} className="prg-d-bar">
            <p>
              <span>{called}</span>
              <bdi>{`${price(v, unit)} of ${price(whole, unit)}`}</bdi>
            </p>
            <Bar share={v / whole} />
          </div>
        ) : null;
      }
      case "curve": {
        const values = Array.isArray(v) ? v.filter(isNumber) : [];
        return values.length < 2 ? null : (
          <div key={key} role="img" aria-label={`${called}: from ${price(values[0]!, unit)} to ${price(values[values.length - 1]!, unit)}, lowest ${price(Math.min(...values), unit)}, highest ${price(Math.max(...values), unit)}`}>
            {label ? <Quiet>{label}</Quiet> : null}
            <Curve values={values} />
          </div>
        );
      }
      case "picture":
        return <Picture key={key} src={typeof v === "string" ? v : undefined} alt={label ?? ""} />;
      default:
        return (
          <p key={key} className={kind === "quiet" ? "prg-o-quiet" : undefined}>
            {label ? `${label} ` : null}
            {said}
          </p>
        );
    }
  };
  const list = (rows: unknown, show: Part, key: number, side: boolean) => {
    const all = Array.isArray(rows) ? rows : [];
    return (
      <div key={key}>
        <ul className="prg-d-list" data-across={side || undefined} style={vars({ "--prg-n": all.length })}>
          {all.slice(0, MAX_ROWS).map((r, i) => (
            // A list of plain values has no fields: any name stands for the value itself.
            <li key={i}>{draw(show, r, 0, true)}</li>
          ))}
        </ul>
        {all.length === 0 ? <p className="prg-value-state">Nothing to show</p> : all.length > MAX_ROWS ? <p className="prg-x-note">{all.length - MAX_ROWS} more are not shown.</p> : null}
      </div>
    );
  };
  const body = Array.isArray(data) ? list(data, layout, 0, across === true) : draw(layout, data, 0, false);
  return (
    <section className="prg-x prg-o prg-design" {...(title || named ? { "aria-labelledby": `${idPrefix}-h` } : { "aria-label": "Card" })}>
      {title ? <h3 id={`${idPrefix}-h`}>{title}</h3> : null}
      {body}
    </section>
  );
}

/** For a model able to design: give it beside a pack, not in place of one. */
export const designCatalog: { readonly Design: CatalogEntry<never> } = Object.freeze({
  Design: {
    definition: {
      type: "Design",
      role: "data",
      description:
        'A card you design, when no other fits. data: a record, or a list to repeat the layout over (across: true sets them side by side). layout is a list of parts, top to bottom; a list inside it is a row, and a list inside that a column. Also {split:[left,right]} and {grid:[parts]}. A field in a role: {title:"name"}, {figure:"price"}, {text:"note"}, {quiet:"sku"}, {pill:"status"}, {fact:"beds"}, {bar:"spent", of:"limit"}, {curve:"history"}, {picture:"photo"}; each may have label and unit. {each:"items", show: part} repeats over a list in the record. {label:"words"} adds words, never figures. Give one figure the lead.',
      props: props as never,
      bindable: ["data"],
      requiresBinding: ["data"],
    },
    component: Design as never,
  },
});
