"use client";
/**
 * Question: why did this figure move? Data: rows with a name and what each came to at two ends, and, when the
 * host has them, a price and a volume at both. The sums are core's (`@parergon/core/decide`); this draws them.
 */
import { attribute, partsOf, rank, sumOf, type Part, type Effect, type Joint, type Refusal, type UnknownRow, type VarianceFields } from "@parergon/core/decide";
import { useMemo, useState } from "react";
import { Figure } from "../catalog/figure.js";
import { formatNumber, formatPoint, isCurrency, STATE_LABEL } from "../catalog/format.js";
import { s } from "../catalog/schema.js";
import { DataTable } from "../charts/index.js";
import type { Catalog } from "../types.js";
import { share } from "./plot.js";
import { How, isNumber, LONG, None, Panel, percent, plural, Tag, useCells, vars, type P } from "./shared.js";

/** More steps than this and the smallest are held together. */
const MOST = 8;
/** More rows than this and the table shows the largest. */
const MAX_TABLE = 500;
/** When all the steps are in less than this share of the bars, they would be slivers, and the bars are cut. */
const SLIVER = 0.25;

interface Props {
  readonly title: string;
  readonly data: unknown;
  readonly name: string;
  readonly before: string;
  readonly after: string;
  readonly beforeLabel?: string;
  readonly afterLabel?: string;
  readonly status?: string;
  readonly priceBefore?: string;
  readonly priceAfter?: string;
  readonly volumeBefore?: string;
  readonly volumeAfter?: string;
  readonly priceLabel?: string;
  readonly volumeLabel?: string;
  readonly joint?: Joint;
  readonly by?: "name" | "effect";
  readonly unit?: string;
  readonly unitKey?: string;
  readonly goodWhen?: "up" | "down";
}
type Row = Readonly<Record<string, unknown>>;
interface Driver {
  readonly id: string;
  readonly name: string;
  readonly note?: string;
  readonly change: number;
  /** What it is made of, for whoever points at it. */
  readonly made: string;
}
interface Step extends Omit<Driver, "change" | "made"> {
  readonly from: number;
  readonly to: number;
  readonly kind: "whole" | "up" | "down";
  readonly change?: number;
  readonly made?: string;
  readonly held?: true;
}

