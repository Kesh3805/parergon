"use client";
/**
 * Parergon with none of its looks: an app's own components draw every answer. What is checked, bound,
 * streamed and laid out is the same as in `ParergonMessage`; nothing here has a style, a class or an
 * element around your components.
 *
 * Only `Table` has to be given. Everything automatic layout can choose, apart from a container, can be
 * said as a table, so a type you have not connected yet is shown in yours, with the same figures.
 */
import { createRegistry, humanize, structuralEqual, type EngineStore, type Frame, type FrameNode, type Registry } from "@parergon/core";
import { formatField, standardDefinitions, type StandardType } from "@parergon/core/catalog";
import { Fragment, memo, useCallback, useContext, useId, useMemo, type ComponentType, type ReactNode } from "react";
import { useNodeActions } from "./actions.js";
import { useAnswerFrames, useHost, useSnapshot, useStored, type Answer as AnswerState, type HostOptions, type ParergonMessageProps } from "./answer-state.js";
import { fallbackOf, NodeBoundary, renderError, sameSubtree, type NodeProps } from "./node.js";
import { DescriptorsContext, SOURCE_INSIDE, SourceLinesContext, useSourceLines } from "./sources.js";
import type { Catalog, CatalogEntry, ComponentRenderProps, OwnComponents, ProviderValue } from "./types.js";

export { formatCell, formatField, formatNumber, formatPoint, rowsOf, stateOf, type StandardProps, type StandardType } from "@parergon/core/catalog";
export { defineComponent, type ComponentRenderProps, type OwnComponents } from "./types.js";

/** What stands around your components. Each has a plain default, so none can be forgotten and leave a gap. */
export interface AnswerParts {
  /** The words of an answer. They are Markdown: give the renderer your app uses. Default: the text as it is. */
  readonly Text: ComponentType<{ readonly text: string; readonly streaming: boolean }>;
  /** Where something is on its way: a component still streaming in, or a tool that is running. */
  readonly Loading: ComponentType<{ readonly label: string; readonly type?: string | undefined }>;
  /** Where something could not be shown, or the answer stopped early. `text` says what, in words for the reader. */
  readonly Problem: ComponentType<{ readonly text: string }>;
  /** Where figures come from, when your descriptors say so. */
  readonly Source: ComponentType<{ readonly text: string }>;
}

export interface AnswerOptions extends Partial<AnswerParts> {
  /** Your components, by the type each one draws. `Table` is needed; the rest are better than a table. */
  readonly components: OwnComponents & Required<Pick<OwnComponents, "Table">>;
  /** Types of your own, from `defineComponent`. */
  readonly catalog?: Catalog;
}

export type AnswerProps = ParergonMessageProps & HostOptions;

/** What automatic layout may choose, so what must be drawable with a table alone. */
const CONTAINERS = ["Stack", "Row", "Grid", "Card", "Section"] as const;
const AS_TABLE = ["Kpi", "KeyValue", "LineChart", "BarChart", "DonutChart", "Checklist", "Timeline"] as const;

type Column = { readonly key: string; readonly label: string; readonly unit?: string | undefined; readonly align?: "end" };

/** The props of the types in `AS_TABLE`, which have passed their own checks by now. */
interface Said {
  readonly [name: string]: unknown;
  readonly unit?: string;
  readonly title?: string;
  readonly label: string;
  readonly value: string;
  readonly deltaLabel?: string;
  readonly fields?: readonly Column[];
  readonly labelKey: string;
  readonly doneKey?: string;
  readonly dateKey: string;
  readonly labels?: readonly string[];
  readonly x: string;
  readonly xLabel?: string;
  readonly y: readonly string[];
}

