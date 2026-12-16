"use client";
/**
 * Question: what is coming, and how sure is it? Data: rows in time order, with what happened, what is expected, and
 * the ends of the range when there is one. The forecast is always the host's. None is made here.
 */
import { formatNumber, formatPoint, STATE_LABEL } from "../catalog/format.js";
import { alone, lineOf, MAX_POINTS, Plot, room, spot, type Mark } from "./plot.js";
import { How, inOrder, isNumber, None, Panel, places, useCells, type P } from "./shared.js";

export function Projection({ props, node, idPrefix }: P<{ title: string; data: unknown; x: string; actual: string; expected: string; low?: string; high?: string; chance?: number | null; unit?: string }>) {
  const { unit, chance } = props;
  const rows = inOrder(places(props.data), (r) => r?.[props.x]);
  const points = rows
    .slice(-MAX_POINTS)
    .map((r) => {
      const of = (key: string | undefined) => (key !== undefined && isNumber(r?.[key]) ? (r[key] as number) : undefined);
      const [a, b] = [of(props.low), of(props.high)];
      return { name: r ? formatPoint(r[props.x]) : STATE_LABEL.missing, actual: of(props.actual), expected: of(props.expected), ends: a !== undefined && b !== undefined ? { low: Math.min(a, b), high: Math.max(a, b) } : undefined };
    });
  const count = points.length;
  const cells = useCells(count, 1);
  const last = points.reduce((n, p, i) => (p.actual === undefined ? n : i), -1);
  const ahead = points.flatMap((p, i) => (i > last && p.expected !== undefined ? [i] : []));
  if (ahead.length === 0) {
    return (
      <Panel kind="projection" title={props.title} idPrefix={idPrefix}>
        <None node={node} text={last >= 0 ? "Nothing is expected after the last actual figure" : "Nothing to show"} />
      </Panel>
    );
  }
  // The past is what happened. What was once expected of it is not drawn over it.
  const coming = (i: number) => (i > last ? points[i] : undefined);
  const [low, high] = room(points.flatMap((p, i) => [p.actual, coming(i)?.expected, coming(i)?.ends?.low, coming(i)?.ends?.high]).filter(isNumber));
  const from = points[last]?.actual;
  const at = (i: number, v: number) => spot(i, count, v, low, high);
  // The range opens out from the last thing known. Where it has a gap, so does the shade.
  const bands: { i: number; low: number; high: number }[][] = [[]];
  points.forEach((_, i) => {
    const ends = i === last && from !== undefined ? { low: from, high: from } : coming(i)?.ends;
    if (ends) bands[bands.length - 1]!.push({ i, ...ends });
    else bands.push([]);
  });
  const ranged = ahead.some((i) => points[i]!.ends);
  const actual = points.map((p) => p.actual);
  const expected = points.map((p, i) => (i === last ? p.actual : coming(i)?.expected));
  const said = (i: number) => {
    const p = points[i]!;
    if (p.actual !== undefined) return formatNumber(p.actual, unit);
    if (p.expected === undefined || i < last) return STATE_LABEL.null;
    return `${formatNumber(p.expected, unit)} expected${p.ends ? `, ${formatNumber(p.ends.low, unit)} to ${formatNumber(p.ends.high, unit)}` : ""}`;
  };
  const now = cells.read ?? ahead[ahead.length - 1]!;
  const shown = points[now]!;
  const value = shown.actual ?? coming(now)?.expected;
  const guess = shown.actual === undefined && value !== undefined;
  const marks: Mark[] = [...alone(actual).filter((m) => m.i !== last), ...(last < 0 ? alone(expected) : [])];
  if (from !== undefined) marks.push({ i: last, value: from, kind: "now" });
  if (value !== undefined && now !== last) marks.push({ i: now, value, kind: "read" });
  const hidden = rows.length - count;
  // 0.8 and 80 are the same chance. A 1 could be either, so it is neither.
  const times = isNumber(chance) && chance > 0 && chance < 100 && chance !== 1 ? (chance < 1 ? chance * 100 : chance) : undefined;
  return (
    <Panel kind="projection" title={props.title} idPrefix={idPrefix}>
      <p className="prg-x-read">
        <strong>{value === undefined ? STATE_LABEL.null : formatNumber(value, unit)}</strong> {guess ? "expected, " : ""}
        <bdi>{shown.name}</bdi>
        {guess && shown.ends ? (
          <>
            , between <bdi>{formatNumber(shown.ends.low, unit)}</bdi> and <bdi>{formatNumber(shown.ends.high, unit)}</bdi>
          </>
        ) : null}
      </p>
      <Plot idPrefix={idPrefix} cells={cells} names={points.map((p) => p.name)} said={said} low={low} high={high} unit={unit} marks={marks}>
        {ranged ? <path className="prg-field-band" d={bands.map((b) => (b.length > 1 ? `M${b.map((p) => at(p.i, p.high)).join("L")}L${[...b].reverse().map((p) => at(p.i, p.low)).join("L")}Z` : "")).join("")} /> : null}
        <path className="prg-field-line" d={lineOf(actual, low, high)} />
        <path className="prg-field-line" data-dashed="" d={lineOf(expected, low, high)} />
      </Plot>
      <p className="prg-x-note">
        {!ranged
          ? "No range came with this forecast, so how sure it is cannot be said."
          : times !== undefined
            ? `About ${formatNumber(Number(times.toFixed(times > 99 || times < 1 ? 2 : 0)))} in 100 should fall in the shaded range, if what the forecast takes for granted holds.`
            : "The shaded range came with the forecast. How often it should hold was not given."}
      </p>
      {hidden > 0 ? <p className="prg-x-note">{`The first ${formatNumber(hidden)} are not drawn.`}</p> : null}
      <How>
        {[
          `The line is “${props.actual}”. The dotted line is “${props.expected}”, as the forecast gave it: nothing is worked out here.`,
          "A forecast takes for granted that what drove the past goes on. Its range does not cover a surprise of another kind.",
        ]}
      </How>
    </Panel>
  );
}