const isRow = (v: unknown): v is Row => typeof v === "object" && v !== null && !Array.isArray(v);
const CURRENCY = /currency(_?code)?$/i;
const listed = (names: readonly string[], most = 2) => (names.length > most ? `${names.slice(0, most).join(", ")} and ${names.length - most} more` : names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`);
const quoted = (names: readonly string[]) => names.map((n) => `“${n}”`);
const signed = (v: number, unit: string | undefined) => `${v > 0 ? "+" : ""}${formatNumber(v, unit)}`;
/** A label as it stands inside a sentence. Letters that stand for words keep their size: "FTE". */
const lower = (label: string) => (/^\p{Lu}(?!\p{Lu})/u.test(label) ? label[0]!.toLowerCase() + label.slice(1) : label);
const code = (unit: string | undefined) => unit?.replace(/\/100$/, "");

/** Why nothing was worked out, for a reader and not for a developer. */
function refusal(r: Refusal): string {
  switch (r.reason) {
    case "duplicate-keys":
      return `${listed(quoted(r.keys))} ${r.keys.length === 1 ? "is" : "are"} in more than one row. Adding them up could count one twice, so nothing is worked out.`;
    case "mixed-units":
      return `These rows are in ${listed(r.units, 3)}, which cannot be added up.`;
    case "unit-missing":
      return `${plural(r.count, "row")} ${r.count === 1 ? "does" : "do"} not say what unit ${r.count === 1 ? "it is" : "they are"} in, so the rows cannot be added up.`;
    case "too-large":
      return "These figures are too large to add up.";
    default:
      return "These figures could not be added up exactly, so nothing is shown.";
  }
}

/** The rows that stopped the total, by what is wrong with them. */
function lacking(unknown: readonly UnknownRow[]): string {
  const say = (reason: UnknownRow["reason"], one: string, many: string) => {
    const rows = unknown.filter((u) => u.reason === reason);
    if (rows.length === 0) return [];
    // A name is given only when all have one and they are few: "Harbor and 2 rows" would be hard to follow.
    const names = rows.flatMap((u) => (u.key === undefined ? [] : [formatPoint(u.key)]));
    return [`${rows.length <= 2 && names.length === rows.length ? names.join(" and ") : plural(rows.length, "row")} ${rows.length === 1 ? one : many}`];
  };
  return [
    ...say("missing", "has no value at one end or both", "have no value at one end or both"),
    ...say("not-a-number", "has a value that is not a number", "have a value that is not a number"),
    ...say("withheld", "is withheld or still loading", "are withheld or still loading"),
    ...say("contradiction", "is marked as not there, and has a value", "are marked as not there, and have a value"),
  ].join(". ");
}

/** Where the scale runs from and to. Bars start at 0, unless the steps would then be too small to see. */
function scaleOf(ends: readonly number[]): { readonly low: number; readonly high: number; readonly cut: "low" | "high" | undefined } {
  const [least, most] = [Math.min(...ends), Math.max(...ends)];
  const span = most - least;
  const near = least > 0 ? least : -most;
  if (span > 0 && near > 0 && span < SLIVER * (near + span)) {
    const step = 10 ** Math.floor(Math.log10(span));
    // Always short of the smallest, so that every bar has some length left.
    const at = Math.floor((near - 0.35 * span) / step) * step;
    if (at > 0) return least > 0 ? { low: at, high: most, cut: "low" } : { low: least, high: -at, cut: "high" };
  }
  return { low: Math.min(0, least), high: Math.max(0, most), cut: undefined };
}

export function Variance({ props, node, idPrefix }: P<Props>) {
  const { data, name, before, after, status, priceBefore, priceAfter, volumeBefore, volumeAfter, unitKey } = props;
  const [was, is] = [props.beforeLabel ?? "Before", props.afterLabel ?? "After"];
  // An end inside a sentence: "not there for Q1", or "not there before" when it has no name of its own.
  const [then, now] = [props.beforeLabel ? `for ${was}` : "before", props.afterLabel ? `for ${is}` : "after"];
  const [price, volume] = [props.priceLabel ?? "Price", props.volumeLabel ?? "Volume"];
  const [cost, much] = [lower(price), lower(volume)];
  const joint = props.joint ?? "split";
  const [by, setBy] = useState(props.by ?? "name");
  const [open, setOpen] = useState(false);

  const rows: readonly unknown[] = useMemo(() => (Array.isArray(data) ? data : []), [data]);
  const word = code(props.unit);
  // The currencies the rows name, looked for even when no one pointed at them.
  const [held, fields] = useMemo(() => {
    const found = rows.flatMap((r) => (isRow(r) ? Object.entries(r).filter(([k, v]) => CURRENCY.test(k) && typeof v === "string" && /^[a-z]{3}$/i.test(v)) : []));
    return [[...new Set(found.map(([, v]) => (v as string).toUpperCase()))], [...new Set(found.map(([k]) => k))]] as const;
  }, [rows]);
  const money = isCurrency(word) || word === "";
  const currency = unitKey ?? (money && fields.length === 1 ? fields[0] : undefined);
  // Two fields name a currency, and they do not agree on one: which of them these figures are in is not ours to guess.
  const unclear = money && unitKey === undefined && fields.length > 1 && held.length > 1;
  const bound = node.bindings.find((b) => b.propPointer === "/data");
  const pipe = (node.source.props["data"] as { readonly pipe?: readonly Readonly<Record<string, unknown>>[] } | undefined)?.pipe ?? [];
  const asked = [name, before, after, status, currency, priceBefore, priceAfter, volumeBefore, volumeAfter].filter((f) => f !== undefined);
  const withheld = (bound?.withheld ?? []).filter((p) => {
    const field = p.split("/")[2]?.replace(/~1/g, "/").replace(/~0/g, "~");
    return field === undefined || asked.includes(field);
  });
  const kept = withheld.join("\n");
  const splits = priceBefore && priceAfter && volumeBefore && volumeAfter;
  const partly = !splits && [priceBefore, priceAfter, volumeBefore, volumeAfter].some(Boolean);
  // A pipe moves rows and drops them, so a place in the host's list is no longer a place in this one.
  const lost = pipe.length > 0 && withheld.length > 0;
  const result = useMemo(() => {
    const read: VarianceFields = { key: name, before, after, ...(status ? { status } : {}), ...(currency ? { unit: currency } : {}), ...(splits ? { price: [priceBefore, priceAfter], volume: [volumeBefore, volumeAfter] } : {}) };
    return attribute(rows, read, { joint, withheld: kept === "" ? [] : kept.split("\n") });
  }, [rows, name, before, after, status, currency, splits, priceBefore, priceAfter, volumeBefore, volumeAfter, joint, kept]);

  const named = result.ok ? result.unit : undefined;
  const theirs = currency && CURRENCY.test(currency) ? named?.toUpperCase() : named;
  const unit = theirs !== undefined && !word ? `${theirs}${props.unit ?? ""}` : props.unit;
  const effects = result.ok ? result.effects : [];
  const canSplit = effects.some((e) => e.split);
  const view = canSplit ? by : "name";
  const figure = (v: number) => formatNumber(v, unit);

  const drivers = (): readonly Driver[] => {
    if (view === "effect") {
      const said: Record<Part["kind"], [name: string, made: string]> = {
        price: [price, joint === "price" ? `the change in ${cost}, at the ${much} ${now}` : joint === "split" ? `the change in ${cost}, with half of what both made together` : `the change in ${cost}, at the ${much} ${then}`],
        volume: [volume, joint === "split" ? `the change in ${much}, with half of what both made together` : `the change in ${much}, at the ${cost} ${then}`],
        joint: [`${price} and ${much} together`, "what the two made by changing at once"],
        new: ["New rows", `not there ${then}`],
        gone: ["Gone rows", `not there ${now}`],
        whole: ["Rows not split", `without ${cost} and ${much} that give the value`],
        rounding: ["Rounding", `what the values hold beyond ${cost} times ${much}`],
      };
      return partsOf(effects).map((c) => ({ id: c.kind, name: said[c.kind][0], change: c.change, made: `${said[c.kind][1]}, over ${plural(c.rows, "row")}` }));
    }
    return effects.map((e) => ({ id: `${e.index}`, name: e.key === undefined ? "No name" : formatPoint(e.key), change: e.change, made: madeOf(e), ...(e.kind === "changed" ? {} : { note: e.kind }) }));
  };
  const madeOf = (e: Effect) => {
    const ends = e.before === undefined ? `not there ${then}, ${figure(e.after!)} ${now}` : e.after === undefined ? `${figure(e.before)} ${then}, not there ${now}` : `${figure(e.before)} to ${figure(e.after)}`;
    const parts = e.split ? ([[price, e.split.price], [volume, e.split.volume], ["Both together", e.split.joint], ["Rounding", e.split.rounding]] as const).filter(([, v], i) => i < 2 || v !== 0).map(([n, v]) => `${n} ${signed(v, unit)}`) : [];
    return [ends, ...parts].join(", ");
  };

  const ranked = useMemo(() => rank(drivers(), MOST), [result, view, unit, then, now, price, volume]);
  const { shown, rest, unchanged } = ranked;
  const { read, group, cell } = useCells(shown.length + (rest ? 1 : 0), 1);

  const conflict = theirs !== undefined && word && word.toUpperCase() !== theirs.toUpperCase();
  if (rows.length === 0 || !result.ok || conflict || unclear || lost) {
    const why = lost ? "Part of this is withheld or still loading, so nothing is worked out." : unclear ? `These rows name ${listed(held, 3)}, and nothing says which these figures are in.` : conflict ? `These rows are in ${theirs}, not ${word}, so nothing is shown.` : !result.ok && result.reason !== "no-rows" ? refusal(result) : undefined;
    return (
      <Panel kind="vary" title={props.title} idPrefix={idPrefix}>
        {why === undefined ? <None node={node} /> : <p className="prg-value-state">{why}</p>}
      </Panel>
    );
  }

  const whole = result.complete ? result : undefined;
  let running = whole?.before ?? 0;
  const moves: Step[] = [...shown, ...(rest ? [{ id: "rest", name: `${rest.count} smaller`, change: rest.change, made: rest.up !== 0 && rest.down !== 0 ? `${signed(rest.up, unit)} up and ${signed(rest.down, unit)} down` : "all the same way", held: true as const }] : [])].map((d) => {
    // Without a start there is nothing to climb from: each is drawn from 0.
    const from = whole ? running : 0;
    running = from + d.change;
    return { ...d, from, to: running, kind: d.change < 0 ? "down" : "up" };
  });
  const steps: Step[] = whole ? [{ id: "start", name: was, from: 0, to: whole.before, kind: "whole" }, ...moves, { id: "end", name: is, from: 0, to: whole.after, kind: "whole" }] : moves;
  const { low, high, cut } = scaleOf([...(whole ? [whole.before, whole.after] : [0]), ...moves.flatMap((m) => [m.from, m.to])]);
  const place = (v: number) => share(Math.min(high, Math.max(low, v)), low, high);

  const tone = (change: number | undefined) => (!props.goodWhen || !change ? undefined : (change > 0) === (props.goodWhen === "up") ? "good" : "bad");
  const judged = (change: number) => ({ good: ", for the better", bad: ", for the worse" })[tone(change) as "good"] ?? "";
  const above = steps.some((x) => x.name.length + (x.note ? 5 : 0) > LONG) || undefined;
  const [top] = shown;
  const tied = top ? shown.filter((d) => Math.abs(Math.abs(d.change) - Math.abs(top.change)) <= 1e-9 * Math.abs(top.change)) : [];
  const most = !top ? undefined : tied.length > 1 ? `${tied.length > 3 ? `${tied.length} of them` : listed(tied.map((d) => d.name), 3)} moved ${whole ? "it" : "the"} most, and equally` : `${top.name} moved ${whole ? "it " : ""}most, ${signed(top.change, unit)}`;
  const at = read === undefined ? undefined : moves[read];
  const nameless = effects.filter((e) => e.key === undefined).length;
  const [incomplete, unequal] = (["incomplete", "does-not-multiply"] as const).map((w) => effects.filter((e) => e.whole === w).length) as [number, number];
  const limited = pipe.some((op) => typeof op["limit"] === "number" && op["limit"] === rows.length);
  const shared = { split: "is shared half and half between them", price: `is counted as ${cost}`, separate: "is shown on its own" }[joint];
  const cutAt = cut === "low" ? low : high;

  const method = view === "effect" ? `Each row’s change is split into ${cost} and ${much}. What the two made by changing together ${shared}.` : `Each step is a row’s value ${now}, less its value ${then}${whole ? ". Together they are the whole change" : ""}.`;
  const spoken = `${whole ? `From ${figure(whole.before)} ${then} to ${figure(whole.after)} ${now}. ` : ""}${shown.slice(0, 3).map((d) => `${d.name} ${signed(d.change, unit)}`).join(", ")}${shown.length > 3 ? `, and ${shown.length - 3 + (rest?.count ?? 0)} more` : ""}.`;

  return (
    <Panel kind="vary" title={props.title} idPrefix={idPrefix} aside={whole && whole.before > 0 && whole.change !== 0 ? <Tag>{`${whole.change > 0 ? "Up" : "Down"} ${percent(Math.abs(whole.change), whole.before)}`}</Tag> : undefined}>
      <p className="prg-x-read" id={`${idPrefix}-s`}>
        {!whole ? <><strong>No total</strong> {most ? `Of what is known, ${most}` : "Nothing is known of what changed"}</> : <><strong>{whole.change === 0 ? "No change" : signed(whole.change, unit)}</strong> {most ?? "Each row came to the same at both ends"}</>}
        {shown.length > 0 ? <span className="prg-sr">. {spoken}</span> : null}
      </p>
      {canSplit ? (
        <div className="prg-vary-by" role="group" aria-label="What the steps are">
          {([["name", "By name"], ["effect", `${price} and ${lower(volume)}`]] as const).map(([id, said]) => (
            <button key={id} type="button" className="prg-x-pill" aria-pressed={view === id} onClick={() => setBy(id)}>
              {said}
            </button>
          ))}
        </div>
      ) : null}
      {steps.length > 0 ? (
        <div {...group} className="prg-vary-rows" data-above={above} data-cut={cut} data-loose={whole ? undefined : ""} aria-labelledby={`${idPrefix}-h`} aria-describedby={`${idPrefix}-s`}>
          {steps.map((x, i) => {
            const n = moves.indexOf(x);
            const inside = (
              <>
                <span className="prg-vary-name">
                  {x.name}
                  {x.note ? <> <small>{x.note}</small></> : null}
                </span>
                <span className="prg-vary-track" aria-hidden="true">
                  <i />
                </span>
                <span className="prg-vary-value">{x.kind === "whole" ? <Figure value={x.to} unit={unit} /> : signed(x.change!, unit)}</span>
              </>
            );
            const given = {
              className: "prg-vary-row",
              "data-kind": x.kind,
              "data-held": x.held ? "" : undefined,
              "data-long": x.name.length > LONG ? "" : undefined,
              "data-tone": tone(x.change),
              style: vars({ "--prg-a": place(Math.min(x.from, x.to)), "--prg-b": place(Math.max(x.from, x.to)), "--prg-on": place(x.to), "--prg-i": i }),
            };
            return n < 0 ? (
              <div key={x.id} {...given}>
                {inside}
              </div>
            ) : (
              <button key={`${view} ${x.id}`} {...cell(n)} {...given} aria-label={`${x.name}${x.note ? ` ${x.note}` : ""}: ${signed(x.change!, unit)}${judged(x.change!)}. ${x.made}`}>
                {inside}
              </button>
            );
          })}
        </div>
      ) : null}
      {props.goodWhen && moves.length > 0 ? (
        <p className="prg-x-key" aria-hidden="true">
          <span data-tone="good">Better</span>
          <span data-tone="bad">Worse</span>
        </p>
      ) : null}
      {cut ? <p className="prg-x-note">To make the steps easy to see, the bars start at <span className="prg-vary-figure">{figure(cutAt)}</span> and not at 0.</p> : null}
      {!result.complete ? <p className="prg-x-note">{`${lacking(result.unknown)}. A value that is not known is not 0, so there is no start, end or total.`}</p> : null}
      {partly ? <p className="prg-x-note">{`${price} and ${much} are both needed at both ends to split the change, so it is not split.`}</p> : null}
      {incomplete + unequal > 0 ? <p className="prg-x-note">{[incomplete > 0 ? `${plural(incomplete, "row")} ${incomplete === 1 ? "lacks" : "lack"} a ${cost} or ${much}` : "", unequal > 0 ? `${plural(unequal, "row")} ${unequal === 1 ? "has" : "have"} a value that is not ${cost} times ${much}` : ""].filter(Boolean).join(", and ")}{`. ${incomplete + unequal === 1 ? "Its change is" : "Their changes are"} counted, and not split.`}</p> : null}
      {nameless > 1 ? <p className="prg-x-note">{`${nameless} rows have no name, so it cannot be told whether one is there twice.`}</p> : null}
      {unchanged > 0 && view === "name" && moves.length > 0 ? <p className="prg-x-note">{`${plural(unchanged, "row")} did not change.`}</p> : null}
      {limited ? <p className="prg-x-note">{`This covers the ${plural(rows.length, "row")} it was given, and there may be more.`}</p> : null}
      {word === undefined && unitKey === undefined && held.length > 1 ? <p className="prg-x-note">{`These rows name ${listed(held, 3)}, and nothing says what unit the figures are in. If they are money, they do not add up.`}</p> : null}
      {word === "%" || word === "ratio" ? <p className="prg-x-note">Percentages add up only when each is a part of the same whole.</p> : null}
      {moves.length > 0 ? (
        <p className="prg-vary-at">
          {at ? (
            <>
              <b>{at.name}</b> {at.made}
            </>
          ) : (
            method
          )}
        </p>
      ) : null}
      <details className="prg-how prg-vary-table" onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary>All rows as a table</summary>
        {open ? <Rows {...{ rows, effects, unknown: result.unknown, whole, was, is, price, volume, before, after, unit, title: props.title }} /> : null}
      </details>
      <How>
        {[
          `Each row’s part is “${after}” less “${before}”. The parts are added up and checked against the whole change: they come to the same, but for the rounding of what is shown.`,
          status ? `A row that is new, or gone, says so in “${status}”. Its whole value is its part.` : "A row with a value missing is not taken as new or gone, as the data does not say so.",
          canSplit && `${price} is its change times the ${joint === "price" ? `${much} ${now}` : `${much} ${then}`}, and ${much} is its change times the ${cost} ${then}.`,
          canSplit && `Where both changed, a part comes from the two together, and belongs to neither. Here it ${shared}. That is a choice, and another would give other figures with the same sum.`,
          "It says where the change is, and not what caused it.",
        ]}
      </How>
    </Panel>
  );
}

/** Every row, the largest change first. It is made only when it is opened, as there may be thousands. */
function Rows({ rows, effects, unknown, whole, was, is, price, volume, before, after, unit, title }: { readonly rows: readonly unknown[]; readonly effects: readonly Effect[]; readonly unknown: readonly UnknownRow[]; readonly whole: { readonly before: number; readonly after: number; readonly change: number } | undefined; readonly was: string; readonly is: string; readonly price: string; readonly volume: string; readonly before: string; readonly after: string; readonly unit: string | undefined; readonly title: string }) {
  const split = effects.some((e) => e.split);
  const named = (key: string | undefined) => (key === undefined ? "No name" : formatPoint(key));
  const [none, dash] = ["Not there", "—"];
  const known = [...effects].sort((a, b) => Math.abs(b.change) - Math.abs(a.change)).map((e) => ({ name: named(e.key), before: e.before ?? none, after: e.after ?? none, change: e.change, price: e.split?.price ?? dash, volume: e.split?.volume ?? dash, both: e.split?.joint ?? dash, rounding: e.split?.rounding ?? dash, rest: e.split ? 0 : e.change }));
  const lost = unknown.map((u) => {
    const row = rows[u.index];
    const end = (field: string, side: "before" | "after") => {
      const v = isRow(row) ? row[field] : undefined;
      const wrong = u.side === "both" || u.side === side;
      if (!wrong) return isNumber(v) ? v : none;
      return u.reason === "withheld" ? STATE_LABEL.suppressed : isNumber(v) ? v : v === null || v === undefined ? STATE_LABEL.null : "Not a number";
    };
    const why = "Not known";
    return { name: named(u.key), before: end(before, "before"), after: end(after, "after"), change: why, price: why, volume: why, both: why, rounding: why, rest: why };
  });
  const list: Record<string, unknown>[] = [...lost, ...known];
  const extra = (["both", "rounding", "rest"] as const).filter((k) => known.some((r) => typeof r[k] === "number" && r[k] !== 0));
  const columns = ["name", "before", "after", "change", ...(split ? ["price", "volume", ...extra] : [])];
  const headers: Record<string, string> = { name: "Name", before: was, after: is, change: "Change", price: `From ${lower(price)}`, volume: `From ${lower(volume)}`, both: "From both", rounding: "Rounding", rest: "Not split" };
  const sums = Object.fromEntries((["price", "volume", "both", "rounding", "rest"] as const).map((k) => [k, sumOf(known.flatMap((r) => (typeof r[k] === "number" ? [r[k]] : [])))]));
  const totals = whole ? [{ name: "Total", before: whole.before, after: whole.after, change: whole.change, ...sums }] : [];
  return (
    <>
      <DataTable rows={[...list.slice(0, MAX_TABLE), ...totals]} columns={columns} headers={columns.map((c) => headers[c]!)} caption={`${title}, row by row`} unit={unit} />
      {list.length > MAX_TABLE ? <p>{`The first ${MAX_TABLE} of ${formatNumber(list.length)} rows, largest first.`}</p> : null}
    </>
  );
}

const field = s.string();
const maybe = s.string().optional();

/** Components for deciding: what moved, and what it would take. Each shows a method that can be checked. */
export const decisionSet: Catalog = Object.freeze({
  Variance: {
    definition: {
      type: "Variance",
      role: "data",
      description:
        "Why a total moved between two periods, or from plan to actual: the start, what each row added or took away, and the end. It does the sums. before, after: the fields with a row's value at each end; beforeLabel, afterLabel: what the ends are called. status: a field that holds \"new\" or \"gone\" for a row that was not there at one end. priceBefore, priceAfter, volumeBefore, volumeAfter: give all four to split the change into price and volume (or rate and quantity); joint: who gets what both made together. by effect: start with that split. unitKey: a field with each row's currency. goodWhen: only if the question makes clear which way is better. One row for each name.",
      props: s.object({
        title: s.string(),
        data: s.array(s.any()).optional(),
        name: field,
        before: field,
        after: field,
        beforeLabel: maybe,
        afterLabel: maybe,
        status: maybe,
        priceBefore: maybe,
        priceAfter: maybe,
        volumeBefore: maybe,
        volumeAfter: maybe,
        priceLabel: maybe,
        volumeLabel: maybe,
        joint: s.literal("split", "price", "separate").optional(),
        by: s.literal("name", "effect").optional(),
        unit: maybe,
        unitKey: maybe,
        goodWhen: s.literal("up", "down").optional(),
      }),
      bindable: ["data"],
      requiresBinding: ["data"],
      a11y: { nameProp: "title" },
    },
    component: Variance as never,
  },
});
