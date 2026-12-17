/**
 * Other layouts for one answer. Each rewrite changes one thing, says when it may not be used, and is then judged by
 * `differences` and `checkPlan`, neither of which knows how the layout was made.
 */
import type { ComponentNode, DataAnnotations, Surface } from "@parergon/core";
import { resolveProps } from "@parergon/core";
import type { Catalog } from "@parergon/react";
import { checkPlan, type CheckOptions } from "@parergon/react/prompt";
import { differences, factsOf, pickLabel, timeOf, walk, type Addition } from "./facts.js";
import { canonical, RECORD_VERSION, sha256, shapeOf, type Decision, type Step } from "./record.js";

type Row = { readonly [field: string]: unknown };
/** What the question is about. Without it nothing can be ranked or picked out, as nobody said by what. */
export interface Focus {
  readonly by: string;
  readonly pick: "min" | "max";
}

interface Seen {
  readonly node: ComponentNode;
  readonly rows: readonly Row[];
  readonly focus: Focus | undefined;
}
type Props = { readonly [prop: string]: unknown };
type Made = { readonly type: string; readonly props: Props };

export interface Rewrite {
  readonly id: string;
  readonly version: number;
  /** For a person: what it does. */
  readonly says: string;
  readonly from: readonly string[];
  readonly adds?: readonly Addition[];
  readonly reorders?: boolean;
  /** Why it may not be used here, in words. Undefined: it may. */
  readonly unless: (seen: Seen) => string | undefined;
  readonly make: (seen: Seen) => Made;
  /** The new part goes above the old one, and the old one stays. */
  readonly above?: boolean;
}

const text = (v: unknown) => (typeof v === "string" ? v : "");
const strings = (v: unknown) => (Array.isArray(v) ? (v as string[]) : []);
const columnsOf = (p: Props) => (Array.isArray(p["columns"]) ? (p["columns"] as { key: string; label: string; unit?: string }[]) : []);
const unitOf = (unit: unknown) => (typeof unit === "string" ? { unit } : {});
const isDated = (rows: readonly Row[], field: string) => rows.length > 0 && rows.every((r) => timeOf(r[field]) !== undefined);
/** The figures a layout shows, with what each is called. Only these may be ranked or picked by: the rows can hold more than the reader was shown. */
const shownIn = (node: ComponentNode): { readonly [field: string]: string } =>
  Object.fromEntries(node.type === "Table" ? columnsOf(node.props).slice(1).map((c) => [c.key, c.label]) : strings(node.props["y"]).map((f, i) => [f, strings(node.props["labels"])[i] ?? f]));
const unasked = ({ node, focus }: Seen) => (!focus ? "Nobody said what the question is about" : !Object.hasOwn(shownIn(node), focus.by) ? "What the question is about is not shown here" : undefined);
const sourceOf = (node: ComponentNode) => (node.type === "Table" ? "rows" : "data");
const keyOf = (node: ComponentNode): string => (node.type === "Table" ? (columnsOf(node.props)[0]?.key ?? "") : text(node.props["x"]));
/** The same parts, as a chart takes them. */
const asChart = (p: Props) => {
  const [key, ...figures] = columnsOf(p);
  return { title: p["caption"], data: p["rows"], x: key!.key, y: figures.map((c) => c.key), ...unitOf(figures[0]?.unit), labels: figures.map((c) => c.label), xLabel: key!.label };
};
const asTable = (p: Props) => ({
  caption: p["title"],
  rows: p["data"],
  columns: [{ key: text(p["x"]), label: text(p["xLabel"]) || text(p["x"]) }, ...strings(p["y"]).map((key, i) => ({ key, label: strings(p["labels"])[i] ?? key, ...unitOf(p["unit"]), align: "end" }))],
});
const sorted = (source: unknown, focus: Focus) => {
  const { pipe, ...rest } = source as { path: string; pipe?: readonly unknown[] };
  return { ...rest, pipe: [...(pipe ?? []), { sort: { field: focus.by, dir: focus.pick === "max" ? "desc" : "asc" } }] };
};

