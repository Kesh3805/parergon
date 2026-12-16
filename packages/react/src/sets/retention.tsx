"use client";
/** Question: do people stay, and is it getting better? Data: a row for each group and period, with how many were there. */
import { formatNumber, formatPoint, STATE_LABEL } from "../catalog/format.js";
import { sum } from "./plot.js";
import { How, inOrder, isName, isNumber, LeftOut, None, Panel, percent, places, plural, useCells, vars, type P } from "./shared.js";

const MAX_COHORTS = 12;
const MAX_AGES = 13;
/** Rounded for a small square, and never some into none nor nearly all into all. */
const short = (people: number, began: number) => {
  const whole = Math.round((100 * people) / began);
  return whole === 0 && people > 0 ? "<1" : whole === 100 && people < began ? "99" : String(whole);
};

export function Retention({ props, node, idPrefix }: P<{ title: string; data: unknown; cohort: string; age: string; people: string; every?: "day" | "week" | "month" }>) {
  const every = props.every ?? "month";
  const held = new Map<string, { readonly from: unknown; readonly at: Map<number, number | undefined> }>();
  // A row that says neither who nor when could belong anywhere.
  let [lost, split] = [0, false];
  for (const r of places(props.data)) {
    const [name, age, people] = [r?.[props.cohort], r?.[props.age], r?.[props.people]];
    if (!isName(name) || !isNumber(age) || age < 0) {
      lost++;
      continue;
    }
    const { at } = held.get(formatPoint(name)) ?? held.set(formatPoint(name), { from: name, at: new Map() }).get(formatPoint(name))!;
    split ||= at.has(age);
    // A count made of several is not known when one of them is not.
    at.set(age, isNumber(people) && people >= 0 && (!at.has(age) || at.get(age) !== undefined) ? (at.get(age) ?? 0) + people : undefined);
  }
  // A share needs the number a group began with.
  const all = inOrder([...held], ([, c]) => c.from).flatMap(([name, { at }]) => ((at.get(0) ?? 0) > 0 ? [{ name, at, began: at.get(0)! }] : []));
  const shown = all.slice(-MAX_COHORTS);
  const reached = [...new Set(shown.flatMap((c) => [...c.at.keys()]))].filter((a) => a > 0).sort((a, b) => a - b);
  const ages = reached.slice(0, MAX_AGES);
  const cells = shown.flatMap((c) => ages.map((age) => ({ c, age, people: c.at.get(age) })));
  const { read, group, cell } = useCells(cells.length, ages.length);
  const unsure = split && lost > 0;
  if (unsure || cells.every((c) => c.people === undefined)) {
    return (
      <Panel kind="retention" title={props.title} idPrefix={idPrefix}>
        <None node={node} text={unsure ? `${plural(lost, "row")} cannot be read, and each count here is added up from several, so no share can be said` : held.size > 0 ? "It needs how many each group began with, and a count after that" : "Nothing to show"} />
      </Panel>
    );
  }
  // Everyone who has been here that long, counted together: a small group weighs less than a large one.
  const together = ages.map((age) => {
    const there = shown.filter((c) => c.at.get(age) !== undefined);
    return { age, people: sum(there.map((c) => c.at.get(age)!)), began: sum(there.map((c) => c.began)) };
  });
  const after = (age: number) => `after ${plural(age, every)}`;
  const first = together.find((t) => t.began > 0)!;
  const at = read === undefined ? undefined : cells[read];
  const word = `${every.charAt(0).toUpperCase()}${every.slice(1)}`;
  return (
    <Panel kind="retention" title={props.title} idPrefix={idPrefix}>
      <p className="prg-x-read">
        {!at ? (
          <>
            <strong>{percent(first.people, first.began)}</strong> are still there {after(first.age)}
          </>
        ) : at.people === undefined ? (
          <>
            <strong>{STATE_LABEL.null}</strong> {at.c.name}, {after(at.age)}
          </>
        ) : (
          <>
            <strong>{percent(at.people, at.c.began)}</strong> {at.c.name}, {after(at.age)}: <bdi>{`${formatNumber(at.people)} of ${formatNumber(at.c.began)}`}</bdi>
          </>
        )}
      </p>
      <div {...group} className="prg-keep" aria-labelledby={`${idPrefix}-h`} style={vars({ "--prg-columns": ages.length })} data-many={ages.length > 7 || undefined}>
        <div className="prg-keep-row prg-keep-ages" aria-hidden="true">
          <span>{word}</span>
          {ages.map((a) => (
            <span key={a}>{a}</span>
          ))}
        </div>
        {shown.map((c, row) => (
          <div key={c.name} className="prg-keep-row">
            <span className="prg-keep-name" aria-hidden="true">
              <span>{c.name}</span> <small>{formatNumber(c.began, undefined, c.began >= 10000)}</small>
            </span>
            {ages.map((age, col) => {
              const people = c.at.get(age);
              return (
                <button key={age} {...cell(row * ages.length + col)} aria-label={`${c.name}, ${after(age)}: ${people === undefined ? STATE_LABEL.null : `${short(people, c.began)}%`}`} data-empty={people === undefined || undefined} style={vars({ "--prg-share": people === undefined ? 0 : Math.min(1, people / c.began), "--prg-i": row + col })}>
                  {people === undefined ? null : <span>{short(people, c.began)}</span>}
                </button>
              );
            })}
          </div>
        ))}
        {shown.length > 1 ? (
          <div className="prg-keep-row prg-keep-all">
            <span className="prg-keep-name">Together</span>
            {together.map((t) => (
              <span key={t.age}>
                <span className="prg-sr">{`${after(t.age)}: `}</span>
                {t.began > 0 ? short(t.people, t.began) : null}
                <span className="prg-sr">{t.began > 0 ? "% " : `${STATE_LABEL.null} `}</span>
              </span>
            ))}
          </div>
        ) : null}
      </div>
      <p className="prg-x-note">{`Percent still there, by ${every}.${cells.some((c) => c.people === undefined) ? " A dashed place has no count." : ""}`}</p>
      {all.length > shown.length ? <p className="prg-x-note">{`${plural(all.length - shown.length, "earlier group")} not shown.`}</p> : null}
      {reached.length > ages.length ? <p className="prg-x-note">{`${plural(reached.length - ages.length, `later ${every}`)} not shown.`}</p> : null}
      <LeftOut count={lost} what="has no group or no age" />
      {held.size > all.length ? <p className="prg-x-note">{`${plural(held.size - all.length, "group")} without a count for the start, so not shown.`}</p> : null}
      <How>
        {[
          `Each percentage is how many were there that ${every}, out of how many the group began with.`,
          "Together adds up the people before it divides, so a large group counts for more than a small one.",
          "The later columns have only the groups that have been here that long, so the last row is not one group over time.",
        ]}
      </How>
    </Panel>
  );
}
