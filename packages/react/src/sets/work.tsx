"use client";
/**
 * Figures worked out from the host's. A pipe can total a list and cannot take one figure from another, nor total
 * each team by itself; a model asked for either could only write a number of its own. These do the sum and show it.
 */
import { Fragment } from "react";
import { Figure } from "../catalog/figure.js";
import { formatDate, formatNumber, isCurrency, formatPoint, rowsOf, stateOf, STATE_LABEL } from "../catalog/format.js";
import { s } from "../catalog/schema.js";
import type { Catalog } from "../types.js";
import { gapOf, isNumber, LeftOut, None, Panel, percent, sizeOf, Tag, tidy, vars, type P } from "./shared.js";

/* Derived -------------------------------------------------------------------------------------- */

type How = "less" | "per" | "share" | "change";
/** What stands between the two figures: a sign to see, and the word to hear. A change goes from the second to the first. */
const BETWEEN: Record<How, readonly [sign: string, word: string]> = { less: ["\u2212", "less"], per: ["\u00f7", "divided by"], share: ["of", "of"], change: ["to", "to"] };

interface DerivedProps {
  readonly label: string;
  readonly how: How;
  readonly first?: number | null;
  readonly firstLabel: string;
  readonly second?: number | null;
  readonly secondLabel: string;
  readonly unit?: string;
}

/** The figure, or why there is none. */
function work(how: How, a: number, b: number, unit: string | undefined, called: string): { readonly value: number; readonly unit: string | undefined } | string {
  if (how === "less" || how === "change") {
    const [value, of] = gapOf(a - b, unit);
    return { value, unit: of };
  }
  if (b === 0) return `${called} is zero`;
  if (how === "per") return { value: tidy(a / b), unit };
  // Less than nothing has no share. More than the whole has one: 120% of a goal.
  return b < 0 || a < 0 ? "A share needs figures above zero" : { value: tidy((100 * a) / b), unit: "%" };
}

function Derived({ props, node, idPrefix }: P<DerivedProps>) {
  const { how, first, second, unit } = props;
  const sides = [
    { name: props.firstLabel, value: first, state: stateOf(node, "/first") },
    { name: props.secondLabel, value: second, state: stateOf(node, "/second") },
  ] as const;
  const gone = sides.find((x) => x.state !== "present" || !isNumber(x.value));
  const found = gone || !isNumber(first) || !isNumber(second) ? undefined : work(how, first, second, unit, props.secondLabel);
  const done = typeof found === "object" ? found : undefined;
  const [sign, word] = BETWEEN[how];
  // For one thing in each of another the second is counted in things, not in the unit of the first.
  const parts = sides.map((x, i) => ({ name: x.name, said: x.state === "present" && isNumber(x.value) ? formatNumber(x.value, how === "per" && i === 1 ? undefined : unit) : "\u2014" }));
  if (how === "change") parts.reverse();
  return (
    <Panel kind="derived" title={props.label} idPrefix={idPrefix} aside={how === "change" && done && isNumber(first) && isNumber(second) && second > 0 && unit !== "%" && unit !== "ratio" ? <Tag>{`${done.value > 0 ? "+" : done.value < 0 ? "−" : ""}${percent(Math.abs(first - second), second)}`}</Tag> : null}>
      {done ? (
        <p className="prg-derived-said">
          <strong>
            {how === "change" && done.value > 0 ? "+" : ""}
            <Figure value={done.value} unit={done.unit} />
          </strong>
        </p>
      ) : (
        <p className="prg-value-state">{gone ? `${gone.name}: ${gone.state === "present" ? STATE_LABEL.null : STATE_LABEL[gone.state]}` : (found as string)}</p>
      )}
      {/* The working is always in view: a figure no one gave has to say where it came from. */}
      <p className="prg-derived-from">
        {parts.map((x, i) => (
          <Fragment key={i}>
            {i === 1 ? (
              <i>
                <span aria-hidden="true">{sign}</span>
                <span className="prg-sr">{` ${word} `}</span>
              </i>
            ) : null}
            <span>
              <b>
                <bdi>{x.said}</bdi>
              </b>{" "}
              {x.name}
            </span>
          </Fragment>
        ))}
      </p>
    </Panel>
  );
}

/* Groups --------------------------------------------------------------------------------------- */

const MAX_GROUPS = 12;

interface GroupsProps {
  readonly title: string;
  readonly data: unknown;
  readonly by: string;
  readonly every?: "month" | "year";
  readonly how: "sum" | "avg" | "count";
  readonly value?: string;
  readonly unit?: string;
}

