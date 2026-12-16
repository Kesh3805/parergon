"use client";
/** Ways to weigh things against each other. What wins, or falls short, is worked out from the rows. */
import { useEffect, useRef, useState } from "react";
import { formatCell, formatNumber, formatPoint, rowsOf } from "../catalog/format.js";
import { s } from "../catalog/schema.js";
import { Icon } from "../icons.js";
import type { Catalog } from "../types.js";
import { gapOf, isNumber, LeftOut, LONG, None, Panel, plural, sizeOf, Tag, vars, type P } from "./shared.js";

interface Field {
  readonly key: string;
  readonly label: string;
  readonly unit?: string;
}
const field = s.object({ key: s.string(), label: s.string(), unit: s.string().optional() });
const rows = s.array(s.any()).optional();
const unitOf = (row: Record<string, unknown>, key: string | undefined, unit: string | undefined) => {
  const own = key ? row[key] : undefined;
  return typeof own === "string" ? own : unit;
};

/* Versus --------------------------------------------------------------------------------------- */

function Versus({ props, node, idPrefix }: P<{ title: string; data: unknown; name: string; left: string; right: string; leftLabel: string; rightLabel: string; unit?: string; unitKey?: string }>) {
  const pairs = rowsOf(props.data).flatMap((r) => {
    const [a, b] = [r[props.left], r[props.right]];
    return isNumber(a) && isNumber(b) ? [{ name: formatPoint(r[props.name]), a, b, unit: unitOf(r, props.unitKey, props.unit) }] : [];
  });
  // Rows in different units cannot share a scale. Each then has its own, and the note says so.
  const alike = new Set(pairs.map((p) => p.unit)).size <= 1;
  const most = Math.max(...pairs.flatMap((p) => [Math.abs(p.a), Math.abs(p.b)]), 0);
  const part = (v: number, p: (typeof pairs)[number]) => {
    const top = alike ? most : Math.max(Math.abs(p.a), Math.abs(p.b));
    return top > 0 ? Math.abs(v) / top : 0;
  };
  return (
    <Panel kind="versus" title={props.title} idPrefix={idPrefix}>
      {pairs.length === 0 ? (
        <None node={node} />
      ) : (
        <div className="prg-versus-sides" aria-hidden="true">
          <span>
            <i />
            {props.leftLabel}
          </span>
          <span>
            {props.rightLabel}
            <i data-right="" />
          </span>
        </div>
      )}
      <ul className="prg-versus-rows">
        {pairs.map((p, i) => (
          <li key={`${i} ${p.name}`} style={vars({ "--prg-a": part(p.a, p), "--prg-b": part(p.b, p), "--prg-i": i })}>
            <span className="prg-versus-name" data-long={p.name.length > LONG || undefined}>
              {p.name}
            </span>
            <span className="prg-versus-value" data-more={p.a > p.b || undefined}>
              <span className="prg-sr">{props.leftLabel}: </span>
              <bdi>{formatNumber(p.a, p.unit)}</bdi>
            </span>
            <span className="prg-versus-bars" aria-hidden="true">
              <i />
              <i />
            </span>
            <span className="prg-versus-value" data-more={p.b > p.a || undefined}>
              <span className="prg-sr">{props.rightLabel}: </span>
              <bdi>{formatNumber(p.b, p.unit)}</bdi>
            </span>
          </li>
        ))}
      </ul>
      {alike ? null : <p className="prg-x-note">Each row has its own scale.</p>}
      <LeftOut count={sizeOf(props.data) - pairs.length} what="has only one of the two values" />
    </Panel>
  );
}

/* Matrix --------------------------------------------------------------------------------------- */

function Cell({ value, unit }: { readonly value: unknown; readonly unit: string | undefined }) {
  if (value === null || value === undefined) return <span className="prg-matrix-none">No value</span>;
  if (typeof value !== "boolean") return <bdi>{formatCell(value, unit)}</bdi>;
  return (
    <span className="prg-matrix-mark" data-yes={value || undefined}>
      <Icon name={value ? "check" : "flat"} />
      <span className="prg-sr">{value ? "Yes" : "No"}</span>
    </span>
  );
}

