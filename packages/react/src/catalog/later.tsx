/**
 * Loads, on demand, how the less common components are drawn (dynamic-parts.tsx). Their definitions,
 * and so validation, stay in the first load. Its own module, so nothing that registers a component imports another that does.
 *
 * Until the part is here each one holds its place in its own shape, from the same markup and styles, so
 * nothing on the page moves when it arrives. The names are real. What is chosen, how far
 * along and which step is done are not shown until they are known, and a control cannot be used yet.
 */
import { calculate } from "@parergon/core";
import { createElement, Fragment, Suspense, useSyncExternalStore, type ComponentType, type ReactNode } from "react";
import { useStreaming } from "../streaming.js";
import { axesKit, type AxesProps, ChartFrame, choiceOf, DataTable, named, Pick, pickedOf } from "../charts/index.js";
import { Icon } from "../icons.js";
import { motionKit } from "../motion.js";
import type { ComponentRenderProps } from "../types.js";
import { Figure, Titled, ValueOrState } from "./figure.js";
import { formatCell, formatLabel, formatNumber, maxOf, noRows, rowsOf, STATE_LABEL, stateOf } from "./format.js";
import { isPlain } from "./options.js";

type Parts = ReturnType<typeof import("./dynamic-parts.js").default>;
type Props = ComponentRenderProps<Record<string, any>>;
let parts: Parts | undefined;
let failed: unknown;
let loading: Promise<void> | undefined;
/** Loads how these components are drawn, and never rejects: a component that needs them says so itself. The provider calls it as it mounts. */
export const loadDynamicParts = (): Promise<void> =>
  (loading ??= import("./dynamic-parts.js").then(
    (m) => void (parts = m.default([DataTable, Pick, pickedOf, Icon, motionKit, Figure, Titled, ValueOrState, formatCell, formatLabel, formatNumber, maxOf, noRows, rowsOf, STATE_LABEL, stateOf, isPlain, calculate, useStreaming, ChartFrame, choiceOf, named, axesKit])),
    (error: unknown) => {
      failed = error;
      // The next one asked for tries again.
      loading = undefined;
    },
  ));

const rows = (data: readonly Record<string, any>[], draw: (row: Record<string, unknown>) => ReactNode) => data.slice(0, 20).map((row, i) => <li key={i}>{draw(row)}</li>);

const span = (kind: string, inside?: ReactNode) => <span className={`prg-${kind}`}>{inside}</span>;
const detail = (kind: string, value: unknown) => (value != null ? span(kind, formatCell(value)) : null);

const held = { "data-prg-shape": "", "aria-busy": true } as const;

