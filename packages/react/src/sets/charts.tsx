"use client";
/** Nine ways to see host data that a line, bar or donut cannot show. Every mark stands for a row or a sum of rows. */
import { useState } from "react";
import { Figure } from "../catalog/figure.js";
import { formatDate, formatNumber, formatPoint, maxOf, rowsOf, stateOf, STATE_LABEL } from "../catalog/format.js";
import { s } from "../catalog/schema.js";
import type { Catalog } from "../types.js";
import { isNumber, LeftOut, None, Panel, percent, plural, sizeOf, Tag, tidy, useCells, vars, type Entry, type P } from "./shared.js";

const label = (v: unknown) => formatPoint(v);
const share = (v: number, low: number, high: number) => (high > low ? (v - low) / (high - low) : 1);
const signed = (v: number, unit?: string) => `${v > 0 ? "+" : ""}${formatNumber(v, unit)}`;
const SERIES = 6;

/* Heatmap -------------------------------------------------------------------------------------- */

function Heatmap({ props, node, idPrefix }: P<{ title: string; data: unknown; x: string; y: string; value: string; unit?: string }>) {
  const rows = rowsOf(props.data);
  const xs = [...new Set(rows.map((r) => label(r[props.x])))];
  const ys = [...new Set(rows.map((r) => label(r[props.y])))];
  const at = new Map<string, number>();
  for (const r of rows) {
    const v = r[props.value];
    const key = JSON.stringify([label(r[props.x]), label(r[props.y])]);
    if (isNumber(v)) at.set(key, tidy((at.get(key) ?? 0) + v));
  }
  const cells = ys.flatMap((y) => xs.map((x) => ({ x, y, value: at.get(JSON.stringify([x, y])) })));
  const { read, group, cell } = useCells(cells.length, xs.length);
  if (at.size === 0) {
    return (
      <Panel kind="heatmap" title={props.title} idPrefix={idPrefix}>
        <None node={node} />
      </Panel>
    );
  }
  const [low, high] = [Math.min(...at.values()), Math.max(...at.values())];
  const most = cells.findIndex((c) => c.value === high);
  const shown = cells[read ?? most]!;
  const every = xs.length > 12 ? Math.ceil(xs.length / 6) : 1;
  return (
    <Panel kind="heatmap" title={props.title} idPrefix={idPrefix}>
      <p className="prg-x-read">
        <strong>{shown.value === undefined ? STATE_LABEL.null : formatNumber(shown.value, props.unit)}</strong> {shown.y}, {shown.x}
        {read === undefined ? <Tag>Most</Tag> : null}
      </p>
      <div {...group} className="prg-heat" aria-labelledby={`${idPrefix}-h`} style={vars({ "--prg-columns": xs.length })}>
        {ys.map((y, row) => (
          <div key={y} className="prg-heat-row">
            <span className="prg-heat-name" aria-hidden="true">
              {y}
            </span>
            {xs.map((x, col) => {
              const i = row * xs.length + col;
              const { value } = cells[i]!;
              return <button key={x} {...cell(i)} aria-label={`${y}, ${x}: ${value === undefined ? STATE_LABEL.null : formatNumber(value, props.unit)}`} data-empty={value === undefined || undefined} style={vars({ "--prg-share": value === undefined ? 0 : share(value, low, high), "--prg-i": row + col })} />;
            })}
          </div>
        ))}
        <div className="prg-heat-row prg-heat-axis" aria-hidden="true" style={vars({ "--prg-every": every })}>
          <span />
          {xs.map((x, i) => (
            <span key={x}>{i % every === 0 ? <bdi>{x}</bdi> : null}</span>
          ))}
        </div>
      </div>
      <p className="prg-x-scale" aria-hidden="true">
        <bdi>{formatNumber(low, props.unit)}</bdi>
        <i />
        <bdi>{formatNumber(high, props.unit)}</bdi>
      </p>
    </Panel>
  );
}

/* Waterfall ------------------------------------------------------------------------------------ */

