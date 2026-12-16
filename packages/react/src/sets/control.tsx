"use client";
/**
 * Question: is this unusual, or only the ordinary ups and downs? Data: one number for each point in time. The usual
 * range is read from how much one point differs from the next (an XmR chart), so a slow drift does not widen it.
 */
import { formatNumber, formatPoint, STATE_LABEL } from "../catalog/format.js";
import { alone, lineOf, MAX_POINTS, Plot, room, share, sum, To, type Mark } from "./plot.js";
import { fine, How, inOrder, isNumber, None, Panel, places, plural, tidy, useCells, type P } from "./shared.js";

/** Fewer than this and what is usual cannot be said. */
const USUAL = 20;
/**
 * How many in a row on one side of the average are worth pointing out. Eight is the usual rule, but the more points
 * there are, the more often chance makes eight: this many come up by chance in about one chart in twenty.
 */
const runOf = (count: number) => Math.max(8, Math.ceil(Math.log2(20 * count)));

export function ControlChart({ props, node, idPrefix }: P<{ title: string; data: unknown; x: string; value: string; unit?: string }>) {
  const { unit } = props;
  const rows = inOrder(places(props.data), (r) => r?.[props.x]);
  const points = rows
    .slice(-MAX_POINTS)
    .map((r) => ({ name: r ? formatPoint(r[props.x]) : STATE_LABEL.missing, value: isNumber(r?.[props.value]) ? (r[props.value] as number) : undefined }));
  const line = points.map((p) => p.value);
  const values = line.filter(isNumber);
  const cells = useCells(points.length, 1);
  if (values.length === 0) {
    return (
      <Panel kind="control" title={props.title} idPrefix={idPrefix}>
        <None node={node} />
      </Panel>
    );
  }
  const moves = line.flatMap((v, i) => (v !== undefined && line[i - 1] !== undefined ? [Math.abs(v - line[i - 1]!)] : []));
  const same = values.every((v) => v === values[0]);
  const middle = same ? values[0]! : sum(values) / values.length;
  const reach = moves.length > 0 ? (2.66 * sum(moves)) / moves.length : 0;
  const enough = values.length >= USUAL && moves.length >= USUAL / 2;
  // Values that change only across a gap say nothing of how much they change from one to the next.
  const known = enough && (same || reach > 0);
  // A count or a share is never below nothing, and a share never above the whole.
  const all = unit === "%" ? 100 : unit === "ratio" ? 1 : Infinity;
  const [from, to] = [values.every((v) => v >= 0) ? Math.max(0, middle - reach) : middle - reach, values.every((v) => v <= all) ? Math.min(all, middle + reach) : middle + reach];
  const dust = 1e-9 * Math.abs(middle);
  const out = known && !same ? line.flatMap((v, i) => (v !== undefined && (v > to + dust || v < from - dust) ? [i] : [])) : [];
  // To a place that a tenth of the range can be seen in, and the average to the same.
  const place = 10 ** (Math.floor(Math.log10(reach || Math.abs(middle) || 1)) - 2);
  const round = (v: number) => tidy(Math.round(v / place) * place);
  const said = (v: number) => fine(v, unit, reach || v);
  const RUN = runOf(values.length);
  let [side, length, shift, run] = [0, 0, -1, 0];
  if (known && !same) {
    line.forEach((v, i) => {
      if (v === undefined) return;
      const now = Math.sign(v - middle);
      [side, length] = now !== 0 && now === side ? [side, length + 1] : [now, 1];
      if (length >= RUN) [shift, run] = [i, length];
    });
  }
  // The latest run, counted back over any gaps to where it began.
  const began = shift < 0 ? undefined : points.slice(0, shift + 1).filter((p) => p.value !== undefined).at(-run);
  const [low, high] = room(known && !same ? [...values, from, to] : values);
  const y = (v: number) => 100 - 100 * share(v, low, high);
  const read = cells.read === undefined ? undefined : points[cells.read];
  const word = (i: number) => (out.includes(i) ? ", outside the usual range" : "");
  const is = (v: number | undefined) => (v === undefined ? STATE_LABEL.null : said(v));
  const marks: Mark[] = [...alone(line).filter((m) => !out.includes(m.i)), ...out.map((i) => ({ i, value: line[i]!, kind: "out" as const }))];
  if (read?.value !== undefined && !out.includes(cells.read!)) marks.push({ i: cells.read!, value: read.value, kind: "read" });
  const hidden = rows.length - points.length;
  return (
    <Panel kind="control" title={props.title} idPrefix={idPrefix}>
      <p className="prg-x-read">
        {read ? (
          <>
            <strong>{is(read.value)}</strong> <bdi>{read.name}</bdi>
            {word(cells.read!)}
          </>
        ) : known && same ? (
          <>
            <strong>{said(values[0]!)}</strong> every time
          </>
        ) : known ? (
          <>
            <strong>{out.length === 0 ? `All ${values.length}` : `${out.length} of ${values.length}`}</strong> {out.length === 1 ? "is" : "are"} {out.length === 0 ? "in" : "outside"} the usual range, <To from={round(from)} to={round(to)} unit={unit} like={reach} />
          </>
        ) : (
          <>
            <strong>{said(round(middle))}</strong> on average so far
          </>
        )}
      </p>
      <Plot idPrefix={idPrefix} cells={cells} names={points.map((p) => p.name)} said={(i) => `${is(line[i])}${word(i)}`} low={low} high={high} unit={unit} marks={marks}>
        {known ? (
          <>
            <rect className="prg-field-band" x="0" width="100" y={y(to)} height={Math.max(0, y(from) - y(to))} />
            <path className="prg-field-middle" d={`M0 ${y(middle)}H100`} />
          </>
        ) : null}
        <path className="prg-field-line" d={lineOf(line, low, high)} />
      </Plot>
      <p className="prg-x-note">
        {!known
          ? enough
            ? "What is usual cannot be said: the values change only where one is missing."
            : `What is usual cannot be said from ${plural(values.length, "value")}. It takes ${USUAL}, without many gaps.`
          : began
            ? `${run} in a row are ${began.value! > middle ? "above" : "below"} the average, from ${began.name}. Something may have changed.`
            : same
              ? "Any change at all would be unusual."
              : "The usual range is what it has been, not what it should be."}
      </p>
      {hidden > 0 ? <p className="prg-x-note">{`The first ${formatNumber(hidden)} are not drawn.`}</p> : null}
      <How>
        {[
          known ? <>The usual range is the average, <bdi>{said(round(middle))}</bdi>, give or take 2.66 times the average change from one point to the next, <bdi>{said(round(reach / 2.66))}</bdi>.</> : `The average of ${plural(values.length, "value")} from “${props.value}”.`,
          known ? "With nothing changed, about 3 in 1,000 fall outside by chance." : null,
          `${RUN} or more in a row on one side of the average are pointed out. With this many points, chance alone does that in about one chart in twenty. A slow, steady rise does that too, and so does a pattern that repeats.`,
        ]}
      </How>
    </Panel>
  );
}
