/**
 * How the components in dynamic.tsx are drawn. Loaded on demand (the provider asks for it as it
 * mounts), so it is not in the first load; their definitions, and so validation, are.
 */
import { useRef, useState, type CSSProperties } from "react";
import type { calculate } from "@parergon/core";
import { CodeFrame } from "../code.js";
import { glideMotion, onGrid } from "../glide.js";
import calculation from "../sets/calculation.js";
import Confirm from "./confirm.js";
import type { useStreaming } from "../streaming.js";
import type * as Charts from "../charts/index.js";
import type * as Icons from "../icons.js";
import type * as Motion from "../motion.js";
import type { ComponentRenderProps } from "../types.js";
import type * as FigureParts from "./figure.js";
import type * as Format from "./format.js";
import type * as Interactive from "./options.js";

/**
 * What these components use from the first load, handed over when the part loads rather than imported:
 * imported, a bundler would split the shared code into a chunk of its own, and the first load would grow.
 * In order and not by name, as names are not shortened: later.tsx hands them over in this order.
 */
export type Deps = readonly [
  DataTable: typeof Charts.DataTable,
  Pick: typeof Charts.Pick,
  pickedOf: typeof Charts.pickedOf,
  Icon: typeof Icons.Icon,
  motionKit: typeof Motion.motionKit,
  Figure: typeof FigureParts.Figure,
  Titled: typeof FigureParts.Titled,
  ValueOrState: typeof FigureParts.ValueOrState,
  formatCell: typeof Format.formatCell,
  formatLabel: typeof Format.formatLabel,
  formatNumber: typeof Format.formatNumber,
  maxOf: typeof Format.maxOf,
  noRows: typeof Format.noRows,
  rowsOf: typeof Format.rowsOf,
  STATE_LABEL: typeof Format.STATE_LABEL,
  stateOf: typeof Format.stateOf,
  isPlain: typeof Interactive.isPlain,
  calculate: typeof calculate,
  useStreaming: typeof useStreaming,
  ChartFrame: typeof Charts.ChartFrame,
  choiceOf: typeof Charts.choiceOf,
  named: typeof Charts.named,
  axesKit: typeof Charts.axesKit,
];

type P<T> = ComponentRenderProps<T>;
/** As many as there are series colours. */
const MAX_PARTS = 6;
const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