/** The same figures as a table's props. */
function asTable({ type, props, bindings, ...rest }: FrameNode): FrameNode {
  const p = props as unknown as Said;
  const column = (key: string, label: string | undefined, more?: object): Column => ({ key, label: label ?? humanize(key), ...more });
  const figure = { unit: p.unit, align: "end" };
  let rows: unknown = p.data ?? p.items;
  let columns: Column[];
  if (type === "Kpi") {
    rows = [{ value: p.value ?? null, delta: p.delta ?? null }];
    columns = [column("value", "Value", figure), ...(p.delta === undefined ? [] : [column("delta", p.deltaLabel ?? "Change", { align: "end" })])];
  } else if (type === "KeyValue") {
    // Each fact has a unit of its own, and a table's column has one, so these are written out here.
    const record = rows as { readonly [key: string]: unknown } | undefined;
    const fields = p.fields ?? Object.keys(record ?? {}).map((key) => column(key, undefined));
    rows = record && fields.map((f) => ({ name: f.label, value: formatField(f.key, record[f.key], f.unit) }));
    columns = [column("name", "Name"), column("value", "Value")];
  } else if (type === "DonutChart") columns = [column(p.label, undefined), column(p.value, undefined, figure)];
  else if (type === "Checklist" || type === "Timeline") columns = [column(p.labelKey, undefined), column(p.doneKey ?? p.dateKey, undefined)];
  else columns = [column(p.x, p.xLabel), ...p.y.map((key, i) => column(key, p.labels?.[i], figure))];
  return {
    ...rest,
    type: "Table",
    props: { caption: p.title ?? p.label ?? "", rows, columns, ...(p.selectKey === undefined ? {} : { selectKey: p.selectKey, defaultSelected: p.defaultSelected }) },
    bindings: bindings.map((b) => ({ ...b, propPointer: b.propPointer.replace(/^\/(data|items|value)(?=\/|$)/, "/rows") })),
  } as FrameNode;
}

const PlainWords = ({ text }: { readonly text: string }) => <p style={{ whiteSpace: "pre-wrap" }}>{text}</p>;
const PlainLoading = ({ label }: { readonly label: string }) => <p role="status">{label}</p>;

/**
 * Makes the component that draws answers with your components. Call it once, outside your components:
 * `const Answer = createAnswer({ components: { Table, Kpi, LineChart } })`, then
 * `<Answer message={text} data={result} descriptors={describeData(result)} />`.
 */
