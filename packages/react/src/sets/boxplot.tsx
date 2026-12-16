"use client";
/** Question: which group is slower, and which is less predictable? Data: rows with a group and a number. */
import { formatDate, formatNumber, formatPoint, rowsOf } from "../catalog/format.js";
import { beside, part, share } from "./plot.js";
import { How, isName, isNumber, LeftOut, LONG, None, Panel, plural, sizeOf, useCells, vars, type P } from "./shared.js";

const MAX_GROUPS = 12;
/** Under this many, a box would be made of almost nothing, so each value is drawn as itself. */
const BOX = 20;

export function BoxPlot({ props, node, idPrefix }: P<{ title: string; data: unknown; by: string; value: string; unit?: string }>) {
  const { unit } = props;
  const held = new Map<string, number[]>();
  let used = 0;
  let inTime = true;
  for (const r of rowsOf(props.data)) {
    const [name, v] = [r[props.by], r[props.value]];
    if (!isNumber(v) || !isName(name)) continue;
    used++;
    inTime &&= formatDate(name) !== undefined;
    const of = held.get(formatPoint(name));
    if (of) of.push(v);
    else held.set(formatPoint(name), [v]);
  }
  const groups = [...held]
    .map(([name, v]) => {
      v.sort((a, b) => a - b);
      const [q1, middle, q3] = [part(v, 0.25), part(v, 0.5), part(v, 0.75)];
      const reach = 1.5 * (q3 - q1);
      const near = v.filter((x) => x >= q1 - reach && x <= q3 + reach);
      const [from, to] = [near[0]!, near[near.length - 1]!];
      const boxed = v.length >= BOX;
      return { name, count: v.length, q1, middle, q3, low: v[0]!, high: v[v.length - 1]!, from, to, boxed, dots: [...new Set(boxed ? v.filter((x) => x < from || x > to) : v)] };
    })
    // Dates keep their order. Names go highest first, so the eye finds the top without hunting.
    .sort((a, b) => (inTime ? 0 : b.middle - a.middle));
  const shown = inTime ? groups.slice(-MAX_GROUPS) : groups.slice(0, MAX_GROUPS);
  const { read, group, cell } = useCells(shown.length, 1);
  if (shown.length === 0) {
    return (
      <Panel kind="box" title={props.title} idPrefix={idPrefix}>
        <None node={node} />
      </Panel>
    );
  }
  const top = shown.reduce((a, b) => (b.middle > a.middle ? b : a));
  const [low, high] = [Math.min(...shown.map((g) => g.low)), Math.max(...shown.map((g) => g.high))];
  const at = read === undefined ? undefined : shown[read];
  const between = (a: number, b: number) => `${formatNumber(a, beside(unit))} to ${formatNumber(b, unit)}`;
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
            <strong>{formatNumber(top.middle, unit)}</strong> is the middle of {formatNumber(top.count)}
          </>
        ) : (
          <>
            <strong>{top.name}</strong> has the highest middle value, <bdi>{formatNumber(top.middle, unit)}</bdi>
          </>
        )}
      </p>
      <div {...group} className="prg-box-rows" data-above={shown.some((g) => g.name.length > LONG) || undefined} aria-labelledby={`${idPrefix}-h`}>
        {shown.map((g, i) => (
          <button key={g.name} {...cell(i)} aria-label={`${g.name} ${formatNumber(g.middle, unit)} in the middle, ${said(g)}`}>
            <span className="prg-box-name">
              {g.name} <small aria-hidden="true">{formatNumber(g.count)}</small>
            </span>{" "}
            <strong>{formatNumber(g.middle, unit)}</strong>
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
      {groups.length > shown.length ? <p className="prg-x-note">{`${plural(groups.length - shown.length, inTime ? "earlier one" : "lower one")} not shown.`}</p> : null}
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