function Waterfall({ props, node, idPrefix }: P<{ title: string; data: unknown; name: string; value: string; unit?: string; from?: number; fromLabel?: string; totalLabel?: string }>) {
  const rows = rowsOf(props.data);
  const changes = rows.filter((r) => isNumber(r[props.value]));
  // Where it starts cannot be left out in silence: every bar after it would stand in the wrong place.
  const start = stateOf(node, "/from");
  if (changes.length === 0 || start !== "present") {
    return (
      <Panel kind="waterfall" title={props.title} idPrefix={idPrefix}>
        {start !== "present" ? <p className="prg-value-state">{STATE_LABEL[start]}</p> : <None node={node} />}
      </Panel>
    );
  }
  let running = props.from ?? 0;
  const steps: { name: string; from: number; to: number; kind: "up" | "down" | "whole" }[] = props.from === undefined ? [] : [{ name: props.fromLabel ?? "Start", from: 0, to: running, kind: "whole" }];
  for (const r of changes) {
    const to = tidy(running + (r[props.value] as number));
    steps.push({ name: label(r[props.name]), from: running, to, kind: to < running ? "down" : "up" });
    running = to;
  }
  // With a change missing, the sum of the rest is not the total.
  const missing = sizeOf(props.data) - changes.length;
  if (missing === 0) steps.push({ name: props.totalLabel ?? "Total", from: 0, to: running, kind: "whole" });
  const ends = steps.flatMap((x) => [x.from, x.to]);
  const [low, high] = [Math.min(0, ...ends), Math.max(0, ...ends)];
  return (
    <Panel kind="waterfall" title={props.title} idPrefix={idPrefix}>
      <ol className="prg-fall">
        {steps.map((x, i) => (
          <li key={`${i} ${x.name}`} data-kind={x.kind}>
            <span className="prg-fall-name">{x.name}</span>
            <span className="prg-fall-track" aria-hidden="true" style={vars({ "--prg-a": share(Math.min(x.from, x.to), low, high), "--prg-b": share(Math.max(x.from, x.to), low, high), "--prg-on": share(x.to, low, high), "--prg-i": i })}>
              <i />
            </span>
            <span className="prg-fall-value">{x.kind === "whole" ? <Figure value={x.to} unit={props.unit} /> : signed(tidy(x.to - x.from), props.unit)}</span>
          </li>
        ))}
      </ol>
      {missing > 0 ? <p className="prg-x-note">{plural(missing, "change")} without a value, so there is no total.</p> : null}
    </Panel>
  );
}

/* Funnel --------------------------------------------------------------------------------------- */

function Funnel({ props, node, idPrefix }: P<{ title: string; data: unknown; name: string; value: string; unit?: string }>) {
  const rows = rowsOf(props.data);
  const steps = rows.flatMap((r) => {
    const value = r[props.value];
    return isNumber(value) && value >= 0 ? [{ name: label(r[props.name]), value }] : [];
  });
  const most = Math.max(...steps.map((x) => x.value), 0);
  return (
    <Panel kind="funnel" title={props.title} idPrefix={idPrefix}>
      {steps.length === 0 ? <None node={node} /> : null}
      <ol className="prg-funnel-steps">
        {steps.map((x, i) => {
          const before = steps[i - 1];
          return (
            <li key={`${i} ${x.name}`} style={vars({ "--prg-share": most > 0 ? x.value / most : 0, "--prg-i": i })}>
              <span className="prg-funnel-name">
                {x.name}
                {before && before.value > 0 ? (
                  <small>
                    {percent(x.value, before.value)} of {before.name}
                  </small>
                ) : null}
              </span>
              <span className="prg-funnel-bar" aria-hidden="true" />
              <strong>{formatNumber(x.value, props.unit)}</strong>
            </li>
          );
        })}
      </ol>
      <LeftOut count={sizeOf(props.data) - steps.length} />
    </Panel>
  );
}

/* Before and after ----------------------------------------------------------------------------- */