export function createAnswer({ components, catalog: own = {}, Text = PlainWords, Loading = PlainLoading, Problem = PlainWords, Source = PlainWords }: AnswerOptions) {
  const known = [...new Set<StandardType>([...CONTAINERS, ...AS_TABLE, ...(Object.keys(components) as StandardType[]).filter((type) => components[type])])];
  const catalog: Catalog = {
    ...Object.fromEntries(known.flatMap((type) => (components[type] ? [[type, { definition: standardDefinitions[type], component: components[type] as never }]] : []))),
    ...own,
  };
  const registry: Registry = createRegistry([...known.filter((type) => !own[type]).map((type) => standardDefinitions[type]), ...Object.values(own).map((entry) => entry.definition)]);
  type Host = Pick<ProviderValue, "policy" | "actions" | "onDiagnostic"> & { readonly registry: Registry };

  /**
   * Layout puts a chart over a table of the same rows. Where the chart would be a table too, the rows are said
   * once, under the chart's name, but only when that table has every row and field the chart would have shown.
   */
  const twinOf = (frame: Frame, siblings: readonly string[], id: string): string | undefined => {
    const chart = frame.nodes[id];
    if (!chart || chart.status !== "ok" || catalog[chart.type] || !/Chart$/.test(chart.type)) return undefined;
    const { rows, columns } = asTable(chart).props as { readonly rows: unknown; readonly columns: readonly Column[] };
    return siblings.find((other) => {
      const table = frame.nodes[other];
      if (table?.type !== "Table" || table.status !== "ok" || !structuralEqual(table.props["rows"], rows)) return false;
      const there = table.props["columns"] as readonly Column[];
      return columns.every((c) => there.some((t) => t.key === c.key && t.unit === c.unit));
    });
  };

  const Node = memo(function Node({ id, frame, setState, host, caption }: NodeProps & { readonly host: Host; readonly caption?: string | undefined }): ReactNode {
    const node = frame.nodes[id];
    const prefix = useId();
    const action = useNodeActions(node, frame.messageId, host);
    const line = useContext(SourceLinesContext)?.get(id);
    if (!node) return null;
    let entry = catalog[node.type] as CatalogEntry | undefined;
    const words = fallbackOf(entry, node);
    const problem = <Problem text={words ? `${words}: this could not be shown.` : "This could not be shown."} />;
    if (node.status === "degraded") return problem;
    const names = new Map<string, unknown>();
    const twins = new Set(node.children.filter((child) => {
      const twin = twinOf(frame, node.children, child);
      if (twin) names.set(twin, frame.nodes[child]!.props["title"]);
      return twin;
    }));
    const children: ReactNode[] = node.children.filter((child) => !twins.has(child)).map((child) => <Node key={frame.nodes[child]?.stateKey ?? child} id={child} frame={frame} setState={setState} host={host} caption={names.get(child) as string | undefined} />);
    if (node.status === "pending") return [<Loading key="prg-loading" label={words || "Loading"} type={node.type} />, ...children];
    const source = line ? <Source key="prg-from" text={line} /> : null;
    const inside = source && SOURCE_INSIDE.has(node.type);
    if (inside) children.push(source);
    if (!entry && node.children.length > 0) return [...children, inside ? null : source];
    let drawn = caption === undefined ? node : { ...node, props: { ...node.props, caption } };
    if (!entry && (AS_TABLE as readonly string[]).includes(node.type)) {
      drawn = asTable(node);
      entry = catalog["Table"] as CatalogEntry;
    }
    if (!entry) return null;
    const Own = entry.component;
    const props: ComponentRenderProps = {
      node: drawn,
      props: drawn.props as Record<string, unknown>,
      children,
      state: { get: (key) => frame.state[key], set: setState },
      action,
      idPrefix: `prg${prefix.replace(/[^A-Za-z0-9_-]/g, "")}-${node.id}`,
    };
    return (
      <NodeBoundary resetKeys={[node, frame.state, Own]} fallback={problem} onError={(error) => host.onDiagnostic?.(renderError(node.type, error, { messageId: frame.messageId, surfaceId: frame.surfaceId, nodeId: node.id }))}>
        <Own {...props} />
        {inside ? null : source}
      </NodeBoundary>
    );
  }, (a, b) => a.host === b.host && a.caption === b.caption && sameSubtree(a, b));

  function Surface({ part, frame, setState, host }: { readonly part: string; readonly frame: Frame; readonly setState: AnswerState["setState"]; readonly host: Host }) {
    const lines = useSourceLines(frame, registry);
    const set = useCallback((key: string, value: unknown) => setState(part, key, value), [setState, part]);
    return (
      <SourceLinesContext.Provider value={lines}>
        <Node id={frame.rootId} frame={frame} setState={set} host={host} />
      </SourceLinesContext.Provider>
    );
  }

  function Drawn({ answer: { message, text, getFrame, setState }, host, mode = "auto", onDiagnostic, descriptors }: ParergonMessageProps & { readonly answer: AnswerState; readonly host: Host }) {
    const { frames, gaps, streaming } = useAnswerFrames(message, getFrame, { mode, onDiagnostic }, host);
    if (!message) return text ? <Text text={text} streaming={false} /> : null;
    const omitted = <Problem text="Part of this answer could not be shown." />;
    const last = message.parts.reduce((at, part, i) => (part.type === "text" ? i : at), -1);
    return (
      <DescriptorsContext.Provider value={descriptors}>
        {message.parts.map((part, i) => {
          const frame = frames.get(part.id);
          return (
            <Fragment key={part.id}>
              {gaps.has(i) ? omitted : null}
              {part.type === "text" ? <Text text={part.text} streaming={streaming && i === last} /> : null}
              {part.type === "tool" && part.state === "pending" ? <Loading label={`Running ${part.toolName}…`} /> : null}
              {part.type === "tool" && part.state === "error" ? <Problem text={`${part.toolName} failed${part.errorText ? `: ${part.errorText}` : ""}`} /> : null}
              {frame ? <Surface part={part.id} frame={frame} setState={setState} host={host} /> : null}
            </Fragment>
          );
        })}
        {gaps.has(message.parts.length) ? omitted : null}
        {message.status === "error" ? <Problem text={message.error || "This answer stopped early."} /> : null}
        {message.stream === "resync-required" ? <Loading label="Reconnecting…" /> : null}
      </DescriptorsContext.Provider>
    );
  }

  const Snapshot = ({ host, ...props }: ParergonMessageProps & { readonly host: Host }) => <Drawn {...props} host={host} answer={useSnapshot(props, host)} />;
  const Stored = ({ host, ...props }: Extract<ParergonMessageProps, { readonly store: EngineStore }> & { readonly host: Host }) => <Drawn {...props} host={host} answer={useStored(props, host)} />;

  function Answer({ actions, url, cents, onDiagnostic, ...props }: AnswerProps) {
    const said = useHost({ actions, url, cents, onDiagnostic });
    const host = useMemo(() => ({ ...said, registry }), [said.policy, said.actions, said.onDiagnostic]);
    return props.store ? <Stored {...props} host={host} /> : <Snapshot {...props} host={host} />;
  }
  /** For `createEngineStore({ registry })`, so a stream is checked against what will draw it. */
  Answer.registry = registry;
  /** What you connected, for `promptFor` and `questionFor`: a model is told of nothing you cannot draw. */
  Answer.catalog = catalog;
  return Answer;
}
