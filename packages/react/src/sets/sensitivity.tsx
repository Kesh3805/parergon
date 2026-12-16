"use client";
/** Question: which guess should we check first? Data: rows with an assumption and the result at its two ends. */
import { formatNumber, formatPoint, rowsOf, stateOf, STATE_LABEL } from "../catalog/format.js";
import { share, To } from "./plot.js";
import { How, isNumber, LeftOut, LONG, None, Panel, plural, sizeOf, Tag, useCells, vars, type P } from "./shared.js";

const MAX_ROWS = 10;

export function Sensitivity({ props, node, idPrefix }: P<{ title: string; data: unknown; name: string; low: string; high: string; base?: number | null; unit?: string }>) {
  const { unit, base } = props;
  const all = rowsOf(props.data)
    .flatMap((r) => {
      const [a, b] = [r[props.low], r[props.high]];
      return isNumber(a) && isNumber(b) ? [{ name: formatPoint(r[props.name]), from: Math.min(a, b), to: Math.max(a, b) }] : [];
    })
    .sort((a, b) => b.to - b.from - (a.to - a.from));
  const shown = all.slice(0, MAX_ROWS);
  const { read, group, cell } = useCells(shown.length, 1);
  if (shown.length === 0 || !isNumber(base)) {
    const state = stateOf(node, "/base");
    return (
      <Panel kind="tornado" title={props.title} idPrefix={idPrefix}>
        {shown.length === 0 ? <None node={node} /> : <p className="prg-value-state">{`The result today: ${state === "present" ? STATE_LABEL.null : STATE_LABEL[state]}`}</p>}
      </Panel>
    );
  }
  const [low, high] = [Math.min(base, ...shown.map((x) => x.from)), Math.max(base, ...shown.map((x) => x.to))];
  const at = shown[read ?? 0]!;
  const span = (x: typeof at) => x.to - x.from;
  // Two that are as far apart as each other matter as much.
  const tied = all.filter((x) => span(all[0]!) - span(x) <= 1e-9 * span(all[0]!));
  const above = shown.some((x) => x.name.length > LONG) || undefined;
  return (
    <Panel kind="tornado" title={props.title} idPrefix={idPrefix} aside={<Tag>{`${formatNumber(base, unit)} today`}</Tag>}>
      <p className="prg-x-read">
        {read === undefined && tied.length > 1 ? (
          <>
            <strong>{tied.length === 2 ? tied.map((x) => x.name).join(" and ") : tied.length === all.length ? `All ${tied.length}` : `${tied.length} of ${all.length}`}</strong> matter {tied.length === all.length ? "as much as each other" : "most, and equally"}
          </>
        ) : (
          <>
            <strong>{at.name}</strong> {read === undefined && shown.length > 1 ? "matters most: from " : "takes it from "}
            <To from={at.from} to={at.to} unit={unit} />
          </>
        )}
      </p>
      <div {...group} className="prg-tor-rows" data-above={above} aria-labelledby={`${idPrefix}-h`} style={vars({ "--prg-on": share(base, low, high) })}>
        {shown.map((x, i) => {
          const bar = (a: number, b: number) => vars({ "--prg-a": share(a, low, high), "--prg-b": share(b, low, high), "--prg-i": i });
          return (
            <button key={`${i} ${x.name}`} {...cell(i)} aria-label={`${x.name}: from ${formatNumber(x.from, unit)} to ${formatNumber(x.to, unit)}`}>
              <span className="prg-tor-name">{x.name}</span>
              <span className="prg-tor-track">
                {x.from < base ? <i data-less="" style={bar(x.from, Math.min(base, x.to))} /> : null}
                {x.to > base ? <i style={bar(Math.max(base, x.from), x.to)} /> : null}
              </span>
            </button>
          );
        })}
      </div>
      <p className="prg-tor-ends" data-above={above} aria-hidden="true">
        <bdi>{formatNumber(low, unit)}</bdi>
        <bdi>{formatNumber(high, unit)}</bdi>
      </p>
      <p className="prg-x-note">Each is moved alone, with the others as they are, so the bars cannot be added up.</p>
      {all.length > shown.length ? <p className="prg-x-note">{`${plural(all.length - shown.length, "smaller one")} not shown.`}</p> : null}
      <LeftOut count={sizeOf(props.data) - all.length} what="has not got both values" />
      <How>
        {[
          `The two results for each come from “${props.low}” and “${props.high}”. They are sorted by how far apart those are.`,
          "Nothing here says how likely either end is.",
          "Two that move at once can do more, or less, than their bars together.",
        ]}
      </How>
    </Panel>
  );
}