function Matrix({ props, node, idPrefix }: P<{ title: string; data: unknown; name: string; features: readonly Field[] }>) {
  const [narrowed, setNarrowed] = useState(false);
  const options = rowsOf(props.data);
  const differs = (f: Field) => new Set(options.map((o) => JSON.stringify(o[f.key] ?? null))).size > 1;
  const same = props.features.filter((f) => !differs(f)).length;
  const useful = options.length > 1 && same > 0 && same < props.features.length;
  const shown = narrowed && useful ? props.features.filter(differs) : props.features;
  return (
    <Panel
      kind="matrix"
      title={props.title}
      idPrefix={idPrefix}
      aside={
        useful ? (
          <button type="button" className="prg-x-pill" aria-pressed={narrowed} onClick={() => setNarrowed(!narrowed)}>
            Only differences
          </button>
        ) : null
      }
    >
      {options.length === 0 ? (
        <None node={node} text="Nothing to compare" />
      ) : (
        <div className="prg-matrix-scroll" tabIndex={0} role="group" aria-labelledby={`${idPrefix}-h`}>
          <table>
            <thead>
              <tr>
                <td />
                {options.map((o, i) => (
                  <th key={i} scope="col">
                    {formatPoint(o[props.name])}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((f) => (
                <tr key={f.key}>
                  <th scope="row">{f.label}</th>
                  {options.map((o, i) => (
                    <td key={i}>
                      <Cell value={o[f.key]} unit={f.unit} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {narrowed && useful ? <p className="prg-x-note">{same === 1 ? "1 row that is the same for all is hidden." : `${same} rows that are the same for all are hidden.`}</p> : null}
    </Panel>
  );
}

/* Shelf ---------------------------------------------------------------------------------------- */

function Shelf({ props, node, idPrefix }: P<{ title: string; data: unknown; name: string; fields: readonly Field[]; note?: string }>) {
  const items = rowsOf(props.data);
  const list = useRef<HTMLUListElement>(null);
  const [ends, setEnds] = useState({ start: true, end: true });
  const look = () => {
    const el = list.current;
    if (!el) return;
    const gone = Math.abs(el.scrollLeft);
    const next = { start: gone < 4, end: gone > el.scrollWidth - el.clientWidth - 4 };
    setEnds((old) => (old.start === next.start && old.end === next.end ? old : next));
  };
  useEffect(() => {
    look();
    if (!list.current || typeof ResizeObserver !== "function") return undefined;
    const seen = new ResizeObserver(look);
    seen.observe(list.current);
    return () => seen.disconnect();
  }, [items.length]);
  const go = (by: 1 | -1) => {
    const el = list.current;
    const card = el?.firstElementChild;
    if (!el || !card) return;
    const ahead = getComputedStyle(el).direction === "rtl" ? -by : by;
    el.scrollBy({ left: ahead * (card.getBoundingClientRect().width + 12), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  return (
    <Panel
      kind="shelf"
      title={props.title}
      idPrefix={idPrefix}
      aside={
        ends.start && ends.end ? null : (
          <span className="prg-x-turn">
            <button type="button" aria-label="Back" aria-disabled={ends.start || undefined} onClick={() => go(-1)} data-back="" />
            <button type="button" aria-label="More" aria-disabled={ends.end || undefined} onClick={() => go(1)} />
          </span>
        )
      }
    >
      {items.length === 0 ? (
        <None node={node} />
      ) : (
        <ul ref={list} className="prg-shelf-cards" tabIndex={0} aria-labelledby={`${idPrefix}-h`} onScroll={look}>
          {items.map((item, i) => (
            <li key={i}>
              <h4>{formatPoint(item[props.name])}</h4>
              {props.note && typeof item[props.note] === "string" ? <p>{item[props.note] as string}</p> : null}
              <dl>
                {props.fields.map((f) => (
                  <div key={f.key}>
                    <dt>{f.label}</dt>
                    <dd>{item[f.key] === null || item[f.key] === undefined ? "No value" : formatCell(item[f.key], f.unit)}</dd>
                  </div>
                ))}
              </dl>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

/* Scorecard ------------------------------------------------------------------------------------ */

function Scorecard({ props, node, idPrefix }: P<{ title: string; data: unknown; name: string; value: string; goal: string; unit?: string; unitKey?: string; goodWhen?: "up" | "down" }>) {
  const down = props.goodWhen === "down";
  const marks = rowsOf(props.data).flatMap((r) => {
    const [value, goal] = [r[props.value], r[props.goal]];
    return isNumber(value) && isNumber(goal) ? [{ name: formatPoint(r[props.name]), value, goal, met: down ? value <= goal : value >= goal, unit: unitOf(r, props.unitKey, props.unit) }] : [];
  });
  const said = (m: (typeof marks)[number]) => {
    if (m.met) return down ? "Within the limit" : "Met";
    return `${formatNumber(...gapOf(Math.abs(m.goal - m.value), m.unit))} ${down ? "over" : "short"}`;
  };
  return (
    <Panel kind="score" title={props.title} idPrefix={idPrefix} aside={marks.length > 0 ? <Tag>{`${marks.filter((m) => m.met).length} of ${marks.length} met`}</Tag> : null}>
      {marks.length === 0 ? <None node={node} /> : null}
      <ul className="prg-x-rows">
        {marks.map((m, i) => {
          const top = Math.max(m.value, m.goal, 0);
          return (
            <li key={`${i} ${m.name}`}>
              <span className="prg-x-name" data-long={m.name.length > LONG || undefined}>
                {m.name}
              </span>
              <span className="prg-score-said" data-met={m.met || undefined}>
                <Icon name={m.met ? "check" : "info"} />
                <bdi>{said(m)}</bdi>
              </span>
              <span className="prg-x-figure">
                <strong>{formatNumber(m.value, m.unit)}</strong>
                <span className="prg-score-goal">{` ${down ? "limit" : "goal"} ${formatNumber(m.goal, m.unit)}`}</span>
              </span>
              <span className="prg-score-track" aria-hidden="true" data-met={m.met || undefined} style={vars({ "--prg-share": top > 0 ? Math.max(0, m.value) / top : 0, "--prg-goal": top > 0 ? Math.max(0, m.goal) / top : 0, "--prg-i": i })}>
                <i />
                <b />
              </span>
            </li>
          );
        })}
      </ul>
      <LeftOut count={sizeOf(props.data) - marks.length} what="has no value or no goal" />
    </Panel>
  );
}

/* Board ---------------------------------------------------------------------------------------- */

function Board({ props, node, idPrefix }: P<{ title: string; data: unknown; name: string; lane: string; lanes?: readonly string[]; detail?: string; detailUnit?: string }>) {
  const items = rowsOf(props.data);
  const laneOf = (item: Record<string, unknown>) => formatPoint(item[props.lane]);
  // Lanes keep the order given. One that only the data knows comes after, so nothing is lost to an old list.
  const lanes = [...new Set([...(props.lanes ?? []), ...items.map(laneOf)])];
  return (
    <Panel kind="board" title={props.title} idPrefix={idPrefix} aside={items.length > 0 ? <Tag>{plural(items.length, "item")}</Tag> : null}>
      {items.length === 0 ? (
        <None node={node} />
      ) : (
        <div className="prg-board-lanes" tabIndex={0} role="group" aria-labelledby={`${idPrefix}-h`}>
          {lanes.map((lane, i) => {
            const here = items.filter((item) => laneOf(item) === lane);
            return (
              <section key={lane} aria-labelledby={`${idPrefix}-${i}`}>
                <h4 id={`${idPrefix}-${i}`}>
                  {lane} <span className="prg-count">{here.length}</span>
                </h4>
                {here.length === 0 ? <p>Nothing here</p> : null}
                <ul>
                  {here.map((item, n) => (
                    <li key={n}>
                      <span>{formatPoint(item[props.name])}</span>
                      {props.detail && item[props.detail] != null ? <span className="prg-board-detail">{formatCell(item[props.detail], props.detailUnit)}</span> : null}
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </Panel>
  );
}

const base = { title: s.string(), data: rows };
const bound = { role: "data", bindable: ["data"], requiresBinding: ["data"], a11y: { nameProp: "title" } } as const;

export const compareSet: Catalog = Object.freeze({
  Versus: {
    definition: { type: "Versus", description: "Two things, measure by measure, back to back. left, right: the fields that hold each one's figure. unitKey: a field that names each row's unit, when they differ.", props: s.object({ ...base, name: s.string(), left: s.string(), right: s.string(), leftLabel: s.string(), rightLabel: s.string(), unit: s.string().optional(), unitKey: s.string().optional() }), ...bound },
    component: Versus as never,
  },
  Matrix: {
    definition: { type: "Matrix", description: "Options across, features down, with a mark for yes and no. The reader can leave only the rows that differ. Each row of data is one option.", props: s.object({ ...base, name: s.string(), features: s.array(field) }), ...bound },
    component: Matrix as never,
  },
  Shelf: {
    definition: { type: "Shelf", description: "A row of cards to swipe through, one for each row of data. note: a field with a line of text.", props: s.object({ ...base, name: s.string(), fields: s.array(field), note: s.string().optional() }), ...bound },
    component: Shelf as never,
  },
  Scorecard: {
    definition: { type: "Scorecard", description: "Figures against their goals. Whether each is met, and by how much it is not, is worked out from the data. goodWhen down: the goal is a limit.", props: s.object({ ...base, name: s.string(), value: s.string(), goal: s.string(), unit: s.string().optional(), unitKey: s.string().optional(), goodWhen: s.literal("up", "down").optional() }), ...bound },
    component: Scorecard as never,
  },
  Board: {
    definition: { type: "Board", description: "Items in lanes by a field, such as status. lanes: the order, and lanes to show while empty.", props: s.object({ ...base, name: s.string(), lane: s.string(), lanes: s.array(s.string()).optional(), detail: s.string().optional(), detailUnit: s.string().optional() }), ...bound },
    component: Board as never,
  },
} as Catalog);
