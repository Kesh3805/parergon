"use client";
/** Question: which group is slower, and which is less predictable? Data: rows with a group and a number. */
import { useMemo } from "react";
import { formatNumber, formatPoint, rowsOf } from "../catalog/format.js";
import { beside, part, roundStep, share } from "./plot.js";
import { fine, How, inOrder, isName, isNumber, isTime, LeftOut, LONG, None, Panel, plural, sizeOf, useCells, vars, type P } from "./shared.js";

const MAX_GROUPS = 12;
/** Under this many, a box would be made of almost nothing, so each value is drawn as itself. */
const BOX = 20;
/** How many places along a row a dot can be told from the next. */
const PLACES = 120;

export function BoxPlot({ props, node, idPrefix }: P<{ title: string; data: unknown; by: string; value: string; unit?: string }>) {
  const { unit } = props;
  // Sorted once, and not again each time the pointer moves.
  const { shown, hidden, used, inTime, low, high } = useMemo(() => {
    const held = new Map<string, { readonly from: unknown; readonly v: number[] }>();
    let used = 0;
    for (const r of rowsOf(props.data)) {
      const [name, v] = [r[props.by], r[props.value]];
      if (!isNumber(v) || !isName(name)) continue;
      used++;
      const of = held.get(formatPoint(name));
      if (of) of.v.push(v);
      else held.set(formatPoint(name), { from: name, v: [v] });
    }
    const inTime = [...held.values()].every((g) => isTime(g.from));
    const groups = inOrder([...held], ([, g]) => (inTime ? g.from : undefined)).map(([name, { v }]) => {
      v.sort((a, b) => a - b);
      const [q1, middle, q3] = [part(v, 0.25), part(v, 0.5), part(v, 0.75)];
      const reach = 1.5 * (q3 - q1);
      const near = v.filter((x) => x >= q1 - reach && x <= q3 + reach);
      const [from, to] = [near[0]!, near[near.length - 1]!];
      const boxed = v.length >= BOX;
      return { name, count: v.length, q1, middle, q3, low: v[0]!, high: v[v.length - 1]!, from, to, boxed, dots: boxed ? v.filter((x) => x < from || x > to) : v };
    });
    // Dates keep their order. Names go highest first, so the eye finds the top without hunting.
    if (!inTime) (groups as (typeof groups)[number][]).sort((a, b) => b.middle - a.middle);
    const shown = inTime ? groups.slice(-MAX_GROUPS) : groups.slice(0, MAX_GROUPS);
    const [low, high] = [Math.min(...shown.map((g) => g.low)), Math.max(...shown.map((g) => g.high))];
    // Two dots in one place look like one, so one is drawn.
    const once = (dots: readonly number[]) => [...new Map(dots.map((d) => [Math.round(PLACES * share(d, low, high)), d])).values()];
    return { shown: shown.map((g) => ({ ...g, dots: once(g.dots) })), hidden: groups.length - shown.length, used, inTime, low, high };
  }, [props.data, props.by, props.value]);
  const { read, group, cell } = useCells(shown.length, 1);
  if (shown.length === 0) {
    return (
      <Panel kind="box" title={props.title} idPrefix={idPrefix}>
        <None node={node} />
      </Panel>
    );
  }
  const top = shown.reduce((a, b) => (b.middle > a.middle ? b : a));
  const tops = shown.filter((g) => g.middle === top.middle);
  const told = (v: number, of = unit) => fine(v, of, high > low ? roundStep(high - low, 10) : v);
  const at = read === undefined ? undefined : shown[read];
  const between = (a: number, b: number) => `${told(a, beside(unit))} to ${told(b)}`;
  const said = (g: typeof top) => (g.boxed ? `half of ${formatNumber(g.count)} are from ${between(g.q1, g.q3)}, all from ${between(g.low, g.high)}` : `${plural(g.count, "value")} from ${between(g.low, g.high)}`);
  const ends = (a: number, b: number, i: number) => vars({ "--prg-a": share(a, low, high), "--prg-b": share(b, low, high), "--prg-i": i });
  return (
    <Panel kind="box" title={props.title} idPrefix={idPrefix}>
      <p className="prg-x-read">
        {at ? (
          <>
            <strong>{at.name}</strong> <span dir="auto">{said(at)}</span>
          </>
        ) : shown.length === 1 ? (
          <>
            <strong>{told(top.middle)}</strong> is the middle of {formatNumber(top.count)}
          </>
        ) : (
          <>
            <strong>{tops.length === shown.length ? (tops.length === 2 ? "Both" : `All ${tops.length}`) : tops.length > 2 ? `${tops.length} of ${shown.length}` : tops.map((g) => g.name).join(" and ")}</strong> {tops.length === shown.length ? "have the same middle value" : tops.length > 1 ? "have the highest middle value" : "has the highest middle value"}, <bdi>{told(top.middle)}</bdi>
          </>
        )}
      </p>
      <div {...group} className="prg-box-rows" data-above={shown.some((g) => g.name.length > LONG) || undefined} aria-labelledby={`${idPrefix}-h`}>
        {shown.map((g, i) => (
          <button key={g.name} {...cell(i)}>
            <span className="prg-box-name">
              {g.name} <small>{formatNumber(g.count)}</small>
            </span>
            <span className="prg-sr">{g.count === 1 ? " value, " : " values, "}</span>
            <strong>{told(g.middle)}</strong>
            <span className="prg-sr">{` in the middle, ${said(g)}`}</span>
            <span className="prg-box-track">
              {g.boxed ? (
                <>
                  <i data-part="reach" style={ends(g.from, g.to, i)} />
                  <i data-part="half" style={ends(g.q1, g.q3, i)} />
                </>
              ) : null}
              {g.dots.map((d) => (
                <i key={d} data-part="dot" style={ends(d, d, i)} />
              ))}
              <i data-part="middle" style={ends(g.middle, g.middle, i)} />
            </span>
          </button>
        ))}
      </div>
      <p className="prg-x-key" aria-hidden="true">
        <span data-part="middle">Middle value</span>
        {shown.some((g) => g.boxed) ? <span data-part="half">Middle half</span> : null}
        {shown.some((g) => !g.boxed) ? <span data-part="dot">One value</span> : shown.some((g) => g.dots.length > 0) ? <span data-part="dot">Far from the rest</span> : null}
      </p>
      {hidden > 0 ? <p className="prg-x-note">{`${plural(hidden, inTime ? "earlier one" : "lower one")} not shown.`}</p> : null}
      <LeftOut count={sizeOf(props.data) - used} what="has no group or no value" />
      <How>
        {[
          `${plural(used, "value")} from “${props.value}”, in groups by “${props.by}”.`,
          "The middle half runs from the 25th percentile to the 75th, and the middle value is the median.",
          "The thin line goes as far as the last value within one and a half times the width of the half. Further out, each is a dot.",
          `A group with fewer than ${BOX} values has no half drawn, only its values. A wide half means values far apart, not many of them.`,
        ]}
      </How>
    </Panel>
  );
}