export const REWRITES: readonly Rewrite[] = [
  {
    id: "line-to-bars", version: 1, says: "Bars in place of the line", from: ["LineChart"],
    unless: ({ node, rows }) => (!isDated(rows, keyOf(node)) ? "The points are not separate days, months or years, so bars would say they are" : rows.length > 24 ? "More than 24 bars cannot be told apart" : undefined),
    make: ({ node }) => ({ type: "BarChart", props: node.props }),
  },
  {
    id: "bars-to-line", version: 1, says: "A line in place of the bars", from: ["BarChart"],
    unless: ({ node, rows }) => (!isDated(rows, keyOf(node)) ? "A line would say there is something between one name and the next" : rows.length < 3 ? "Two points are not a trend" : undefined),
    make: ({ node }) => ({ type: "LineChart", props: node.props }),
  },
  {
    id: "chart-to-table", version: 1, says: "A table in place of the chart", from: ["LineChart", "BarChart"],
    unless: ({ node, rows }) => (rows.some((r) => typeof r[keyOf(node)] !== "string") ? "Its names are numbers, and a table would write them as amounts" : rows.length > 24 ? "More than 24 rows have to be scrolled, and the chart fits" : undefined),
    make: ({ node }) => ({ type: "Table", props: asTable(node.props) }),
  },
  {
    id: "table-to-bars", version: 1, says: "Bars in place of the table", from: ["Table"],
    unless: ({ node, rows }) => {
      const [key, ...figures] = columnsOf(node.props);
      if (key?.unit) return "Its names have a unit, and a chart has no place for it";
      if (rows.some((r) => typeof r[keyOf(node)] !== "string")) return "Its names are numbers, and a chart would write them another way";
      if (rows.length > 12 || figures.length > 3 || figures.length === 0) return "There is too much in it, or too little, for bars";
      if (figures.some((c) => rows.some((r) => typeof r[c.key] === "string"))) return "It has words in it that bars would leave out";
      return new Set(figures.map((c) => c.unit)).size > 1 ? "Its columns are in different units, which cannot share a scale" : undefined;
    },
    make: ({ node }) => ({ type: "BarChart", props: asChart(node.props) }),
  },
  {
    id: "in-order", version: 1, says: "The rows in order of what was asked about", from: ["Table", "BarChart"], reorders: true,
    unless: ({ node, rows, focus }) => (unasked({ node, rows, focus }) ?? (isDated(rows, keyOf(node)) ? "They are in order of time, and that would be lost" : !rows.every((r) => typeof r[focus!.by] === "number") ? "Some rows have no figure to be placed by" : undefined)),
    make: ({ node, focus }) => ({ type: node.type, props: { ...node.props, [sourceOf(node)]: sorted(node.props[sourceOf(node)], focus!) } }),
  },
  {
    id: "bars-to-donut", version: 1, says: "A donut, which adds a total and shares", from: ["BarChart"], adds: ["share", "total"],
    unless: ({ node, rows }) => {
      const field = strings(node.props["y"]);
      if (field.length !== 1) return "A donut shows one figure for each name";
      if (isDated(rows, keyOf(node))) return "Months are not parts of one thing to be compared by size";
      if (rows.length > 6) return "More than six slices cannot be told apart";
      if (!rows.every((r) => typeof r[field[0]!] === "number" && (r[field[0]!] as number) > 0)) return "Something missing, zero or below zero has no slice";
      // Beside its slices it writes $12.4K for $12,350.
      const short = rows.map((r) => (r[field[0]!] as number).toPrecision(3));
      return new Set(short).size < new Set(rows.map((r) => r[field[0]!])).size ? "It shortens figures, and two of them would read the same" : undefined;
    },
    make: ({ node: { props } }) => ({ type: "DonutChart", props: { title: props["title"], data: props["data"], label: props["x"], value: strings(props["y"])[0], ...unitOf(props["unit"]) } }),
  },
  {
    id: "side-by-side", version: 1, says: "Two figures back to back for each name", from: ["BarChart"],
    unless: ({ node, rows }) => {
      const fields = strings(node.props["y"]);
      if (fields.length !== 2) return "It takes two figures for each name";
      return rows.every((r) => fields.every((f) => typeof r[f] === "number")) ? undefined : "A row that lacks one of the two would be left out";
    },
    make: ({ node: { props } }) => {
      const [left, right] = strings(props["y"]);
      return { type: "Versus", props: { title: props["title"], data: props["data"], name: props["x"], left, right, leftLabel: strings(props["labels"])[0] ?? left, rightLabel: strings(props["labels"])[1] ?? right, ...unitOf(props["unit"]) } };
    },
  },
  {
    id: "pick-first", version: 1, says: "The first by one measure, named above the rest", from: ["Table", "BarChart"], adds: ["pick"], above: true,
    unless: ({ node, rows, focus }) => unasked({ node, rows, focus }) ?? (isDated(rows, keyOf(node)) || rows.length < 2 ? "There is nothing to pick between" : undefined),
    make: ({ node, focus }) => {
      const unit = node.type === "Table" ? columnsOf(node.props).find((c) => c.key === focus!.by)?.unit : node.props["unit"];
      return { type: "Verdict", props: { label: pickLabel(focus!.pick, shownIn(node)[focus!.by]!), data: node.props[sourceOf(node)], name: keyOf(node), by: focus!.by, pick: focus!.pick, ...unitOf(unit) } };
    },
  },
];

export interface VariantOptions extends Omit<CheckOptions, "data"> {
  readonly catalog: Catalog;
  readonly data: unknown;
  readonly focus?: Focus;
  /** How many rewrites deep to go. Default 1, which is what a fair test compares: one change at a time. */
  readonly depth?: number;
  /** The most layouts to keep. Default 12. */
  readonly max?: number;
}

export interface Variant {
  readonly decision: Decision;
  readonly surface: Surface;
}

export interface Refused {
  readonly rewrite: string;
  /** The layout it was tried on. */
  readonly on: string;
  readonly part: number;
  readonly why: string;
}

export interface Variants {
  /** The layout it all began with. Undefined when that one is itself refused, and then there are no others. */
  readonly root: Variant | undefined;
  readonly others: readonly Variant[];
  readonly refused: readonly Refused[];
  readonly problems: readonly string[];
}

