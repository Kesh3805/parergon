/**
 * What a layout tells its reader, as a list of facts, worked out from what the component draws and not from how the
 * layout was made. Two layouts of one answer are compared by these lists, so a rewrite cannot vouch for itself.
 *
 * Facts hold values. They are compared and thrown away: no record keeps one.
 */
import { canonicalStringify, resolveProps, type ComponentNode, type DataAnnotations, type Surface } from "@parergon/core";

/** Something a layout says that the one it came from left to the reader. It is true, and it is not the same page. */
export type Addition = "pick" | "share" | "total";

export interface Facts {
  /** Row, field, value and unit of every figure and word, a title or a name for each label, sorted. */
  readonly told: readonly string[];
  /** The rows in the order they are read, for each part that has any. */
  readonly order: readonly (readonly string[])[];
  readonly adds: readonly Addition[];
  /** What it says again, such as the row it names first. Each has to be something the layout it came from says. */
  readonly repeats: readonly Repeat[];
}
interface Repeat {
  readonly cell: string;
  /** The words over it, the field they speak of, and which end of it was taken. */
  readonly label: string;
  readonly field: string;
  readonly pick: string;
}

type Row = { readonly [field: string]: unknown };
interface Told { told: string[]; order?: string[]; adds?: Addition[]; repeats?: Repeat[] }

const isRecord = (v: unknown): v is Row => typeof v === "object" && v !== null && !Array.isArray(v);
const rowsIn = (v: unknown): Row[] => (Array.isArray(v) ? v.filter(isRecord) : []);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const isFigure = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

const fact = (...parts: unknown[]) => JSON.stringify(parts);
const named = (field: unknown, label: unknown) => fact("name", field, label ?? field);
/** What names the rows can have a unit of its own, as a distance does. */
const keyed = (field: unknown, label: unknown, unit?: unknown) => fact("key", field, label ?? field, unit ?? null);
/** The words a pick may stand under. Anything else would be a claim. */
export const pickLabel = (pick: unknown, heading: string) => `${pick === "min" ? "Lowest" : "Highest"} ${heading.charAt(0).toLowerCase()}${heading.slice(1)}`;
/** A missing figure is a fact too: the reader is told there is none. A unit on a word says nothing. */
const cell = (row: unknown, field: unknown, value: unknown, unit: unknown) => fact("cell", row, field, value ?? null, typeof value === "string" ? null : (unit ?? null));

function chart(p: Row): Told {
  const rows = rowsIn(p["data"]);
  const x = p["x"] as string;
  const fields = list(p["y"]) as string[];
  const labels = list(p["labels"]);
  return {
    told: [fact("title", p["title"]), keyed(x, p["xLabel"]), ...fields.map((f, i) => named(f, labels[i])), ...rows.flatMap((r) => fields.map((f) => cell(r[x], f, r[f], p["unit"])))],
    order: rows.map((r) => fact(r[x])),
  };
}

const READ: { readonly [type: string]: (props: Row) => Told } = {
  LineChart: chart,
  BarChart: chart,
  Table(p) {
    const rows = rowsIn(p["rows"]);
    const [first, ...rest] = list(p["columns"]).filter(isRecord);
    const key = first?.["key"] as string;
    return {
      told: [fact("title", p["caption"]), keyed(first?.["key"], first?.["label"], first?.["unit"]), ...rest.map((c) => named(c["key"], c["label"])), ...rows.flatMap((r) => rest.map((c) => cell(r[key], c["key"], r[c["key"] as string], c["unit"])))],
      order: rows.map((r) => fact(r[key])),
    };
  },
  DonutChart(p) {
    const [label, value] = [p["label"] as string, p["value"] as string];
    // A slice needs a size, so a row with none, or with less than nothing, is not drawn.
    const rows = rowsIn(p["data"]).filter((r) => isFigure(r[value]) && (r[value] as number) > 0);
    return { told: [fact("title", p["title"]), keyed(label, undefined), named(value, undefined), ...rows.map((r) => cell(r[label], value, r[value], p["unit"]))], order: rows.map((r) => fact(r[label])), adds: ["share", "total"] };
  },
  Versus(p) {
    const [name, left, right] = [p["name"] as string, p["left"] as string, p["right"] as string];
    // It leaves out a row that lacks either side.
    const rows = rowsIn(p["data"]).filter((r) => isFigure(r[left]) && isFigure(r[right]));
    return { told: [fact("title", p["title"]), keyed(name, undefined), named(left, p["leftLabel"]), named(right, p["rightLabel"]), ...rows.flatMap((r) => [cell(r[name], left, r[left], p["unit"]), cell(r[name], right, r[right], p["unit"])])], order: rows.map((r) => fact(r[name])) };
  },
  Verdict(p) {
    const [name, by] = [p["name"] as string, p["by"] as string];
    const rows = rowsIn(p["data"]).filter((r) => isFigure(r[by]));
    const best = Math[p["pick"] === "min" ? "min" : "max"](...rows.map((r) => r[by] as number));
    return { told: [], adds: ["pick"], repeats: rows.filter((r) => r[by] === best).map((r) => ({ cell: cell(r[name], by, best, p["unit"]), label: String(p["label"]), field: by, pick: String(p["pick"]) })) };
  },
  Stack: () => ({ told: [] }),
};