function Shape({ name, props: p, given }: { readonly name: keyof Parts; readonly props: Props["props"]; readonly given: Props["node"]["given"] }): ReactNode {
  if (name === "Confirm") return null;
  if (name === "CodeBlock")
    return (
      <figure className="prg-codeblock" {...held}>
        <figcaption className="prg-code-head">{span("", p.title ?? p.language ?? "Code")}</figcaption>
        <pre className="prg-code"><code>{p.code}</code></pre>
      </figure>
    );
  if (name === "Slider")
    return (
      <div className="prg-field" {...held}>
        <div className="prg-field-head"><label>{p.label}</label></div>
        <input type="range" aria-hidden disabled />
      </div>
    );
  if (name === "Stepper")
    return (
      <div className="prg-field" {...held}>
        {span("field-name", p.label)}
        <div className="prg-stepper"><button disabled /><output>{"\u00a0"}</output><button disabled /></div>
      </div>
    );
  if (name === "Choices")
    return (
      <fieldset className="prg-choices" {...held}>
        <legend>{p.label}</legend>
        <div className="prg-choice-list">
          {rowsOf(p.options).map((row, i) => (
            <div key={i} className="prg-choice">
              {span("choice-name", formatLabel(row[p.labelKey ?? p.valueKey]))}
              {p.amountKey ? <span className="prg-choice-amount">{formatCell(row[p.amountKey], p.unit)}{p.amountLabel ? <small> {p.amountLabel}</small> : null}</span> : null}
              {detail("choice-detail", row[p.detailKey])}
            </div>
          ))}
        </div>
      </fieldset>
    );
  if (name === "Ranking")
    return (
      <figure className="prg-chart prg-ranking" {...held}>
        <figcaption className="prg-chart-title">{p.title}</figcaption>
        <ol>{rows([...rowsOf(p.data)].sort((a: any, b: any) => b[p.value] - a[p.value]), (row) => <>{span("ranking-name", formatLabel(row[p.label]))}{detail("ranking-change", row[p.change])}{span("ranking-value", "\u00a0")}{span("ranking-track")}</>)}</ol>
      </figure>
    );
  if (name === "Gauge")
    return (
      <div className="prg-chart prg-gauge" {...held}>
        <div className="prg-gauge-dial"><svg viewBox="0 0 120 108" /></div>
        <div><div className="prg-gauge-label">{p.label}</div>{p.max ? <div className="prg-gauge-max">{"\u00a0"}</div> : null}</div>
      </div>
    );
  // The figures are here from the start, as a chart's are: only the ring comes later.
  if (name === "DonutChart")
    return (
      <figure className="prg-chart" data-parts="" {...held}>
        <figcaption className="prg-chart-title">{p.title}</figcaption>
        <div className="prg-chart-main">
          <div className="prg-plot"><svg viewBox="0 0 1 1" /></div>
          <ul className="prg-parts">{rows(rowsOf(p.data), (row) => <>{span("part-name", formatLabel(row[p.label]))}{span("part-value", typeof row[p.value] === "number" ? formatNumber(row[p.value] as number, p.unit, true) : null)}</>)}</ul>
        </div>
      </figure>
    );
  if (name === "Sparkline") return <span className="prg-sparkline" {...held}>{span("sparkline-label", p.label)}<svg width="104" height="24" /></span>;
  if (name === "Steps")
    return (
      <Titled kind="steps" title={p.title} idPrefix="">
        <ol {...held}>{rows(rowsOf(p.items), (row) => <>{span("step-mark")}{span("step-label", formatCell(row[p.labelKey]))}{detail("step-detail", row[p.detailKey])}</>)}</ol>
      </Titled>
    );
  // The working takes the room it will, figures and signs unseen, so that it wraps where it will.
  const terms: readonly Record<string, any>[] = p.terms ?? [];
  const worked = calculate(p.how, terms.map((t) => t.value));
  return (
    <section className="prg-x prg-calculation" {...held}>
      <div className="prg-x-head"><h3 className="prg-section-title">{p.label}</h3></div>
      <p className={worked.ok ? "prg-calculation-said" : "prg-value-state"}>{"\u00a0"}</p>
      <p className="prg-calculation-from">
        {/^m(in|ax)/.test(p.how) ? span("calculation-of", <b>The least of</b>) : null}
        {terms.map((t, i) => <Fragment key={i}><span>{t.label} <b>{formatCell(t.value, t.unit ?? p.unit)}</b></span><i>=</i></Fragment>)}
        {worked.ok ? <b>{formatCell(worked.value, p.unit)}</b> : null}
      </p>
      {given ? <p className="prg-calculation-given">Rests on suggested values: {terms.filter((_, i) => given[i]).map((t) => t.label).join(", ")}</p> : null}
      {p.note ? <p className="prg-x-note">{p.note}</p> : null}
    </section>
  );
}

/** One component whether or not the part is here, so its arrival never remounts what a reader is using. */
export function later(name: keyof Parts): ComponentType<Props> {
  const Part = (p: Props) => {
    if (failed) throw failed;
    if (!parts) throw loadDynamicParts();
    return createElement(parts[name] as unknown as ComponentType<Props>, p);
  };
  return (p) => (
    <Suspense fallback={<Shape name={name} props={p.props} given={p.node?.given} />}>
      <Part {...p} />
    </Suspense>
  );
}

const arrives = (told: () => void) => (void loadDynamicParts().then(told), () => {});
/**
 * A chart is drawn without its axes and gets them the moment they are here: behind a Suspense boundary React would
 * hold them back for half a second more. Only a server, and a page taking over what a server drew, wait for them.
 * Where they cannot be had, the chart still has its marks, its reading and its table.
 */
function Axes(p: AxesProps) {
  const here = useSyncExternalStore<unknown>(arrives, () => parts, () => 1);
  if (parts) return createElement(parts.Axes, p);
  if (here && !failed) throw loadDynamicParts();
  return null;
}
axesKit.Axes = (p) => <Suspense><Axes {...p} /></Suspense>;