const rowsFor = (node: ComponentNode, data: unknown, annotations: DataAnnotations | undefined): Row[] => {
  const held = resolveProps(node.props as Props, data, annotations).props[sourceOf(node)];
  return Array.isArray(held) ? held.filter((r): r is Row => typeof r === "object" && r !== null) : [];
};

/** The surface with one rewrite done to one part. */
function applied(surface: Surface, node: ComponentNode, made: Made, above: boolean): Surface {
  if (!above) return { ...surface, nodes: { ...surface.nodes, [node.id]: { ...node, type: made.type, props: made.props as ComponentNode["props"] } } };
  const free = (base: string) => { let id = base; while (surface.nodes[id]) id += "-"; return id; };
  const [group, first] = [free(`${node.id}-group`), free(`${node.id}-first`)];
  const nodes = Object.fromEntries(Object.entries(surface.nodes).map(([id, n]) => [id, n.children?.includes(node.id) ? { ...n, children: n.children.map((c) => (c === node.id ? group : c)) } : n]));
  return {
    ...surface,
    rootId: surface.rootId === node.id ? group : surface.rootId,
    nodes: { ...nodes, [group]: { id: group, type: "Stack", props: {}, children: [first, node.id] }, [first]: { id: first, type: made.type, props: made.props as ComponentNode["props"] } },
  };
}

export async function variantsOf(surface: Surface, options: VariantOptions): Promise<Variants> {
  const { catalog, data, annotations, focus, depth = 1, max = 12 } = options;
  const problems = checkPlan(surface, catalog, options);
  if (problems.length > 0) return { root: undefined, others: [], refused: [], problems };
  const facts = factsOf(surface, data, annotations);
  const rootId = await sha256(canonical(surface));
  const record = (id: string, s: Surface, parent: Decision | undefined, step: Step | undefined): Decision => {
    const how = step && REWRITES.find((r) => r.id === step.rewrite)!;
    return {
      version: RECORD_VERSION, id, parent: parent?.id, root: rootId, steps: [...(parent?.steps ?? []), ...(step ? [step] : [])],
      layout: walk(s).map(({ node, depth: d }) => ({ type: node.type, depth: d })), shape: shapeOf(surface, data),
      adds: [...new Set([...(parent?.adds ?? []), ...(how?.adds ?? [])])].sort(), reorders: (parent?.reorders ?? false) || (how?.reorders ?? false),
      facts: facts.told.length,
    };
  };
  const root: Variant = { decision: record(rootId, surface, undefined, undefined), surface };
  const found = new Map([[rootId, root]]);
  const refused: Refused[] = [];
  let edge = [root];
  for (let level = 0; level < depth && edge.length > 0; level++) {
    const next: Variant[] = [];
    for (const from of edge) {
      for (const [part, { node }] of walk(from.surface).entries()) {
        for (const rewrite of REWRITES.filter((r) => r.from.includes(node.type))) {
          const no = (why: string) => void refused.push({ rewrite: rewrite.id, on: from.decision.id, part, why });
          const seen: Seen = { node, rows: rowsFor(node, data, annotations), focus };
          const reason = rewrite.above && rewrite.adds?.some((x) => from.decision.adds.includes(x)) ? "It has been done once already" : rewrite.unless(seen);
          if (reason) { no(reason); continue; }
          const made = applied(from.surface, node, rewrite.make(seen), rewrite.above === true);
          const id = await sha256(canonical(made));
          if (found.has(id)) continue;
          const decision = record(id, made, from.decision, { rewrite: rewrite.id, version: rewrite.version, part });
          // Always against the root, so that small losses cannot add up along the way.
          const wrong = [...differences(facts, factsOf(made, data, annotations), decision), ...checkPlan(made, catalog, options)];
          if (wrong.length > 0) { no(wrong[0]!); continue; }
          if (found.size > max) { no(`There are already ${max} others`); continue; }
          const variant: Variant = { decision, surface: made };
          found.set(id, variant);
          next.push(variant);
        }
      }
    }
    edge = next;
  }
  return { root, others: [...found.values()].slice(1), refused, problems: [] };
}

/** Makes a layout again from its record, and refuses to if it does not come out the same. */
export async function replay(surface: Surface, decision: Decision, options: VariantOptions): Promise<Variant | undefined> {
  if (decision.version !== RECORD_VERSION || (await sha256(canonical(surface))) !== decision.root) return undefined;
  let made = surface;
  for (const step of decision.steps) {
    const rewrite = REWRITES.find((r) => r.id === step.rewrite && r.version === step.version);
    const node = walk(made)[step.part]?.node;
    if (!rewrite || !node || !rewrite.from.includes(node.type)) return undefined;
    const seen: Seen = { node, rows: rowsFor(node, options.data, options.annotations), focus: options.focus };
    if (rewrite.unless(seen)) return undefined;
    made = applied(made, node, rewrite.make(seen), rewrite.above === true);
  }
  return (await sha256(canonical(made))) === decision.id ? { decision, surface: made } : undefined;
}
