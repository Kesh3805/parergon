"use client";
/** Question: did the change work, or was it luck? Data: a row for each version, the one to beat first. */
import { formatNumber, formatPoint } from "../catalog/format.js";
import { share } from "./plot.js";
import { exact, How, isNumber, LeftOut, None, Panel, percent, places, plural, tidy, vars, type P } from "./shared.js";

/** With fewer than this who did, or who did not, a share is still mostly luck. */
const EVENTS = 10;
const MAX_VARIANTS = 5;
/** How wide to look for 95% in all, by how many are compared with the first: more tries are more chances to be fooled. */
const WIDTH = [1.96, 1.96, 2.2414, 2.394, 2.4977];

/** Wilson's interval for one share. It holds for small ones too, and never leaves 0 to 1. */
export function likely(did: number, of: number, z: number): readonly [low: number, high: number] {
  const p = did / of;
  const whole = 1 + z ** 2 / of;
  const middle = (p + z ** 2 / (2 * of)) / whole;
  const reach = (z * Math.sqrt((p * (1 - p)) / of + z ** 2 / (4 * of ** 2))) / whole;
  return [middle - reach, middle + reach];
}

/** Newcombe's interval for how far apart two shares are. */
export function gapOfShares(a: readonly [did: number, of: number], b: readonly [did: number, of: number], z: number): readonly [low: number, high: number] {
  const [p, q] = [a[0] / a[1], b[0] / b[1]];
  const [[a0, a1], [b0, b1]] = [likely(a[0], a[1], z), likely(b[0], b[1], z)];
  return [q - p - Math.sqrt((q - b0) ** 2 + (a1 - p) ** 2), q - p + Math.sqrt((b1 - q) ** 2 + (p - a0) ** 2)];
}

type Says = "early" | "better" | "worse" | "unclear";
const SAYS: Record<Says, string> = { early: "Too early", better: "Better", worse: "Worse", unclear: "Not clear" };

