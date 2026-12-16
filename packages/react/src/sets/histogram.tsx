"use client";
/** Question: where do most of these lie, and is anything far out? Data: one number in each of many rows. */
import { useMemo } from "react";
import { formatNumber, rowsOf } from "../catalog/format.js";
import { axisNumber, beside, part, To } from "./plot.js";
import { fine, How, isNumber, LeftOut, None, Panel, percent, plural, sizeOf, Tag, tidy, useCells, vars, type P } from "./shared.js";

/** With fewer than this, a few more values could turn the shape round. */
const ENOUGH = 20;
const MAX_BARS = 16;

/** The round step nearest to what is wanted, so there are neither too few bars nor too many. */
function nearStep(span: number, count: number): number {
  const raw = span / count;
  const size = 10 ** Math.floor(Math.log10(raw));
  return tidy((raw / size > 7 ? 10 : raw / size > 3.2 ? 5 : raw / size > 1.4 ? 2 : 1) * size);
}

interface Bar {
  readonly from: number;
  readonly to: number;
  count: number;
}

/**
 * Bars on round edges. One value far out would press all the rest into one bar, so what lies more than three
 * times the middle half beyond it is gathered in the bar at the end.
 */
export function barsOf(values: readonly number[]): { readonly bars: readonly Bar[]; readonly whole: boolean } {
  const [lowest, highest] = [values[0]!, values[values.length - 1]!];
  const [from, to] = [part(values, 0.25), part(values, 0.75)];
  const reach = 3 * (to - from);
  const [least, most] = reach > 0 ? [Math.max(lowest, from - reach), Math.min(highest, to + reach)] : [lowest, highest];
  const whole = values.every(Number.isInteger);
  const wanted = nearStep(most - least || Math.abs(most) || 1, Math.min(MAX_BARS, Math.max(5, Math.ceil(2.6 * Math.cbrt(values.length)))));
  const step = whole ? Math.max(1, wanted) : wanted;
  const start = Math.floor(tidy(least / step));
  const count = Math.min(MAX_BARS * 2, Math.floor(tidy(most / step)) - start + 1);
  const bars: Bar[] = Array.from({ length: count }, (_, i) => ({ from: tidy((start + i) * step), to: tidy((start + i + 1) * step), count: 0 }));
  for (const v of values) bars[Math.min(count - 1, Math.max(0, Math.floor(tidy(v / step)) - start))]!.count++;
  return { bars, whole: whole && step === 1 };
}

export function Histogram({ props, node, idPrefix }: P<{ title: string; data: unknown; value: string; unit?: string }>) {
  const { unit } = props;
  // Sorted once, and not again each time the pointer moves.
  const { values, bars, whole } = useMemo(() => {
    const values = rowsOf(props.data)
      .map((r) => r[props.value])
      .filter(isNumber)
      .sort((a, b) => a - b);
    return { values, ...(values.length > 0 ? barsOf(values) : { bars: [], whole: false }) };
  }, [props.data, props.value]);
  const n = values.length;
  const { read, group, cell } = useCells(bars.length, 1);
  if (n === 0) {
    return (
      <Panel kind="hist" title={props.title} idPrefix={idPrefix}>
        <None node={node} />
      </Panel>
    );
  }
  // One bar has no shape. The sentence says all of it.
  if (values[0] === values[n - 1]) {
    return (
      <Panel kind="hist" title={props.title} idPrefix={idPrefix}>
        <p className="prg-x-read">
          <strong>{fine(values[0]!, unit)}</strong> {n === 1 ? "is the only value" : `is the same for all ${formatNumber(n)}`}
        </p>
        <LeftOut count={sizeOf(props.data) - n} />
      </Panel>
    );
  }
  const last = bars.length - 1;
  const [below, above] = [values[0]! < bars[0]!.from, values[n - 1]! >= bars[last]!.to];
  const far = (i: number) => (i === 0 && below ? "below" : i === last && above ? "above" : undefined);
  const step = tidy(bars[0]!.to - bars[0]!.from);
  const told = (v: number, of = unit) => fine(v, of, step);
  const says = (i: number) => {
    const b = bars[i]!;
    if (far(i) === "below") return `below ${told(b.to)}`;
    if (far(i) === "above") return `${told(b.from)} or more`;
    return whole ? `at ${told(b.from)}` : `from ${told(b.from, beside(unit))} to under ${told(b.to)}`;
  };
  const [from, middle, to] = [part(values, 0.25), part(values, 0.5), part(values, 0.75)];
  const tallest = Math.max(...bars.map((b) => b.count));
  // Every edge has room for its figure only when there are few of them, and those kept are the round ones.
  const most = Math.max(Math.abs(bars[0]!.from), Math.abs(bars[last]!.from));
  const edges = bars.map((b) => axisNumber(b.from, unit, most, step));
  const every = [1, 2, 5, 10].find((e) => bars.length / e <= (edges.some((e) => e.length > 4) ? 5 : 8)) ?? 10;
  const named = (i: number) => far(i) === "above" || (far(i) !== "below" && Math.round(bars[i]!.from / step) % every === 0 && !(above && every > 1 && last - i < every / 2 + 0.5));
  return (
    <Panel kind="hist" title={props.title} idPrefix={idPrefix} aside={<Tag>{plural(n, "value")}</Tag>}>
      <p className="prg-x-read">
        {read !== undefined ? (
          <>
            <strong>{plural(bars[read]!.count, "value")}</strong> <bdi>{says(read)}</bdi>, {percent(bars[read]!.count, n)}
          </>
        ) : from === to ? (
          <>
            <strong>{told(middle)}</strong> is where at least half of them are
          </>
        ) : (
          <>
            <strong>
              <To from={from} to={to} unit={unit} like={step} />
            </strong>{" "}
            holds the middle half, around <bdi>{told(middle)}</bdi>
          </>
        )}
      </p>
      <div {...group} className="prg-hist-bars" aria-labelledby={`${idPrefix}-h`}>
        {bars.map((b, i) => (
          <button key={b.from} {...cell(i)} aria-label={`${says(i)}: ${b.count}`} data-far={far(i)} data-half={(b.to > from && b.from <= to) || undefined} data-none={b.count === 0 || undefined} style={vars({ "--prg-share": b.count / tallest, "--prg-i": i })}>
            <i />
          </button>
        ))}
      </div>
      <div className="prg-hist-edges" aria-hidden="true">
        {bars.map((b, i) => (
          <span key={b.from} data-mid={whole || undefined}>
            {named(i) ? <bdi>{`${edges[i]}${far(i) === "above" ? "+" : ""}`}</bdi> : null}
          </span>
        ))}
      </div>
      {n < ENOUGH ? <p className="prg-x-note">{`With only ${plural(n, "value")}, a few more could change the shape.`}</p> : null}
      <LeftOut count={sizeOf(props.data) - n} />
      <How>
        {[
          `${plural(n, "value")} from “${props.value}”. Each bar counts those in a range of ${told(step)}.`,
          "The middle half runs from the 25th percentile to the 75th: a quarter of the values lie below it, and a quarter above.",
          above || below ? "Whatever lies more than three times that width beyond it is gathered in the bar at the end, so one far value does not flatten the others." : null,
        ]}
      </How>
    </Panel>
  );
}