function BeforeAfter({ props, node, idPrefix }: P<{ title: string; data: unknown; name: string; before: string; after: string; beforeLabel?: string; afterLabel?: string; unit?: string }>) {
  const rows = rowsOf(props.data);
  const pairs = rows.flatMap((r) => {
    const [a, b] = [r[props.before], r[props.after]];
    return isNumber(a) && isNumber(b) ? [{ name: label(r[props.name]), a, b }] : [];
  });
  const all = pairs.flatMap((p) => [p.a, p.b]);
  const [low, high] = [Math.min(...all), Math.max(...all)];
  return (
    <Panel
      kind="shift"
      title={props.title}
      idPrefix={idPrefix}
      aside={
        <span className="prg-shift-key">
          <span data-hollow="">{props.beforeLabel ?? "Before"}</span>
          <span>{props.afterLabel ?? "After"}</span>
        </span>
      }
    >
      {pairs.length === 0 ? <None node={node} /> : null}
      <ul className="prg-x-rows">
        {pairs.map((p, i) => (
          <li key={`${i} ${p.name}`}>
            <span className="prg-x-name">{p.name}</span>
            <span className="prg-x-figure">
              <span className="prg-sr">from </span>
              <span className="prg-shift-was">{formatNumber(p.a, props.unit)}</span>
              <span className="prg-sr"> to </span>
              <strong>
                <Figure value={p.b} unit={props.unit} />
              </strong>
            </span>
            <span className="prg-shift-track" aria-hidden="true" data-down={p.b < p.a || undefined} style={vars({ "--prg-a": share(p.a, low, high), "--prg-b": share(p.b, low, high), "--prg-i": i })}>
              <i />
              <b />
              <b />
            </span>
          </li>
        ))}
      </ul>
      <LeftOut count={sizeOf(props.data) - pairs.length} what="has only one of the two values" />
    </Panel>
  );
}

/* Dots ----------------------------------------------------------------------------------------- */

const MAX_DOTS = 100;

function Dots({ props, node, idPrefix }: P<{ title: string; value?: number | null; of?: number | null; noun?: string }>) {
  const whole = maxOf(props.of, node);
  const state = [stateOf(node, "/value"), stateOf(node, "/of")].find((x) => x !== "present") ?? "present";
  const value = props.value;
  if (state !== "present" || !isNumber(value) || whole === undefined || value < 0 || value > whole) {
    return (
      <Panel kind="dots" title={props.title} idPrefix={idPrefix}>
        <p className="prg-value-state">{state !== "present" ? STATE_LABEL[state] : isNumber(value) ? "The part is not within the whole" : STATE_LABEL.null}</p>
      </Panel>
    );
  }
  const each = Number.isInteger(whole) && Number.isInteger(value) && whole <= MAX_DOTS;
  const count = each ? whole : MAX_DOTS;
  // Some is never drawn as none, nor nearly all as all.
  const full = value === 0 ? 0 : value === whole ? count : Math.min(count - 1, Math.max(1, Math.round((value / whole) * count)));
  return (
    <Panel kind="dots" title={props.title} idPrefix={idPrefix}>
      <p className="prg-dots-said">
        <strong>
          <Figure value={value} />
        </strong>{" "}
        of {formatNumber(whole)}
        {props.noun ? ` ${props.noun}` : ""}
      </p>
      <div className="prg-dots-field" aria-hidden="true" style={vars({ "--prg-rows": Math.max(1, Math.ceil(count / 20)) })}>
        {Array.from({ length: count }, (_, i) => (
          <i key={i} data-full={i < full || undefined} style={vars({ "--prg-i": i })} />
        ))}
      </div>
      {each ? null : <p className="prg-x-note">Each dot is about {formatNumber(tidy(whole / MAX_DOTS))}.</p>}
    </Panel>
  );
}

/* Spread --------------------------------------------------------------------------------------- */

const BINS = 30;
const MAX_POINTS = 240;