export default function parts([DataTable, Pick, pickedOf, Icon, motionKit, Figure, Titled, ValueOrState, formatCell, formatLabel, formatNumber, maxOf, noRows, rowsOf, STATE_LABEL, stateOf, isPlain, calculate, useStreaming, ChartFrame, choiceOf, named, { wide, fit }]: Deps) {
  const { useGlide, useReorder } = glideMotion(motionKit);

  const Calculation = calculation({ calculate, Figure, formatNumber, stateOf, STATE_LABEL, useStreaming });
function Slider({ props, state, idPrefix }: P<{ label: string; min: number; max: number; step?: number; stateKey: string; defaultValue?: number; unit?: string }>) {
  const raw = state.get(props.stateKey);
  const value = typeof raw === "number" ? raw : props.min;
  const step = props.step && props.step > 0 ? props.step : 1;
  const input = useRef<HTMLInputElement>(null);
  const glide = useGlide(input, value, props.min, props.max, step);
  // The first position only: after that the thumb belongs to useGlide.
  const [first] = useState({ value, style: { "--prg-fill": `${(100 * (value - props.min)) / (props.max - props.min || 1)}%` } as CSSProperties });
  return (
    <div className="prg-field">
      <div className="prg-field-head">
        <label htmlFor={`${idPrefix}-r`}>{props.label}</label>
        <output htmlFor={`${idPrefix}-r`} aria-hidden="true">
          {formatNumber(value, props.unit)}
        </output>
      </div>
      <input
        ref={input}
        id={`${idPrefix}-r`}
        type="range"
        min={props.min}
        max={props.max}
        step={step}
        defaultValue={first.value}
        style={first.style}
        aria-valuetext={formatNumber(value, props.unit)}
        onPointerDown={glide.onPointerDown}
        onKeyDown={glide.onKeyDown}
        onChange={(e) => {
          const next = glide.read(Number(e.target.value));
          if (next !== raw) state.set(props.stateKey, next);
        }}
      />
    </div>
  );
}



/** A small count, one step at a time. */
function Stepper({ props, state, idPrefix }: P<{ label: string; min: number; max: number; step?: number; stateKey: string; defaultValue?: number; unit?: string }>) {
  const raw = state.get(props.stateKey);
  const value = isNumber(raw) ? raw : props.min;
  const step = props.step && props.step > 0 ? props.step : 1;
  const button = (sign: 1 | -1, name: string) => {
    const to = onGrid(value + sign * step, props.min, step);
    // A value that starts outside the range comes back to its edge.
    const next = value < props.min || value > props.max ? Math.min(Math.max(to, props.min), props.max) : to;
    const end = next < props.min || next > props.max || (next - value) * sign <= 0;
    return (
      <button type="button" aria-label={`${name} ${props.label}`} aria-disabled={end || undefined} onClick={() => end || state.set(props.stateKey, next)}>
        <Icon name={sign > 0 ? "plus" : "flat"} />
      </button>
    );
  };
  return (
    <div className="prg-field" role="group" aria-labelledby={`${idPrefix}-n`}>
      <span className="prg-field-name" id={`${idPrefix}-n`}>
        {props.label}
      </span>
      <div className="prg-stepper">
        {button(-1, "Decrease")}
        <output>
          <Figure value={value} unit={props.unit} />
        </output>
        {button(1, "Increase")}
      </div>
    </div>
  );
}

/** Options from host data, each with its own words and figure, to pick one of. */
function Choices({ props, node, state, idPrefix }: P<{ label: string; options: unknown; stateKey: string; valueKey: string; labelKey?: string; detailKey?: string; amountKey?: string; unit?: string; amountLabel?: string; defaultValue?: string | number }>) {
  const rows = rowsOf(props.options).filter((row) => isPlain(row[props.valueKey]));
  const current = state.get(props.stateKey);
  return (
    <fieldset className="prg-choices">
      <legend>{props.label}</legend>
      {rows.length === 0 ? <p className="prg-value-state">{noRows(node, "/options", "No options")}</p> : null}
      <div className="prg-choice-list">
        {rows.map((row, i) => {
          const value = row[props.valueKey];
          const amount = props.amountKey ? row[props.amountKey] : undefined;
          return (
            <label key={i} className="prg-choice">
              <input type="radio" name={`${idPrefix}-o`} checked={value === current} onChange={() => state.set(props.stateKey, value as never)} />
              <span className="prg-choice-name">{formatLabel(row[props.labelKey ?? props.valueKey])}</span>
              {props.amountKey ? (
                <span className="prg-choice-amount">
                  {isNumber(amount) ? <Figure value={amount} unit={props.unit} /> : <span className="prg-value-state">{STATE_LABEL.null}</span>}
                  {isNumber(amount) && props.amountLabel ? <small> {props.amountLabel}</small> : null}
                </span>
              ) : null}
              {props.detailKey && row[props.detailKey] != null ? <span className="prg-choice-detail">{formatCell(row[props.detailKey])}</span> : null}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

const MAX_RANKED = 20;

/** Largest first. When the data changes, each row keeps its identity and travels to its new place. */
function Ranking({ props, node, state }: P<{ title: string; data: unknown; label: string; value: string; unit?: string; change?: string; changeUnit?: string; selectKey?: string }>) {
  const picked = pickedOf(state, props.selectKey);
  const list = useRef<HTMLOListElement>(null);
  const all = rowsOf(props.data);
  const rows = all
    .map((row, i) => ({ row, i, value: row[props.value] }))
    .sort((a, b) => (isNumber(b.value) ? b.value : -Infinity) - (isNumber(a.value) ? a.value : -Infinity) || a.i - b.i);
  const seen = new Map<string, number>();
  const keys = rows.map(({ row }) => {
    const name = String(row[props.label]);
    const n = seen.get(name) ?? 0;
    seen.set(name, n + 1);
    return `${n} ${name}`;
  });
  const most = Math.max(...rows.map((r) => (isNumber(r.value) ? Math.abs(r.value) : 0)));
  const shares = rows.map((r) => (isNumber(r.value) && most > 0 ? Math.abs(r.value) / most : 0));
  useReorder(list, keys, shares);
  const columns = [props.label, props.value, ...(props.change ? [props.change] : [])];
  if (all.length > MAX_RANKED) return <DataTable rows={rows.map((r) => r.row)} columns={columns} caption={props.title} unit={{ [props.value]: props.unit, ...(props.change ? { [props.change]: props.changeUnit } : {}) }} />;
  return (
    <figure className="prg-chart prg-ranking" data-picking={rows.some(({ row }) => String(row[props.label]) === picked) || undefined}>
      <figcaption className="prg-chart-title">{props.title}</figcaption>
      {rows.length === 0 ? <p className="prg-value-state">{noRows(node, "/data", "No rows")}</p> : null}
      <ol ref={list}>
        {rows.map(({ row, value }, i) => {
          const change = props.change ? row[props.change] : undefined;
          const id = String(row[props.label]);
          const on = id === picked;
          const name = formatLabel(row[props.label]);
          return (
            <li key={keys[i]} data-picked={on || undefined}>
              <span className="prg-ranking-name">{props.selectKey ? <Pick on={on} set={() => state.set(props.selectKey!, on ? null : id)} text={name} /> : name}</span>
              {isNumber(change) ? (
                <span className="prg-ranking-change">
                  <Icon name={change > 0 ? "up" : change < 0 ? "down" : "flat"} />
                  <span className="prg-sr">{change > 0 ? "up " : change < 0 ? "down " : ""}</span>
                  {formatNumber(Math.abs(change), props.changeUnit)}
                </span>
              ) : null}
              <span className="prg-ranking-value">{isNumber(value) ? <Figure value={value} unit={props.unit} /> : STATE_LABEL.null}</span>
              <span className="prg-ranking-track" aria-hidden="true">
                <i data-bar="" data-negative={(isNumber(value) && value < 0) || undefined} style={{ "--prg-share": shares[i] } as CSSProperties} />
              </span>
            </li>
          );
        })}
      </ol>
    </figure>
  );
}

/** How far along one figure is, as an arc that sweeps to each new value. */
function Gauge({ props, node, idPrefix }: P<{ label: string; value?: number | null; max?: number; unit?: string }>) {
  const max = maxOf(props.max, node);
  const value = isNumber(props.value) ? props.value : undefined;
  const share = value === undefined || !max ? 0 : Math.min(Math.max(value / max, 0), 1);
  const arc = "M22.5,97.5A53,53 0 1 1 97.5,97.5";
  return (
    <div className="prg-chart prg-gauge" role="group" aria-labelledby={`${idPrefix}-l`}>
      <div className="prg-gauge-dial">
        <svg viewBox="0 0 120 108" aria-hidden="true">
          <path d={arc} pathLength={100} />
          <path d={arc} pathLength={100} data-empty={share === 0 || undefined} style={{ strokeDashoffset: 100 - share * 100 }} />
        </svg>
        <div className="prg-gauge-value" style={{ "--prg-chars": value === undefined ? 14 : formatNumber(value, props.unit).length } as CSSProperties}>
          <ValueOrState value={props.value} state={stateOf(node, "/value")} unit={props.unit} />
        </div>
      </div>
      <div>
        <div className="prg-gauge-label" id={`${idPrefix}-l`}>
          {props.label}
        </div>
        {props.max && max && value !== undefined ? <div className="prg-gauge-max">of {formatNumber(max, props.unit)}</div> : null}
      </div>
    </div>
  );
}

const STEP_WORDS = { done: "done", active: "in progress", failed: "failed", todo: "not started" } as const;

/** Where a process stands. The line fills as steps finish. A status with no mark of its own is shown in the host's word. */
function Steps({ props, node, idPrefix }: P<{ title?: string; items: unknown; labelKey: string; statusKey: string; detailKey?: string }>) {
  const items = rowsOf(props.items);
  return (
    <Titled kind="steps" title={props.title} idPrefix={idPrefix}>
      {items.length === 0 ? <p className="prg-value-state">{noRows(node, "/items", "No steps")}</p> : null}
      <ol>
        {items.map((item, i) => {
          const raw = item[props.statusKey];
          const status = typeof raw === "string" && Object.hasOwn(STEP_WORDS, raw) ? (raw as keyof typeof STEP_WORDS) : undefined;
          const word = status ? STEP_WORDS[status] : isPlain(raw) ? raw : undefined;
          return (
            <li key={i} data-status={status} aria-current={status === "active" ? "step" : undefined}>
              <span className="prg-step-mark"><Icon name={status === "failed" ? "cross" : "check"} /></span>
              <span className="prg-step-label">
                {formatCell(item[props.labelKey])}
                {word === undefined ? null : <span className={status ? "prg-sr" : "prg-step-word"}> ({word})</span>}
              </span>
              {props.detailKey && item[props.detailKey] != null ? <span className="prg-step-detail">{formatCell(item[props.detailKey])}</span> : null}
            </li>
          );
        })}
      </ol>
    </Titled>
  );
}

function CodeBlock({ props, idPrefix }: P<{ code: string; language?: string; title?: string }>) {
  return (
    <CodeFrame title={props.title} language={props.language} labelId={`${idPrefix}-c`}>
      <code>{props.code}</code>
    </CodeFrame>
  );
}

/** A small line without axes, for one row or one sentence. */
function Sparkline({ props }: P<{ label: string; data: unknown; y: string; unit?: string }>) {
  const vals = rowsOf(props.data).map((r) => r[props.y]).filter(isNumber);
  if (vals.length < 2) return <span className="prg-sparkline">{props.label}: {vals.length === 1 ? formatNumber(vals[0]!, props.unit) : "—"}</span>;
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const d = vals.map((v, i) => `${i === 0 ? "M" : "L"}${((i / (vals.length - 1)) * 100).toFixed(1)},${(22 - ((v - lo) / (hi - lo || 1)) * 20).toFixed(1)}`).join("");
  const label = `${props.label}: ${formatNumber(vals[0]!, props.unit)} to ${formatNumber(vals[vals.length - 1]!, props.unit)}`;
  return (
    <span className="prg-sparkline">
      <span className="prg-sparkline-label">{props.label}</span>
      <svg viewBox="0 0 104 24" width="104" height="24" role="img" aria-label={label}>
        <path d={d} className="prg-series" data-series={0} fill="none" />
        <circle className="prg-dot" data-series={0} cx={100} cy={(22 - ((vals[vals.length - 1]! - lo) / (hi - lo || 1)) * 20).toFixed(1)} r={2.5} />
      </svg>
      <span className="prg-sparkline-value">{formatNumber(vals[vals.length - 1]!, props.unit)}</span>
    </span>
  );
}

/** Parts of one whole, as a ring with its total inside and its parts named beside it. */
function DonutChart({ props, state }: P<{ title: string; data: unknown; label: string; value: string; unit?: string; selectKey?: string }>) {
  const rows = rowsOf(props.data);
  const choice = choiceOf(state, props.selectKey, rows.map((r) => r[props.label]));
  const vals = rows.map((r) => r[props.value]);
  const valid = vals.every((v) => isNumber(v) && v >= 0) && rows.length > 0 && rows.length <= MAX_PARTS;
  const total = valid ? (vals as number[]).reduce((a, b) => a + b, 0) : 0;
  const why = valid && total > 0 ? undefined : rows.length > MAX_PARTS ? "there are too many parts to tell apart" : "these are not parts of a whole";
  const table = <DataTable why={why} rows={rows} columns={[props.label, props.value]} caption={props.title} unit={props.unit} />;
  // Never force a pie when parts don't form a whole (PRD §8): fall back to the table.
  if (why) return <figure className="prg-chart">{table}</figure>;
  const names = rows.map((r) => formatLabel(r[props.label]));
  const tenths = (vals as number[]).map((v) => ((100 * v) / total).toFixed(1));
  // Whole percentages stay whole; otherwise all of them keep one decimal, so they line up.
  const shares = tenths.map((v) => `${tenths.every((s) => s.endsWith(".0")) ? v.slice(0, -2) : v}%`);
  return (
    <ChartFrame
      title={props.title}
      summary={`Donut chart, total ${formatNumber(total, props.unit)}: ${names.map((n, i) => `${n} ${shares[i]}`).join(", ")}.`}
      table={table}
      choice={choice}
      parts={
        <ul className="prg-parts" aria-label="Legend">
          {names.map((name, i) => (
            <li key={i} data-picked={choice.ids[i] === choice.picked || undefined}>
              <span className="prg-swatch" data-series={i} aria-hidden="true" />
              <span className="prg-part-name">{named(name, i, choice)}</span>
              <span className="prg-part-value">{formatNumber((vals as number[])[i]!, props.unit, true)}</span>
              <span className="prg-legend-value">{shares[i]}</span>
            </li>
          ))}
        </ul>
      }
      draw={(width, height) => {
        const cx = width / 2;
        const cy = height / 2;
        const r = height / 2 - 1;
        const inner = r * 0.78;
        // A hairline of air between slices, whatever the page behind them looks like.
        const air = (vals as number[]).filter((v) => v > 0).length > 1 ? 1.5 / (2 * Math.PI * r) : 0;
        const p = (turn: number, rr: number) => `${(cx + rr * Math.sin(turn * 2 * Math.PI)).toFixed(2)},${(cy - rr * Math.cos(turn * 2 * Math.PI)).toFixed(2)}`;
        // Each edge is two half-arcs: one arc cannot draw a full ring, whose ends coincide.
        const arc = (from: number, to: number, rr: number, sweep: 0 | 1) => `A${rr},${rr} 0 0 ${sweep} ${p((from + to) / 2, rr)}A${rr},${rr} 0 0 ${sweep} ${p(to, rr)}`;
        let turn = 0;
        const body = (
          <>
            <g className="prg-ring">
            {(vals as number[]).map((v, i) => {
              const start = turn;
              const end = (turn += v / total);
              if (v === 0) return null;
              const trim = Math.min(air, (end - start) / 4);
              const from = start + trim;
              const to = end - trim;
              return <path key={i} d={`M${p(from, r)}${arc(from, to, r, 1)}L${p(to, inner)}${arc(to, from, inner, 0)}Z`} className="prg-slice" data-series={i} data-picked={choice.ids[i] === choice.picked || undefined} />;
            })}
            </g>
            <text x={cx} y={cy} textAnchor="middle" dominantBaseline="middle" className="prg-donut-total" fontSize={Math.round(width * 0.15)} aria-hidden="true">
              {formatNumber(total, props.unit, true)}
            </text>
          </>
        );
        return { body };
      }}
    />
  );
}

  /** More numbered positions than this and only round ones are named. */
  const MAX_COUNTED = 7;

  /** As many x labels as fit without touching: round numbers where positions are counted, otherwise every nth up to the last. One too long for the plot is cut. */
  function Axes({ ticks, s, labels, all }: Charts.AxesProps) {
    labels = labels.map((l) => ({ ...l, text: fit(l.text, s.right - s.left) }));
    const widest = Math.max(1, ...labels.map((l) => wide(l.text))) + 14;
    const room = Math.max(1, Math.floor((s.right - s.left) / widest));
    const step = all ? 1 : Math.ceil(labels.length / room);
    const counts = new Set(labels.map((l) => l.count));
    // Round numbers stay put as the range grows. Where hardly any position is round, this says nothing.
    const every = labels.length > MAX_COUNTED && counts.size === labels.length && [...counts].every(Number.isInteger) ? [1, 2, 5, 10, 20, 25, 50, 100, 200, 500].find((n) => {
      const hits = [...counts].filter((c) => (c as number) % n === 0).length;
      return hits > 2 && hits <= Math.min(room, MAX_COUNTED);
    }) : undefined;
    const shown = every ? labels.filter((l) => (l.count as number) % every === 0) : labels.filter((_, i) => (labels.length - 1 - i) % step === 0);
    return (
      <g className="prg-axes" aria-hidden="true">
        {ticks.map((t, i) => s.bare && t !== 0 ? null : (
          <g key={t} className="prg-tick" style={{ transform: `translateY(${s.y(t)}px)` }}>
            <line x1={s.left} x2={s.right} y1={0} y2={0} className="prg-gridline" data-base={t === 0 || undefined} />
            {s.bare ? null : (
              <text x={s.left - 8} y={0} textAnchor="end" dominantBaseline="middle">
                {s.text[i]}
              </text>
            )}
          </g>
        ))}
        {shown.map((l) => {
          const half = wide(l.text) / 2;
          // Edge labels anchor inward so they are never clipped by the chart's edge.
          const anchor = l.x - half < 0 ? "start" : l.x + half > s.right + 4 ? "end" : "middle";
          return (
            <text key={every ? l.text : l.x} className="prg-tick" style={{ transform: `translateX(${anchor === "end" ? s.right + 4 : l.x}px)` }} x={0} y={s.bottom + 19} textAnchor={anchor}>
              {l.text}
            </text>
          );
        })}
      </g>
    );
  }

  return { Axes, CodeBlock, Confirm, Calculation, Slider, Stepper, Choices, Ranking, Gauge, Steps, Sparkline, DonutChart };
}
