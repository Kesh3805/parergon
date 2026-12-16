"use client";
/**
 * Question: is this unusual, or only the ordinary ups and downs? Data: one number for each point in time. The usual
 * range is read from how much one point differs from the next (an XmR chart), so a slow drift does not widen it.
 */
import { formatNumber, formatPoint, rowsOf, STATE_LABEL } from "../catalog/format.js";
import { alone, lineOf, MAX_POINTS, Plot, room, share, sum, To, type Mark } from "./plot.js";
import { How, isNumber, None, Panel, plural, sizeOf, tidy, useCells, type P } from "./shared.js";

/** Fewer than this and what is usual cannot be said. */
const USUAL = 20;
/** This many in a row on one side of the average are not chance. */
const RUN = 8;
const round = (v: number) => tidy(Number(v.toPrecision(3)));

export function ControlChart({ props, node, idPrefix }: P<{ title: string; data: unknown; x: string; value: string; unit?: string }>) {
  const { unit } = props;
  const points = rowsOf(props.data)
    .slice(-MAX_POINTS)
    .map((r) => ({ name: formatPoint(r[props.x]), value: isNumber(r[props.value]) ? (r[props.value] as number) : undefined }));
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
  const known = values.length >= USUAL && moves.length >= USUAL / 2;
  const middle = sum(values) / values.length;
  const reach = moves.length > 0 ? (2.66 * sum(moves)) / moves.length : 0;
  // A count or a share is never below nothing.
  const [from, to] = [values.every((v) => v >= 0) ? Math.max(0, middle - reach) : middle - reach, middle + reach];
  const out = known ? line.flatMap((v, i) => (v !== undefined && (v > to || v < from) ? [i] : [])) : [];
  let [side, length, shift, run] = [0, 0, -1, 0];
  if (known && reach > 0) {
    line.forEach((v, i) => {
      if (v === undefined) return;
      const now = Math.sign(v - middle);
      [side, length] = now !== 0 && now === side ? [side, length + 1] : [now, 1];
      if (length >= RUN) [shift, run] = [i, length];
    });
  }
  // The latest run, counted back over any gaps to where it began.
  const began = shift < 0 ? undefined : points.slice(0, shift + 1).filter((p) => p.value !== undefined).at(-run);
  const [low, high] = room(known ? [...values, from, to] : values);
  const y = (v: number) => 100 - 100 * share(v, low, high);
  const read = cells.read === undefined ? undefined : points[cells.read];
  const word = (i: number) => (out.includes(i) ? ", outside the usual range" : "");
  const is = (v: number | undefined) => (v === undefined ? STATE_LABEL.null : formatNumber(v, unit));
  const marks: Mark[] = [...alone(line).filter((m) => !out.includes(m.i)), ...out.map((i) => ({ i, value: line[i]!, kind: "out" as const }))];
  if (read?.value !== undefined && !out.includes(cells.read!)) marks.push({ i: cells.read!, value: read.value, kind: "read" });
  const hidden = sizeOf(props.data) - points.length;
  return (
    <Panel kind="control" title={props.title} idPrefix={idPrefix}>
      <p className="prg-x-read">
        {read ? (
          <>
            <strong>{is(read.value)}</strong> <bdi>{read.name}</bdi>
            {word(cells.read!)}
          </>
        ) : known && reach === 0 ? (
          <>
            <strong>{formatNumber(values[0]!, unit)}</strong> every time
          </>
        ) : known ? (
          <>
            <strong>{out.length === 0 ? `All ${values.length}` : `${out.length} of ${values.length}`}</strong> {out.length === 1 ? "is" : "are"} {out.length === 0 ? "in" : "outside"} the usual range, <To from={round(from)} to={round(to)} unit={unit} />
          </>
        ) : (
          <>
            <strong>{formatNumber(round(middle), unit)}</strong> on average so far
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
          ? `What is usual cannot be said from ${plural(values.length, "value")}. It takes ${USUAL}, without many gaps.`
          : began
            ? `${run} in a row are ${began.value! > middle ? "above" : "below"} the average, from ${began.name}. Something may have changed.`
                        : reach === 0
              ? "Any change at all would be unusual."
              : "The usual range is what it has been, not what it should be."}
      </p>
      {hidden > 0 ? <p className="prg-x-note">{`The first ${formatNumber(hidden)} are not drawn.`}</p> : null}
      <How>
        {[
          known ? <>The usual range is the average, <bdi>{formatNumber(round(middle), unit)}</bdi>, give or take 2.66 times the average change from one point to the next, <bdi>{formatNumber(round(reach / 2.66), unit)}</bdi>.</> : `The average of ${plural(values.length, "value")} from “${props.value}”.`,
          known ? "With nothing changed, about 3 in 1,000 fall outside by chance." : null,
          `${RUN} or more in a row on one side of the average are pointed out. A slow, steady rise does that too, and so does a pattern that repeats.`,
        ]}
      </How>
    </Panel>
  );
}