function Spread({ props, node, idPrefix }: P<{ title: string; data: unknown; name: string; value: string; unit?: string }>) {
  const rows = rowsOf(props.data);
  const points = rows
    .flatMap((r) => {
      const value = r[props.value];
      return isNumber(value) ? [{ name: label(r[props.name]), value }] : [];
    })
    .sort((a, b) => a.value - b.value);
  const { read, group, cell } = useCells(Math.min(points.length, MAX_POINTS), 1);
  if (points.length === 0) {
    return (
      <Panel kind="spread" title={props.title} idPrefix={idPrefix}>
        <None node={node} />
      </Panel>
    );
  }
  const [low, high] = [points[0]!.value, points[points.length - 1]!.value];
  const half = points.length / 2;
  const middle = Number.isInteger(half) ? tidy((points[half - 1]!.value + points[half]!.value) / 2) : points[Math.floor(half)]!.value;
  // Too many to take hold of: every nth is drawn, the ends always, and the line below says so.
  const drawn = points.length <= MAX_POINTS ? points : Array.from({ length: MAX_POINTS }, (_, i) => points[Math.round((i * (points.length - 1)) / (MAX_POINTS - 1))]!);
  const stacks = new Map<number, number>();
  const placed = drawn.map((p) => {
    const bin = low === high ? BINS / 2 : Math.round(share(p.value, low, high) * BINS);
    const up = stacks.get(bin) ?? 0;
    stacks.set(bin, up + 1);
    return { ...p, bin: bin / BINS, up };
  });
  const tallest = Math.max(...stacks.values());
  const shown = read === undefined ? undefined : placed[read];
  return (
    <Panel kind="spread" title={props.title} idPrefix={idPrefix}>
      <p className="prg-x-read">
        {shown ? (
          <>
            <strong>{formatNumber(shown.value, props.unit)}</strong> {shown.name}
          </>
        ) : (
          <>
            <strong>{formatNumber(middle, props.unit)}</strong> {points.length === 1 ? points[0]!.name : `is the middle of ${formatNumber(points.length)}`}
          </>
        )}
      </p>
      <div {...group} className="prg-spread-field" aria-labelledby={`${idPrefix}-h`} style={vars({ "--prg-tall": tallest })}>
        <span className="prg-spread-middle" aria-hidden="true" style={vars({ "--prg-share": low === high ? 0.5 : share(middle, low, high) })} />
        {placed.map((p, i) => (
          <button key={i} {...cell(i)} aria-label={`${p.name}: ${formatNumber(p.value, props.unit)}`} style={vars({ "--prg-share": p.bin, "--prg-up": p.up })} />
        ))}
      </div>
      <p className="prg-spread-ends">
        <span>
          <strong>{formatNumber(low, props.unit)}</strong> lowest
        </span>
        <span>
          <strong>{formatNumber(high, props.unit)}</strong> highest
        </span>
      </p>
      {points.length > MAX_POINTS ? <p className="prg-x-note">{`${MAX_POINTS} of ${formatNumber(points.length)} are drawn. The middle is of all of them.`}</p> : null}
      <LeftOut count={sizeOf(props.data) - points.length} />
    </Panel>
  );
}

/* Ranges --------------------------------------------------------------------------------------- */

function Ranges({ props, node, idPrefix }: P<{ title: string; data: unknown; name: string; low: string; high: string; unit?: string }>) {
  const rows = rowsOf(props.data);
  const spans = rows.flatMap((r) => {
    const [a, b] = [r[props.low], r[props.high]];
    return isNumber(a) && isNumber(b) ? [{ name: label(r[props.name]), low: Math.min(a, b), high: Math.max(a, b) }] : [];
  });
  const [low, high] = [Math.min(...spans.map((x) => x.low)), Math.max(...spans.map((x) => x.high))];
  return (
    <Panel kind="ranges" title={props.title} idPrefix={idPrefix}>
      {spans.length === 0 ? <None node={node} /> : null}
      <ul className="prg-ranges-rows">
        {spans.map((x, i) => (
          <li key={`${i} ${x.name}`}>
            <span className="prg-ranges-name">{x.name}</span>
            <span className="prg-ranges-low">
              <bdi>{formatNumber(x.low, props.unit)}</bdi>
            </span>
            <span className="prg-sr"> to </span>
            <span className="prg-ranges-track" aria-hidden="true" style={vars({ "--prg-a": share(x.low, low, high), "--prg-b": share(x.high, low, high), "--prg-i": i })}>
              <i />
            </span>
            <strong>{formatNumber(x.high, props.unit)}</strong>
          </li>
        ))}
      </ul>
      <LeftOut count={sizeOf(props.data) - spans.length} what="has only one end" />
    </Panel>
  );
}

