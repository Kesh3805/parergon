"use client";
/** Question: what should we fix first? Data: rows with a cause and how much of it there is. */
import { formatNumber, formatPoint } from "../catalog/format.js";
import { sum } from "./plot.js";
import { How, isName, isNumber, LeftOut, LONG, None, Panel, percent, places, plural, Tag, tidy, vars, type P } from "./shared.js";

const MOST = 80;
const MAX_ROWS = 10;

export function Pareto({ props, node, idPrefix }: P<{ title: string; data: unknown; name: string; value: string; unit?: string }>) {
  const { unit } = props;
  const held = new Map<string, number>();
  let [used, gone, under] = [0, 0, 0];
  for (const r of places(props.data)) {
    const [name, v] = [r?.[props.name], r?.[props.value]];
    if (!isNumber(v)) {
      gone++;
      continue;
    }
    if (v < 0) {
      under++;
      continue;
    }
    used++;
    // What has no name still happened, and belongs in the total.
    const of = isName(name) ? formatPoint(name) : "No name";
    held.set(of, tidy((held.get(of) ?? 0) + v));
  }
  const all = [...held]
    .map(([name, value]) => ({ name, value }))
    .filter((x) => x.value > 0)
    .sort((a, b) => b.value - a.value);
  const whole = sum(all.map((x) => x.value));
  let so = 0;
  const rows = all.map((x) => ({ ...x, before: so, so: (so = tidy(so + x.value)) }));
  const few = rows.findIndex((x) => (100 * x.so) / whole >= MOST) + 1;
  // Nearly all of them is not a few, and saying so would send someone to fix everything first.
  // Without one of them there is no whole to be a share of: the one that is missing may be the largest.
  const partial = gone > 0;
  const even = !partial && rows.length > 2 && few > rows.length * 0.7;
  const shown = rows.slice(0, rows.length === MAX_ROWS + 1 ? MAX_ROWS + 1 : MAX_ROWS);
  const rest = rows.slice(shown.length);
  return (
    <Panel kind="pareto" title={props.title} idPrefix={idPrefix} aside={whole > 0 && !partial && under === 0 ? <Tag>{`${formatNumber(whole, unit)} in all`}</Tag> : null}>
      {whole <= 0 ? (
        <None node={node} />
      ) : (
        <p className="prg-x-read">
          {partial ? (
            <>
              <strong>{rows[0]!.name}</strong> is {rows[1]?.value === rows[0]!.value ? "among the largest" : "the largest"} of those with a value
            </>
          ) : even ? (
            <>
              <strong>No few stand out</strong> it takes {few} of {rows.length} to reach <bdi>{percent(rows[few - 1]!.so, whole)}</bdi>
            </>
          ) : (
            <>
              <strong>{few === 1 ? rows[0]!.name : few === rows.length ? `All ${few}` : `${few} of ${rows.length}`}</strong> {few === 1 ? "makes" : "make"} up <bdi>{percent(rows[few - 1]!.so, whole)}</bdi>{under > 0 ? " of what is above zero" : ""}
            </>
          )}
        </p>
      )}
      <ol className="prg-pareto-rows">
        {shown.map((x, i) => (
          <li key={x.name} data-few={(!partial && !even && i < few) || undefined}>
            <span className="prg-pareto-name" data-long={x.name.length > LONG || undefined}>
              {x.name}
            </span>
            <strong>{formatNumber(x.value, unit)}</strong>
            {partial ? null : (
              <span className="prg-pareto-so">
                <span className="prg-sr">, so far </span>
                <bdi>{percent(x.so, whole)}</bdi>
              </span>
            )}
            <span className="prg-pareto-track" aria-hidden="true">
              {/* Each starts where the one before it ended, so together they climb to the whole. */}
              <i style={vars({ "--prg-a": x.before / whole, "--prg-b": x.so / whole, "--prg-i": i })} />
            </span>
          </li>
        ))}
      </ol>
      {rest.length > 0 ? <p className="prg-x-note">{`${rest.length} smaller ones add the last ${formatNumber(sum(rest.map((x) => x.value)), unit)}.`}</p> : null}
      {shown.length > 1 && whole > 0 && !partial ? <p className="prg-x-note">Each percentage includes the ones above it.</p> : null}
      {partial && whole > 0 ? <p className="prg-x-note">{`${plural(gone, "row")} ${gone === 1 ? "has" : "have"} no value, so how much of the whole each makes up cannot be said.`}</p> : null}
      <LeftOut count={under} what="is below zero" />
      <How>
        {[
          `${plural(used, "row")}, added up by “${props.name}” and sorted from the largest. Each bar begins where the one above it ends.`,
          partial ? null : `The few are the fewest that reach ${MOST}% of the total.`,
          "The total is of what is listed here. A cause that nobody recorded is not in it.",
        ]}
      </How>
    </Panel>
  );
}