export function Experiment({ props, node, idPrefix }: P<{ title: string; data: unknown; name: string; people: string; did: string; aim?: "higher" | "lower" }>) {
  const rows = places(props.data);
  const sides = rows.flatMap((r) => {
    const [of, did] = [r?.[props.people], r?.[props.did]];
    return r && isNumber(of) && isNumber(did) && of > 0 && did >= 0 && did <= of ? [{ row: r, name: formatPoint(r[props.name]), of, did, rate: did / of }] : [];
  });
  const first = sides[0];
  // Everything is measured against the first row, so another may not stand in for it in silence.
  if (!first || first.row !== rows[0] || sides.length < 2) {
    return (
      <Panel kind="test" title={props.title} idPrefix={idPrefix}>
        <None node={node} text={rows.length === 0 ? "Nothing to show" : sides.length > 1 ? "The version the others are measured against has no count that can be used" : "It needs two versions, each with how many saw it and how many of them did it"} />
      </Panel>
    );
  }
  const others = sides.slice(1, MAX_VARIANTS);
  const z = WIDTH[others.length]!;
  const up = props.aim !== "lower";
  const results = others.map((b) => {
    const [from, to] = gapOfShares([first.did, first.of], [b.did, b.of], z);
    const early = [first, b].some((x) => Math.min(x.did, x.of - x.did) < EVENTS);
    const says: Says = early ? "early" : from > 0 ? (up ? "better" : "worse") : to < 0 ? (up ? "worse" : "better") : "unclear";
    return { ...b, gap: b.rate - first.rate, from, to, says };
  });
  // To a place that tells the ends of the range apart, and that never rounds one onto the line it did not touch.
  const ends = results.flatMap((r) => [r.from, r.to]);
  const digits = [1, 2, 3, 4].find((d) => (d > 1 || ends.some((e) => Math.abs(e) >= 0.005)) && ends.every((e) => e === 0 || Number((100 * e).toFixed(d)) !== 0)) ?? 4;
  // Adding nothing turns a minus nothing into nothing.
  const points = (v: number) => exact(tidy(Number((100 * v).toFixed(digits))) + 0, undefined, digits);
  // A little room at the ends, for the dot.
  const reach = 1.06 * Math.max(...results.flatMap((r) => [Math.abs(r.from), Math.abs(r.to)]));
  const best = results.filter((r) => r.says === "better").sort((a, b) => (up ? b.gap - a.gap : a.gap - b.gap))[0];
  // Two that are said to differ are shown to.
  const apart = [1, 2, 3, 4, 5].find((d) => results.every((r) => r.says === "unclear" || r.says === "early" || (100 * r.rate).toFixed(d) !== (100 * first.rate).toFixed(d))) ?? 5;
  const rate = (x: { readonly did: number; readonly of: number }) => (apart === 1 ? percent(x.did, x.of) : exact(Number(((100 * x.did) / x.of).toFixed(apart)), "%", apart));
  const all = (says: Says) => results.every((r) => r.says === says);
  return (
    <Panel kind="test" title={props.title} idPrefix={idPrefix}>
      <p className="prg-x-read">
        {best ? (
          <>
            <strong>{best.name}</strong> did better: <bdi>{rate(best)}</bdi> against <bdi>{rate(first)}</bdi>
          </>
        ) : all("worse") ? (
          <>
            <strong>{first.name}</strong> did better, at <bdi>{rate(first)}</bdi>
          </>
        ) : all("early") ? (
          <>
            <strong>Too early to say</strong> too few have done it, or not done it
          </>
        ) : (
          <>
            <strong>No clear winner</strong> a gap this size could be luck
          </>
        )}
      </p>
      <ul className="prg-test-rows">
        <li>
          <span className="prg-test-name">{first.name}</span>
          <strong>{rate(first)}</strong>
          <bdi className="prg-test-of">{`${formatNumber(first.did)} of ${formatNumber(first.of)}`}</bdi>
        </li>
        {results.map((r, i) => (
          <li key={`${i} ${r.name}`}>
            <span className="prg-test-name">
              {r.name}{" "}
              <span className="prg-test-says" data-says={r.says}>
                {SAYS[r.says]}
              </span>
            </span>
            <strong>{rate(r)}</strong>
            <bdi className="prg-test-of">{`${formatNumber(r.did)} of ${formatNumber(r.of)}`}</bdi>
            <span className="prg-test-track" aria-hidden="true" data-says={r.says} style={vars({ "--prg-a": share(r.from, -reach, reach), "--prg-b": share(r.to, -reach, reach), "--prg-on": share(r.gap, -reach, reach), "--prg-i": i })}>
              <i />
              <b />
            </span>
            <span className="prg-test-gap">
              <bdi>{`${r.gap > 0 && points(r.gap) !== "0" ? "+" : ""}${points(r.gap)} points`}</bdi>, likely <bdi>{points(r.from)}</bdi> to <bdi>{points(r.to)}</bdi>
            </span>
          </li>
        ))}
      </ul>
      <p className="prg-x-note">{`The line in the middle is no difference from ${first.name}. Ranges made this way ${results.length > 1 ? "all " : ""}hold the true gap 95 times in 100, if the test ran as long as planned.`}</p>
      {sides.length - 1 > others.length ? <p className="prg-x-note">{`${plural(sides.length - 1 - others.length, "more version")} not compared.`}</p> : null}
      <LeftOut count={rows.length - sides.length} what="has no count that can be used" />
      <How>
        {[
          "Each percentage is how many did it, out of how many saw it.",
          `The ranges are 95% Newcombe intervals for the gap${results.length > 1 ? `, made wider because ${results.length} are compared with ${first.name}` : ""}.`,
          `It is called better or worse only when the whole range is on one side of no difference, and too early while fewer than ${EVENTS} did it, or did not.`,
          "Looking every day and stopping at the first good one makes luck look like a winner.",
        ]}
      </How>
    </Panel>
  );
}
