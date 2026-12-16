"use client";
/** Question: how many must we sell? Data: the fixed costs, and the price and cost of each one. */
import { useState } from "react";
import { formatNumber, stateOf, STATE_LABEL } from "../catalog/format.js";
import { roundStep, Turn } from "./plot.js";
import { fine, How, isNumber, Panel, percent, tidy, vars, type P } from "./shared.js";

const CALLED = { fixed: "Fixed costs", price: "Price", cost: "Cost of each" } as const;

export function BreakEven({ props, node, idPrefix }: P<{ title: string; fixed?: number | null; price?: number | null; cost?: number | null; now?: number | null; noun?: string; unit?: string }>) {
  const [chosen, setChosen] = useState<number>();
  const { unit, fixed, price, cost, now } = props;
  const why = () => {
    for (const key of ["fixed", "price", "cost"] as const) {
      const state = stateOf(node, `/${key}`);
      if (state !== "present") return `${CALLED[key]}: ${STATE_LABEL[state]}`;
      if (!isNumber(props[key])) return `${CALLED[key]}: ${STATE_LABEL.null}`;
      if (props[key]! < 0) return `${CALLED[key]}: below zero`;
    }
    if (price! <= cost!) return `It cannot break even: each one sells for ${fine(price!, unit)} and costs ${fine(cost!, unit)}${price === cost ? "" : `, so each sale loses ${fine(tidy(cost! - price!), unit)} before any fixed costs`}`;
    return fixed === 0 ? "There are no fixed costs to cover" : undefined;
  };
  const problem = why();
  if (problem !== undefined || !isNumber(fixed) || !isNumber(price) || !isNumber(cost)) {
    return (
      <Panel kind="even" title={props.title} idPrefix={idPrefix}>
        <p className="prg-value-state">{problem}</p>
      </Panel>
    );
  }
  const each = tidy(price - cost);
  const point = Math.ceil(tidy(fixed / each));
  const today = isNumber(now) && now >= 0 ? now : undefined;
  const far = Math.max(2 * point, 1.25 * (today ?? 0), 4);
  const step = Math.max(1, roundStep(far, 1000));
  const end = Math.ceil(far / step) * step;
  const at = Math.min(end, chosen ?? Math.round((today ?? point) / step) * step);
  const left = (n: number) => tidy(n * each - fixed);
  const top = Math.max(end * price, fixed + end * cost);
  const y = (v: number) => (100 - (100 * v) / top).toFixed(3);
  // Where the lines cross, which need not be at a whole one.
  const cross = fixed / each;
  const x = ((100 * cross) / end).toFixed(3);
  const says = (n: number) => (left(n) === 0 ? "nothing left over" : `${fine(Math.abs(left(n)), unit)} ${left(n) > 0 ? "left over" : "short"}`);
  const noun = props.noun ? ` ${props.noun}` : "";
  return (
    <Panel kind="even" title={props.title} idPrefix={idPrefix}>
      <p className="prg-x-read">
        <strong>
          {formatNumber(point)}
          {noun}
        </strong>{" "}
        to break even
        {today === undefined ? null : today === 0 ? ", and none today" : today === point ? ", which is what is sold today" : `, and today’s ${formatNumber(today)} is ${percent(Math.abs(today - point), point)} ${today > point ? "more" : "fewer"}`}
      </p>
      <div className="prg-even-plot" aria-hidden="true" style={vars({ "--prg-x": at / end, "--prg-in": (at * price) / top, "--prg-out": (fixed + at * cost) / top, "--prg-even": cross / end, "--prg-y": (cross * price) / top })} data-short={left(at) < 0 || undefined}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none">
          <path data-part="short" d={`M0 ${y(fixed)}L${x} ${y(cross * price)}L0 ${y(0)}Z`} />
          <path data-part="over" d={`M${x} ${y(cross * price)}L100 ${y(end * price)}L100 ${y(fixed + end * cost)}Z`} />
          <path data-part="out" d={`M0 ${y(fixed)}L100 ${y(fixed + end * cost)}`} />
          <path data-part="in" d={`M0 ${y(0)}L100 ${y(end * price)}`} />
        </svg>
        <i data-part="gap" />
        <i data-part="point" />
      </div>
      <div className="prg-even-turn">
        <Turn name={`At ${formatNumber(at)}${noun}`} value={at} min={0} max={end} step={step} said={`${formatNumber(at)}${noun}: ${says(at)}`} shown={<bdi data-short={left(at) < 0 || undefined}>{says(at)}</bdi>} onChange={setChosen} />
      </div>
      <p className="prg-x-key" aria-hidden="true">
        <span data-part="in">Money in</span>
        <span data-part="out">Money out</span>
      </p>
      <p className="prg-x-note">{`Each one leaves ${fine(each, unit)} towards ${formatNumber(fixed, unit)} of fixed costs. The price and the cost are assumed to stay as they are.`}</p>
      {today === undefined && node.source.props["now"] !== undefined ? <p className="prg-x-note">{`How many are sold today: ${(stateOf(node, "/now") === "present" ? STATE_LABEL.null : STATE_LABEL[stateOf(node, "/now") as keyof typeof STATE_LABEL]).toLowerCase()}.`}</p> : null}
      <How>
        {[
          <><bdi>{formatNumber(fixed, unit)}</bdi> ÷ (<bdi>{fine(price, unit)}</bdi> − <bdi>{fine(cost, unit)}</bdi>) = <bdi>{formatNumber(Number(cross.toFixed(2)))}</bdi>{Number.isInteger(tidy(cross)) ? "" : `, and the next whole one is ${formatNumber(point)}`}.</>,
          <>At <bdi>{formatNumber(at)}</bdi>: <bdi>{formatNumber(at)}</bdi> × <bdi>{fine(each, unit)}</bdi> − <bdi>{formatNumber(fixed, unit)}</bdi> = <bdi>{fine(left(at), unit)}</bdi>.</>,
        ]}
      </How>
    </Panel>
  );
}