/** The parts of a surface in reading order. */
export function walk(surface: Surface): { readonly node: ComponentNode; readonly depth: number }[] {
  const out: { node: ComponentNode; depth: number }[] = [];
  const seen = new Set<string>();
  const visit = (id: string, depth: number) => {
    const node = surface.nodes[id];
    if (!node || seen.has(id)) return;
    seen.add(id);
    out.push({ node, depth });
    for (const child of node.children ?? []) visit(child, depth + 1);
  };
  visit(surface.rootId, 0);
  return out;
}

export function factsOf(surface: Surface, data: unknown, annotations?: DataAnnotations): Facts {
  const told: string[] = [];
  const order: string[][] = [];
  const adds = new Set<Addition>();
  const repeats: Repeat[] = [];
  for (const { node } of walk(surface)) {
    const read = READ[node.type];
    const props = resolveProps(node.props as Row, data, annotations).props as Row;
    // A part nobody described here is one fact: it has to stay exactly as it was.
    const said = read ? read(props) : { told: [fact("part", node.type, canonicalStringify(node.props))] };
    told.push(...said.told);
    if (said.order && said.order.length > 0) order.push(said.order);
    for (const a of said.adds ?? []) adds.add(a);
    repeats.push(...(said.repeats ?? []));
  }
  return { told: told.sort(), order, adds: [...adds].sort(), repeats };
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH = /^(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sept?(ember)?|oct(ober)?|nov(ember)?|dec(ember)?)\.?$/i;
/** Where a name stands in time, as something that sorts. Undefined for one that is not a time. */
export function timeOf(name: unknown): string | undefined {
  if (typeof name !== "string") return undefined;
  if (/^\d{4}(-\d\d){0,2}$/.test(name)) return name;
  return MONTH.test(name) ? String(MONTHS.indexOf(name.slice(0, 3).toLowerCase())).padStart(2, "0") : undefined;
}
const timesIn = (order: readonly string[]) => order.map((v) => timeOf((JSON.parse(v) as unknown[])[0]));
const inTime = (order: readonly string[]) => order.length > 1 && timesIn(order).every((t) => t !== undefined);
const rises = (order: readonly string[]) => timesIn(order).every((t, i, all) => i === 0 || all[i - 1]! <= t!);

/**
 * What is wrong with calling `next` the same answer as `from`. Empty when every fact is kept, none is new, and
 * whatever is new or moved was declared. This says nothing of how either one reads: that is what a trial is for.
 */
export function differences(from: Facts, next: Facts, declared: { readonly adds?: readonly Addition[]; readonly reorders?: boolean } = {}): string[] {
  const wrong: string[] = [];
  const count = (told: readonly string[]) => told.reduce((m, f) => m.set(f, (m.get(f) ?? 0) + 1), new Map<string, number>());
  const [had, has] = [count(from.told), count(next.told)];
  const lost = [...had].filter(([f, n]) => (has.get(f) ?? 0) < n).length;
  const gained = [...has].filter(([f, n]) => (had.get(f) ?? 0) < n).length;
  // The facts themselves are not repeated: this text is kept, and they are the reader's data.
  if (lost > 0) wrong.push(`It leaves out ${lost} of the things the first layout says`);
  if (gained > 0) wrong.push(`It says ${gained} ${gained === 1 ? "thing" : "things"} the first layout does not`);
  const headings = from.told.map((f) => JSON.parse(f) as unknown[]).filter((f) => f[0] === "name");
  const invented = next.repeats.filter((r) => !from.told.includes(r.cell) || !headings.some((h) => h[1] === r.field && pickLabel(r.pick, String(h[2])) === r.label));
  if (invented.length > 0) wrong.push("It picks something out by a figure, or under words, that the first layout does not have");
  const undeclared = next.adds.filter((a) => !from.adds.includes(a) && !declared.adds?.includes(a));
  if (undeclared.length > 0) wrong.push(`It adds a ${undeclared.join(" and a ")} and does not say so`);
  if (JSON.stringify(from.order) !== JSON.stringify(next.order) && lost + gained === 0) {
    if (from.order.some((o) => inTime(o) && rises(o)) && next.order.some((o) => inTime(o) && !rises(o))) wrong.push("The rows are in order of time, and it breaks that order");
    else if (!declared.reorders) wrong.push("It puts the rows in another order and does not say so");
  }
  return wrong;
}