function Groups({ props, node, idPrefix }: P<GroupsProps>) {
  const { by, every, how, value: field, unit } = props;
  const groups = new Map<string, { sum: number; count: number }>();
  for (const row of rowsOf(props.data)) {
    const raw = row[by];
    const figure = how === "count" ? 1 : row[field ?? ""];
    const date = every && typeof raw === "string" && formatDate(raw.slice(0, 10)) ? raw.slice(0, every === "month" ? 7 : 4) : undefined;
    const key = every ? date : raw === null || raw === undefined || raw === "" || typeof raw === "object" ? undefined : formatPoint(raw);
    if (key === undefined || !isNumber(figure)) continue;
    const g = groups.get(key) ?? { sum: 0, count: 0 };
    groups.set(key, { sum: g.sum + figure, count: g.count + 1 });
  }
  const all = [...groups].map(([key, g]) => ({ key, count: g.count, value: tidy(how === "avg" ? g.sum / g.count : g.sum) }));
  // Months keep their order; names go largest first. Of too many months the latest are kept.
  all.sort((a, b) => (every ? (a.key < b.key ? -1 : 1) : b.value - a.value));
  const shown = every ? all.slice(-MAX_GROUPS) : all.slice(0, MAX_GROUPS);
  const most = Math.max(...all.map((g) => Math.abs(g.value)));
  const used = all.reduce((n, g) => n + g.count, 0);
  // Grouped by currency, each group is in its own, and neither a total nor the length of a bar would mean anything.
  const apart = how !== "count" && /currency/i.test(by) && all.every((g) => isCurrency(g.key));
  const says = (g: (typeof all)[number]) => formatNumber(g.value, apart ? `${g.key}${unit?.endsWith("/100") ? "/100" : ""}` : unit);
  const rest = all.length - shown.length;
  return (
    <Panel kind="groups" title={props.title} idPrefix={idPrefix} aside={all.length > 0 && !apart ? <Tag>{how === "avg" ? "Average" : `${formatNumber(tidy(all.reduce((n, g) => n + g.value, 0)), unit)} in all`}</Tag> : null}>
      {all.length === 0 ? <None node={node} /> : null}
      <ol className="prg-groups-rows">
        {shown.map((g, i) => (
          <li key={g.key}>
            <span className="prg-groups-name">{every === "month" ? formatDate(g.key) : g.key}</span>
            {/* An average of one is only that one, so how many there were is said. */}
            {how === "avg" ? <span className="prg-groups-of">{` of ${formatNumber(g.count)} `}</span> : null}
            <strong>{says(g)}</strong>
            {apart ? null : (
              <span className="prg-groups-track" aria-hidden="true">
                <i data-negative={g.value < 0 || undefined} style={vars({ "--prg-share": most > 0 ? Math.abs(g.value) / most : 0, "--prg-i": i })} />
              </span>
            )}
          </li>
        ))}
      </ol>
      {rest > 0 ? <p className="prg-x-note">{every ? `${rest} earlier ${rest === 1 ? "one is" : "ones are"} not shown.` : `${rest} smaller ${rest === 1 ? "one is" : "ones are"} not shown.`}</p> : null}
      <LeftOut count={sizeOf(props.data) - used} what="has nothing to group or to add" />
    </Panel>
  );
}

export const workSet: Catalog = Object.freeze({
  Derived: {
    definition: {
      type: "Derived",
      role: "data",
      description:
        "One figure worked out from two, with the working shown. how: less (first minus second: what is left, profit), per (first divided by second: cost per order), share (first as a percentage of second), change (how much first is up or down from second). firstLabel, secondLabel: what each figure is. unit: of first and second.",
      props: s.object({ label: s.string(), how: s.literal("less", "per", "share", "change"), first: s.nullableNumber().optional(), firstLabel: s.string(), second: s.nullableNumber().optional(), secondLabel: s.string(), unit: s.string().optional() }),
      bindable: ["first", "second"],
      requiresBinding: ["first", "second"],
      a11y: { nameProp: "label" },
    },
    component: Derived as never,
  },
  Groups: {
    definition: {
      type: "Groups",
      role: "data",
      description:
        "Rows added up by a field, as bars: orders by status, average hours by team, revenue by month. by: the field to group on. how: sum, avg or count. value: the field to add or average; leave it out to count. every: month or year, when by is a date. By currency, each total is in its own.",
      props: s.object({ title: s.string(), data: s.array(s.any()).optional(), by: s.string(), how: s.literal("sum", "avg", "count"), value: s.string().optional(), every: s.literal("month", "year").optional(), unit: s.string().optional() }),
      bindable: ["data"],
      requiresBinding: ["data"],
      a11y: { nameProp: "title" },
    },
    component: Groups as never,
  },
});