/* Mix ------------------------------------------------------------------------------------------ */

function Mix({ props, node, idPrefix }: P<{ title: string; data: unknown; name: string; value: string; unit?: string }>) {
  const [held, setHeld] = useState<string>();
  const rows = rowsOf(props.data);
  const all = rows
    .flatMap((r) => {
      const value = r[props.value];
      return isNumber(value) && value > 0 ? [{ name: label(r[props.name]), value }] : [];
    })
    .sort((a, b) => b.value - a.value);
  const rest = all.length > SERIES ? all.slice(SERIES - 1) : [];
  const parts = rest.length > 0 ? [...all.slice(0, SERIES - 1), { name: `${rest.length} smaller`, value: tidy(rest.reduce((n, p) => n + p.value, 0)) }] : all;
  const missing = sizeOf(props.data) - all.length;
  const whole = tidy(all.reduce((n, p) => n + p.value, 0));
  const picked = parts.some((p) => p.name === held) ? held : undefined;
  return (
    <Panel kind="mix" title={props.title} idPrefix={idPrefix}>
      {parts.length === 0 ? (
        <None node={node} />
      ) : (
        <>
          <div className="prg-mix-bar" aria-hidden="true" data-picked={picked !== undefined || undefined}>
            {parts.map((p, i) => (
              <i key={i} data-on={p.name === picked || undefined} style={vars({ "--prg-share": p.value / whole, "--prg-ink": `var(--prg-s${i + 1})` })} />
            ))}
          </div>
          <ul className="prg-mix-parts">
            {parts.map((p, i) => (
              <li key={i}>
                <button type="button" aria-pressed={p.name === picked} onClick={() => setHeld(p.name === picked ? undefined : p.name)} style={vars({ "--prg-ink": `var(--prg-s${i + 1})` })}>
                  <i aria-hidden="true" />
                  <span>{p.name}</span>
                  <strong>{formatNumber(p.value, props.unit)}</strong>
                  {/* A share of a whole with a part missing would be a share of something else. */}
                  {missing === 0 ? <span className="prg-mix-share">{percent(p.value, whole)}</span> : null}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <LeftOut count={missing} what="has no value above zero" />
    </Panel>
  );
}

/* Calendar ------------------------------------------------------------------------------------- */

const WEEK = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function Calendar({ props, node, idPrefix }: P<{ title: string; data: unknown; date: string; value: string; unit?: string }>) {
  const rows = rowsOf(props.data);
  const days = new Map<string, number>();
  for (const r of rows) {
    const [day, v] = [r[props.date], r[props.value]];
    if (typeof day === "string" && day.length === 10 && formatDate(day) && isNumber(v)) days.set(day, tidy((days.get(day) ?? 0) + v));
  }
  const months = [...new Set([...days.keys()].map((d) => d.slice(0, 7)))].sort();
  const [chosen, setChosen] = useState<string>();
  const month = chosen !== undefined && months.includes(chosen) ? chosen : months[months.length - 1];
  const count = month ? new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate() : 0;
  const { read, group, cell } = useCells(count, 7);
  if (!month) {
    return (
      <Panel kind="calendar" title={props.title} idPrefix={idPrefix}>
        <None node={node} text="No dates" />
      </Panel>
    );
  }
  const lead = (new Date(`${month}-01T00:00:00Z`).getUTCDay() + 6) % 7;
  const [low, high] = [Math.min(...days.values()), Math.max(...days.values())];
  const keyOf = (i: number) => `${month}-${String(i + 1).padStart(2, "0")}`;
  const inMonth = [...days].filter(([d]) => d.startsWith(month));
  const at = months.indexOf(month);
  const go = (by: number) => setChosen(months[at + by]);
  const said = (i: number) => {
    const v = days.get(keyOf(i));
    return v === undefined ? STATE_LABEL.null : formatNumber(v, props.unit);
  };
  return (
    <Panel
      kind="calendar"
      title={props.title}
      idPrefix={idPrefix}
      aside={
        months.length > 1 ? (
          <span className="prg-x-turn">
            <button type="button" aria-label="Month before" aria-disabled={at === 0 || undefined} onClick={() => at > 0 && go(-1)} data-back="" />
            <button type="button" aria-label="Month after" aria-disabled={at === months.length - 1 || undefined} onClick={() => at < months.length - 1 && go(1)} />
          </span>
        ) : null
      }
    >
      <p className="prg-x-read" aria-live={read === undefined ? "polite" : undefined}>
        {read === undefined ? (
          <>
            <strong>{formatDate(month)}</strong> <bdi>{plural(inMonth.length, "day")} with a value</bdi>
          </>
        ) : (
          <>
            <strong>{said(read)}</strong> {formatDate(keyOf(read))}
          </>
        )}
      </p>
      <div className="prg-cal" {...group} aria-label={`${props.title}, ${formatDate(month)}`}>
        {WEEK.map((d) => (
          <span key={d} className="prg-cal-name" aria-hidden="true">
            {d}
          </span>
        ))}
        {Array.from({ length: count }, (_, i) => {
          const v = days.get(keyOf(i));
          return (
            <button key={`${month}${i}`} {...cell(i)} aria-label={`${formatDate(keyOf(i))}: ${said(i)}`} data-empty={v === undefined || undefined} style={{ ...(i === 0 ? { gridColumnStart: lead + 1 } : {}), ...vars({ "--prg-share": v === undefined ? 0 : share(v, low, high), "--prg-i": i }) }}>
              {i + 1}
            </button>
          );
        })}
      </div>
    </Panel>
  );
}

const rows = s.array(s.any()).optional();
const chart = (type: string, component: unknown, description: string, shape: Parameters<typeof s.object>[0]): Entry => ({
  definition: { type, role: "data", description, props: s.object({ title: s.string(), data: rows, unit: s.string().optional(), ...shape }), bindable: ["data", ...(type === "Waterfall" ? ["from"] : [])], requiresBinding: ["data", ...(type === "Waterfall" ? ["from"] : [])], a11y: { nameProp: "title" } },
  component: component as never,
});
const named = { name: s.string(), value: s.string() };

export const chartSet: Catalog = Object.freeze({
  Heatmap: chart("Heatmap", Heatmap, "Two dimensions at once, such as orders by day and hour. x, y: the fields across and down; value: the field that colours a cell.", { x: s.string(), y: s.string(), value: s.string() }),
  Waterfall: chart("Waterfall", Waterfall, "How one figure became another. Each row adds or takes away. from: where it starts, when that is not zero.", { ...named, from: s.number().optional(), fromLabel: s.string().optional(), totalLabel: s.string().optional() }),
  Funnel: chart("Funnel", Funnel, "Stages that lose some on the way, in order. It works out what share of each stage reached the next.", named),
  BeforeAfter: chart("BeforeAfter", BeforeAfter, "What each row was and what it became. before, after: the two fields.", { name: s.string(), before: s.string(), after: s.string(), beforeLabel: s.string().optional(), afterLabel: s.string().optional() }),
  Dots: {
    definition: { type: "Dots", role: "data", description: "A part of a whole as dots people can count. value and of are both from the data; noun says what is counted.", props: s.object({ title: s.string(), value: s.nullableNumber().optional(), of: s.nullableNumber().optional(), noun: s.string().optional() }), bindable: ["value", "of"], requiresBinding: ["value", "of"], a11y: { nameProp: "title" } },
    component: Dots as never,
  },
  Spread: chart("Spread", Spread, "Where every one of many values lies, and the middle of them. Use it when an average would hide the outliers.", named),
  Ranges: chart("Ranges", Ranges, "The low and high of each row on one scale: temperatures, prices, response times.", { name: s.string(), low: s.string(), high: s.string() }),
  Mix: chart("Mix", Mix, "What a whole is made of, as one bar. Shorter than a donut. The smallest parts are added together.", named),
  Calendar: chart("Calendar", Calendar, "A value for each day, month by month. date: a field of YYYY-MM-DD dates.", { date: s.string(), value: s.string() }),
});
