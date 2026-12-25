/**
 * The interface for an answer: chosen from what was asked and what was found, with fixed rules.
 *
 * The figures were worked out by `run` and are handed on as data of their own, so every card is bound to them as it
 * would be to a tool's result. A renderer needs nothing new: this is a surface like any other.
 */
import { formatPoint } from "../catalog/format.js";
import type { ComponentNode, Surface } from "../protocol/types.js";
import type { Ask } from "./ask.js";
import { alike as onOneScale, otherOf, sayBeside } from "./beside.js";
import { run, type Found, type Result } from "./run.js";
import type { Line } from "./split.js";
import { figureLabel, fitted, labelIn, lower, rowsIn, sayAnswer, sayTime, sized, title } from "./say.js";
import { figure, type Sheet } from "./sheet.js";

export interface Drawn {
  /** The answer in a sentence or two. */
  readonly text: string;
  /** Nothing when the sentence says it all. */
  readonly surface?: Surface;
  readonly data: Readonly<Record<string, unknown>>;
}
const MOST_BARS = 12;
const PARTS = 6;
const FEW_COLUMNS = 6;
/** More rows than anyone reads down, and a page that never ends. */
const MOST_ROWS = 100;

export function drawAnswer(ask: Ask, sheet: Sheet, found: Found, id = "answer", /** The same without `top`, when the rows are in a database. */ untopped?: Result, /** By what stands beside it. */ other?: Result, split?: readonly Line[]): Drawn {
  const measure = typeof ask.of === "string" ? sheet.columns.find((c) => c.key === ask.of) : undefined;
  // Nothing sold in a month is 0. The average of nothing is not.
  const none = ask.how === "count" || ask.how === "distinct" || (ask.how === "sum" && (measure ? measure.adds === "sum" : !(typeof ask.of === "object" && "over" in ask.of))) ? 0 : null;
  const last = ((found.items ?? []).filter((i) => !found.short?.some((s) => s.name === i.name)).at(-1) ?? found.items?.at(-1))?.name;
  const lines = split?.flatMap(({ name, found: f }) => (f.ok ? [{ name, values: (found.items ?? []).map((i) => { const at = f.items?.find((x) => x.name === i.name); return at ? at.value : none; }) }] : [])).sort((a, b) => { const i = (found.items ?? []).findIndex((x) => x.name === last); const all = (r: typeof a) => r.values.reduce<number>((n, v) => n + (v ?? 0), 0); const [x, y] = [a.values[i] ?? -Infinity, b.values[i] ?? -Infinity]; return x === y ? all(b) - all(a) || String(a.name).localeCompare(String(b.name)) : y - x; });
  const drawn = lines && lines.length > 1 && lines.length === split!.length ? lines : undefined;
  let text = sayAnswer(ask, sheet, found, drawn);
  const few = <T>(list: readonly T[]): readonly T[] => {
    if (list.length <= MOST_ROWS) return list;
    text += ` The first ${MOST_ROWS} are shown.`;
    return list.slice(0, MOST_ROWS);
  };
  const nodes: Record<string, ComponentNode> = {};
  const add = (type: string, props: Record<string, unknown>, children?: readonly string[]): string => {
    const key = `${type.toLowerCase()}${Object.keys(nodes).length}`;
    nodes[key] = { id: key, type, props: Object.fromEntries(Object.entries(props).filter(([, v]) => v !== undefined)), ...(children ? { children } : {}) };
    return key;
  };
  const by = sheet.columns.find((c) => c.key === ask.by);
  // "Which is the highest" is answered in the sentence, and shown among the rest: a first place says little on its own.
  const { top, ...whole } = ask;
  const beside = ask.want === "rank" && ask.by && top === 1 && !ask.having?.length ? (sheet.held === undefined ? run(whole, sheet) : untopped) : undefined;
  const all = (beside?.ok && beside.items && beside.items.length > 1 && beside.items.length <= MOST_BARS ? beside.items : found.items) ?? [];
  const size = sized(found.unit, ask.want === "change" ? all.flatMap((i) => [i.before, i.after]) : all.length ? all.map((i) => i.value) : [found.value]);
  const fit = (n: number | null | undefined) => (n === null || n === undefined ? null : fitted(n, size, ask));
  const unit = size.unit;
  const name = title(ask, sheet);
  const label = by?.label ?? "Name";
  const data: Record<string, unknown> = {};
  const done = (root: string | undefined): Drawn => ({ text, data, ...(root ? { surface: { id, revision: 0, rootId: root, nodes } } : {}) });
  const kpi = (what: string) => {
    data["value"] = fit(found.value);
    return add("Kpi", { label: what, value: { path: "/value" }, unit });
  };

  const second = otherOf(ask);
  // Two meanings are told apart from the first word on.
  if (second && other && ask.by && all.length) text = `By ${ask.beside!.instead}, ${text.replace(/^(Of what|Nothing|No) /, (m) => m.toLowerCase())}`;
  // Those asked for, and whoever comes first by the other meaning.
  const every = second && top !== undefined ? (sheet.held === undefined ? run(whole, sheet) : untopped) : found;
  if (second && other) text += ` ${sayBeside(ask, every?.ok ? every : found, other)}`;
  if (second && other?.ok && !found.mixed && !other.mixed) {
    const names = [ask.beside!.instead, ask.beside!.name].map((n) => n[0]!.toUpperCase() + n.slice(1));
    const alike = onOneScale(ask, found, other);
    const two = alike ? sized(found.unit, [...all, ...(other.items ?? [])].map((i) => i.value).concat(ask.by ? [] : [found.value ?? null, other.value ?? null])) : undefined;
    const sizes = [two ?? size, two ?? sized(other.unit, other.items?.length ? other.items.map((i) => i.value) : [other.value])];
    const put = (n: number | null | undefined, i: 0 | 1) => (n === null || n === undefined ? null : fitted(n, sizes[i]!, i ? second : ask));
    if (!ask.by) {
      data["value"] = put(found.value, 0);
      data["other"] = put(other.value, 1);
      return done(add("Grid", { columns: 2 }, [add("Kpi", { label: names[0], value: { path: "/value" }, unit: sizes[0]!.unit }), add("Kpi", { label: names[1], value: { path: "/other" }, unit: sizes[1]!.unit })]));
    }
    const lead = other.items?.filter((i) => i.value !== null).reduce<number | undefined>((m, i) => (m === undefined ? i.value! : (ask.order === "asc" ? Math.min : Math.max)(m, i.value!)), undefined);
    const extra = (other.items ?? []).filter((i) => i.value !== null && i.value === lead && !all.some((x) => x.name === i.name)).slice(0, 3);
    const rows = [...all, ...extra.map((i) => (every?.ok ? every.items?.find((x) => x.name === i.name) : undefined) ?? { ...i, value: null })];
    data["items"] = few(rows).map((i) => ({ name: i.name, value: put(i.value, 0), other: put(other.items?.find((x) => x.name === i.name)?.value, 1) }));
    const caption = `${names[0]} and ${ask.beside!.name} by ${lower(label)}`;
    const columns = [{ key: "name", label }, ...["value", "other"].map((key, i) => ({ key, label: names[i], unit: sizes[i]!.unit, align: "end" }))];
    const full = (data["items"] as readonly { value: unknown; other: unknown }[]).every((i) => i.value !== null && i.other !== null);
    // The chart opens its own figures. A table is for what bars cannot show: two units, a gap, or many things.
    if (alike && full && rows.length > 1 && rows.length <= MOST_BARS) return done(add("BarChart", { title: caption, data: { path: "/items" }, x: "name", y: ["value", "other"], labels: names, unit: sizes[0]!.unit }));
    return done(add("Table", { caption, rows: { path: "/items" }, rowKey: "name", columns }));
  }

  if (ask.want === "rows") {
    if (!all.length) return done(undefined);
    const cents = sheet.columns.filter((c) => c.unit?.endsWith("/100"));
    data["rows"] = few(all).map((i) => {
      const row = sheet.rows[sheet.at.indexOf(i.rows[0]!)]!;
      return cents.length ? { ...row, ...Object.fromEntries(cents.map((c) => [c.key, ((n) => (n === undefined ? null : n / 100))(figure(row[c.key]))])) } : row;
    });
    const named = new Set([...(ask.show ?? []), ...(typeof ask.of === "string" ? [ask.of] : []), ...(ask.where ?? []).flatMap((c) => (typeof c.field === "string" ? [c.field] : []))]);
    const usable = sheet.columns.filter((c) => c.role !== "other" && c.role !== "text");
    const lead = usable[0];
    const shown = ask.show?.length ? usable.filter((c) => c === lead || named.has(c.key)) : [...usable].sort((a, b) => Number(b === lead) - Number(a === lead) || Number(named.has(b.key)) - Number(named.has(a.key))).slice(0, FEW_COLUMNS).sort((a, b) => usable.indexOf(a) - usable.indexOf(b));
    return done(add("Table", { caption: name, rows: { path: "/rows" }, columns: shown.map((c) => ({ key: c.key, label: figureLabel(c.key, sheet), align: c.role === "measure" ? "end" : "start", ...(c.unit?.endsWith("/100") ? (c.unit === "/100" ? {} : { unit: c.unit.slice(0, -4) }) : c.unit ? { unit: c.unit } : c.role === "time" && typeof sheet.rows[0]?.[c.key] === "number" ? { unit: "epoch" } : {}) })) }));
  }

  if (!ask.by || ask.tally) {
    if (found.value === null || found.value === undefined) return done(undefined);
    if (ask.want === "change") {
      data["value"] = fit(found.after);
      data["change"] = fit(found.value);
      return done(add("Kpi", { label: ask.to && "key" in ask.to ? figureLabel(ask.to.key, sheet) : labelIn(ask, sheet), value: { path: "/value" }, unit, /* "+3%" beside a rate reads as 3% more. The sentence says points. */ delta: unit === "%" || unit === "ratio" ? undefined : { path: "/change" }, deltaLabel: unit === "%" || unit === "ratio" ? undefined : `from ${ask.from && "span" in ask.from ? sayTime(ask.from.span) : lower(figureLabel(ask.from?.key, sheet))}` }));
    }
    return done(kpi(name));
  }

  if (!all.length) return done(undefined);
  // A month that has only begun is said in the sentence. As the end of a line it would be a fall that has not happened.
  const begun = ask.want === "trend" && all.length > 3 && found.short?.some((s) => s.until !== undefined && s.name === all.at(-1)!.name);
  data["items"] = (begun ? all.slice(0, -1) : ask.want === "trend" ? all : few(all)).map((i) => ({ name: i.name, value: fit(i.value), ...(ask.want === "change" ? { before: fit(i.before), after: fit(i.after) } : {}), ...(ask.want === "share" ? { share: i.share === null || i.share === undefined ? null : Math.round(i.share * 1000) / 10 } : {}) }));
  if (drawn) {
    const size = sized(found.unit, drawn.flatMap((l) => l.values));
    const rows = (begun ? all.slice(0, -1) : all).map((i, n) => ({ name: i.name, ...Object.fromEntries(drawn.map((l, k) => [`line${k}`, l.values[n] === null ? null : fitted(l.values[n]!, size, ask)])) }));
    data["items"] = rows;
    const keys = drawn.map((_, k) => `line${k}`);
    const names = drawn.map((l) => formatPoint(l.name));
    if (rows.length >= 3 && drawn.every((l) => l.values.every((v) => v !== null))) return done(add("LineChart", { title: name, data: { path: "/items" }, x: "name", y: keys, labels: names, unit: size.unit }));
    data["items"] = few(rows);
    return done(add("Table", { caption: name, rows: { path: "/items" }, rowKey: "name", columns: [{ key: "name", label }, ...keys.map((key, k) => ({ key, label: names[k], unit: size.unit, align: "end" }))] }));
  }
  const known = all.filter((i) => i.value !== null);
  const items = { path: "/items" };
  const table = (columns: readonly Record<string, unknown>[], caption = name) => add("Table", { caption, rows: items, rowKey: "name", columns: [{ key: "name", label }, ...columns.map((c) => ({ align: "end", ...c }))] });

  if (found.mixed) return done(table(ask.want === "change" ? [{ key: "before", label: "Before" }, { key: "after", label: "After" }, { key: "value", label: "Change" }] : [{ key: "value", label: labelIn(ask, sheet) }]));
  if (ask.want === "change") {
    const say = (e: NonNullable<Ask["from"]>) => ("key" in e ? figureLabel(e.key, sheet) : sayTime(e.span));
    const [early, late] = [say(ask.from!), say(ask.to!)];
    const columns = [{ key: "before", label: early, unit }, { key: "after", label: late, unit }, { key: "value", label: "Change", unit }];
    // One thing that moved is said in full by its row.
    if (known.length < 2 || known.length > MOST_BARS) return done(table(columns));
    const rows = table(columns, `${early} and ${ask.to && "key" in ask.to ? lower(late) : late}`);
    return done(add("Card", {}, [add("BarChart", { title: name, data: items, x: "name", y: ["value"], labels: ["Change"], unit }), rows]));
  }
  if (ask.want === "trend" && known.length >= 3 && known.length === all.length) return done(add("LineChart", { title: name, data: items, x: "name", y: ["value"], labels: [labelIn(ask, sheet)], unit }));
  // One name and its figure: the sentence has both, and the card holds the figure.
  if (all.length === 1 && known.length === 1 && ask.want === "share" && all[0]!.share != null) {
    data["value"] = Math.round(all[0]!.share * 1000) / 10;
    return done(add("Kpi", { label: `${formatPoint(all[0]!.name)}, share of ${ask.how === "count" ? rowsIn(ask, sheet) : lower(labelIn(ask, sheet))}`, value: { path: "/value" }, unit: "%" }));
  }
  if (all.length === 1 && known.length === 1) {
    data["value"] = fit(all[0]!.value);
    return done(add("Kpi", { label: `${formatPoint(all[0]!.name)}, ${name.replace(/ by .*$/, "").replace(/^./, (c) => c.toLowerCase())}`, value: { path: "/value" }, unit }));
  }
  if (ask.want === "share") {
    // Slices are of a whole that is known, and none of them is less than nothing.
    if (known.length === all.length && all.length >= 2 && all.length <= PARTS && all.length === found.of && known.every((i) => i.value! > 0)) return done(add("DonutChart", { title: name, data: items, label: "name", value: "value", unit }));
    return done(table([{ key: "value", label: labelIn(ask, sheet), unit }, { key: "share", label: "Share", unit: "%" }]));
  }
  if (known.length >= 2 && all.length <= MOST_BARS && known.length === all.length) {
    const ordered = ask.order === "desc" && ask.how !== "count" && known.every((i) => i.value! >= 0);
    return done(ordered ? add("Ranking", { title: name, data: items, label: "name", value: "value", unit }) : add("BarChart", { title: name, data: items, x: "name", y: ["value"], labels: [ask.how === "count" ? "Number" : labelIn(ask, sheet)], unit }));
  }
  return done(table([{ key: "value", label: ask.how === "count" ? "Number" : labelIn(ask, sheet), unit }]));
}
