/** What was understood, part by part, and where one could go from there. Each is a whole ask: no model is needed to follow it. */
import type { Ask } from "./ask.js";
import { run, whenOf, type Result } from "./run.js";
import { besideOf } from "./beside.js";
import { beforeOf, dateName, figureLabel, lower, sayCondition, title, sayHaving, sayTime, unitOf } from "./say.js";
import { datesOf, isAbsent, type Column, type Sheet, type Sheets } from "./sheet.js";
import { MOST_LINES, namesOf } from "./split.js";
import { daysIn } from "./time.js";

export interface Part {
  readonly text: string;
  /** The same ask without this part. */
  readonly without: Ask;
}
export interface Step {
  readonly text: string;
  readonly ask: Ask;
  /** The meaning it picks, for a word that has more than one. */
  readonly reading?: string;
}
const drop = <K extends keyof Ask>(ask: Ask, ...keys: K[]): Ask => {
  const rest = { ...ask };
  for (const k of keys) delete (rest as Partial<Record<keyof Ask, unknown>>)[k];
  return rest;
};

/** The parts a reader could take away: what narrows the answer, one by one. */
export function partsOfAsk(ask: Ask, sheet: Sheet): Part[] {
  const lists = <T>(key: "having", list: readonly T[], say: (x: T) => string): Part[] => list.map((x, i) => ({ text: say(x), without: list.length === 1 ? drop(ask, key) : ({ ...ask, [key]: list.filter((_, n) => n !== i) } as Ask) }));
  // A defined word is one part, however many conditions it stands for. What a figure is made of is no part to take away.
  const terms = ask.terms ?? [];
  const own = (ask.where ?? []).filter((c) => !c.term);
  const less = (keep: readonly unknown[]): Ask => { const where = (ask.where ?? []).filter((c) => keep.includes(c)); return where.length ? { ...ask, where } : drop(ask, "where"); };
  return [
    ...terms.map((t) => { const left = less((ask.where ?? []).filter((c) => c.term !== t)); return { text: t, without: terms.length === 1 ? drop(left, "terms") : { ...left, terms: terms.filter((x) => x !== t) } }; }),
    ...own.map((c) => ({ text: sayCondition(c, sheet), without: less((ask.where ?? []).filter((x) => x !== c)) })),
    ...lists("having", ask.having ?? [], (h) => sayHaving(h, unitOf(ask.of, sheet), lower(sheet.label === "Results" ? "rows" : sheet.label))),
    ...(ask.split ? [{ text: `each ${lower(figureLabel(ask.split, sheet))}`, without: drop(ask, "split") }] : []),
    ...(ask.beside ? [{ text: `beside ${ask.beside.name}`, without: drop(ask, "beside") }] : []),
    ...(ask.among ? [{ text: `only ${ask.among.top ? `the ${ask.among.order === "asc" ? "lowest" : "highest"} ${ask.among.top}` : "some"}`, without: drop(ask, "among") }] : []),
    // The first of a ranking is drawn among the rest, so there is nothing to take away.
    ...(ask.top !== undefined && ask.top > 1 && ask.by ? [{ text: `${ask.order === "asc" ? "lowest" : "highest"} ${ask.top === 1 ? "one" : ask.top}`, without: drop(ask, "top") }] : []),
  ];
}

/** Of a table in a database, only the first and the last day are here. */
const manyDays = (sheet: Sheet, key: string): boolean => {
  const days = [...new Set(sheet.rows.map((r) => String(r[key])))];
  if (sheet.held === undefined) return days.length > 31;
  const at = days.flatMap((d) => whenOf(d)?.from ?? []).sort();
  return at.length > 1 && daysIn({ from: at[0]!, to: at.at(-1)! }) > 31;
};
const MOST_GROUPS = 30;
/** A code each row has of its own says nothing as a group. */
const isCode = (key: string): boolean => /(^|_)(id|sku|sha|hash|code|ref|reference|number|uuid|slug|url|email|phone)$/i.test(key);
/** Fields that things can be put together by, a few to each. */
export const groupsOf = (sheet: Sheet) => sheet.columns.filter((c) => { if (c.role !== "name" || c.more || isCode(c.key)) return false; const n = new Set(sheet.rows.map((r) => r[c.key]).filter((v) => !isAbsent(v))).size; return n > 1 && n <= MOST_GROUPS; });
/**
 * Places to go next. Each was tried: one that has no answer, or the same one, is not offered. Over a database none is
 * tried, as each would be a query for something nobody has asked, so one may turn out to have no answer.
 */
export function nextSteps(ask: Ask, sheet: Sheet, most = 4, now: Result = run(ask, sheet)): Step[] {
  const steps: Step[] = [];
  const times = datesOf(sheet);
  const held = sheet.held !== undefined;
  const seen = new Set([held ? JSON.stringify(ask) : `${JSON.stringify(now)}${ask.split ?? ""}`]);
  const offer = (text: string, next: Ask) => {
    if (steps.length >= most) return;
    if (held) {
      if (!seen.has(JSON.stringify(next)) && steps.every((s) => s.text !== text)) steps.push({ text, ask: next });
      return;
    }
    const r = run(next, sheet);
    // One line for each is worked out from the same figures, and shows more.
    const same = `${JSON.stringify(r)}${next.split ?? ""}`;
    if (!r.ok || seen.has(same) || (next.by && (r.items?.length ?? 0) < 2) || (!next.by && (r.value === null || r.value === undefined))) return;
    if (next.want === "change" && r.items?.every((i) => !i.value)) return;
    if (r.items?.length && r.items.every((i) => i.value === null)) return;
    seen.add(same);
    steps.push({ text, ask: next });
  };
  if (ask.want === "rows") return [];
  if (now.ok && now.mixed) return [];
  const pairs = sheet.columns.filter((c) => c.period?.at === "before").flatMap((a) => sheet.columns.filter((b) => b.period?.at === "after" && b.figure === a.figure).map((b) => [a, b] as const));
  const groups = groupsOf(sheet).filter((c) => c.key !== ask.by && !(ask.where ?? []).some((w) => w.field === c.key && w.is?.length === 1));
  const plain = drop(ask, "top", "having", "tally", "rankBy", "split");
  const few = (field: string) => { const n = sheet.columns.some((c) => c.key === field && c.role === "name" && !c.more) ? namesOf(ask, field, sheet).length : 0; return n > 1 && n <= MOST_LINES; };

  // The other meaning of a word that has two, for whoever wants to know if it matters.
  const twin = ask.beside ? undefined : sheet.terms?.flatMap((t) => (t.readings?.includes(ask.figure ?? "") ? t.readings.filter((r) => r !== ask.figure) : []))[0];
  const beside = twin === undefined ? undefined : besideOf(ask, twin, sheet.terms!);
  if (beside) steps.push({ text: `Compare with ${beside.name}`, ask: { ...ask, beside } });

  if (ask.tally === "average" && ask.by) offer(`By ${ask.grain ?? lower(figureLabel(ask.by, sheet))}`, ask.grain && ask.grain !== "weekday" ? { ...drop(plain, "order"), want: "trend" } : { ...plain, want: "rank", order: "desc" });

  // Another grouping is chosen above the answer. A line for each is not another grouping.
  if (ask.want === "trend") for (const g of groups.filter((g) => g.key !== ask.split && few(g.key)).slice(0, 2)) offer(`A line for each ${lower(g.label)}`, { ...plain, split: g.key });
  if (ask.want === "change" && ask.by) offer("Only what went up", { ...plain, having: [{ on: "change", above: 0 }], order: "desc" });
  if (ask.want === "rank" && ask.how === "sum" && !(typeof ask.of === "object" && "over" in ask.of) && !ask.top && !ask.having && now.ok && !now.unknown.length && now.value != null) offer("As shares of the total", { ...plain, want: "share" });
  if (ask.want !== "change") {
    const mine = pairs.find(([a, b]) => ask.of === a.key || ask.of === b.key);
    if (mine) offer(`Compare with ${lower(figureLabel((ask.of === mine[1].key ? mine[0] : mine[1]).key, sheet))}`, { ...plain, want: "change", from: { key: mine[0].key }, to: { key: mine[1].key }, of: mine[1].key, ...(ask.by ? { order: "desc" as const } : {}) });
    const at = ask.where?.findIndex((w) => w.during !== undefined || (times.some((c) => c.key === w.field) && w.is?.length === 1)) ?? -1;
    const during = at >= 0 ? (ask.where![at]!.during ?? whenOf(ask.where![at]!.is![0])) : undefined;
    // The stretch before, or the last one the data has: month-ends are a month apart, and not a day.
    // Paid in March against paid in February: by the date that was asked about, and not the first there is.
    const about = during ? sheet.columns.find((c) => c.key === ask.where![at]!.field) : undefined;
    const on = about && times.length > 1 ? { on: about.key } : {};
    const past = about ? sheet.rows.map((r) => whenOf(r[about.key])).filter((w) => w !== undefined && during !== undefined && w.to < during.from).map((w) => w!) : [];
    const usual = during && beforeOf({ from: during.from, to: during.to });
    const early = usual && past.some((w) => (held || w.from >= usual.from) && (held ? w.from <= usual.to : w.to <= usual.to)) ? usual : !held && during?.from === during?.to ? past.sort((a, b) => b.from.localeCompare(a.from)).map(({ from, to }) => ({ from, to }))[0] : undefined;
    if (during && early) offer(`Compare with ${sayTime(early)}`, { ...drop(plain, "where"), ...(ask.where!.length > 1 ? { where: ask.where!.filter((_, i) => i !== at) } : {}), want: "change", from: { span: early, said: sayTime(early), ...on }, to: { span: { from: during.from, to: during.to }, said: sayTime(during), ...on }, ...(ask.by ? { order: "desc" as const } : {}) });
    if (!times.some((c) => c.key === ask.by) && !during) for (const time of times) offer(times.length > 1 ? `Over time (${dateName(time.key, sheet)})` : "Over time", { ...drop(plain, "order"), want: "trend", by: time.key, ...(ask.want === "rank" && ask.by && few(ask.by) ? { split: ask.by } : {}), ...(manyDays(sheet, time.key) ? { grain: "month" as const } : {}) });
  }
  if (ask.by && ask.want === "rank" && !ask.top && now.ok && (now.items?.length ?? 0) > 5) offer("Highest 3", { ...ask, order: "desc", top: 3 });
  return steps;
}

/** Somewhere to start in a result nobody has asked about: what changed, what makes up the first figures, how they went. */
/** Whether an app has given the name of this field to another figure, so that it cannot go by it. */
export const shadowed = (c: Column, sheet: Sheet): boolean => (sheet.terms ?? []).some((t) => t.figure && t.name.toLowerCase() === lower(c.label).toLowerCase() && !(t.of === c.key && t.how === "sum" && !t.where.length));
export function firstSteps({ sheets }: Sheets, most = 5): Step[] {
  const steps: Step[] = [];
  for (const sheet of [...sheets].sort((a, b) => b.rows.length - a.rows.length)) {
    const offer = (ask: Ask) => {
      const r = sheet.held === undefined ? run(ask, sheet) : undefined;
      if (steps.length >= most || (r && (!r.ok || (ask.by && (r.items?.filter((i) => i.value !== null).length ?? 0) < 2) || (!ask.by && r.value == null)))) return;
      const text = title(ask, sheet);
      if (!steps.some((s) => s.text === text)) steps.push({ text, ask });
    };
    const over = sheet.path;
    const groups = sheet.columns.filter((c) => c.role === "name" && !c.more && !isCode(c.key)).map((c) => [c, new Set(sheet.rows.map((r) => r[c.key])).size] as const).filter(([, n]) => n > 1 && n <= MOST_GROUPS).sort((a, b) => a[1] - b[1]).map(([c]) => c);
    const times = datesOf(sheet);
    const early = sheet.columns.find((c) => c.period?.at === "before");
    const late = sheet.columns.find((c) => c.period?.at === "after" && c.figure === early?.figure);
    if (early && late && groups[0]) offer({ over, want: "change", how: "sum", of: late.key, by: groups.at(-1)!.key, from: { key: early.key }, to: { key: late.key }, order: "desc" });
    const figures = sheet.columns.filter((c) => c.role === "measure" && c !== early && !shadowed(c, sheet)).slice(0, 2);
    for (const f of figures) {
      const how = f.adds === "rate" ? "avg" : "sum";
      if (groups[0]) offer({ over, want: "rank", how, of: f.key, by: groups[0].key, order: "desc" });
      // One row for each date is that date's figure, and no average of anything.
      const single = (time: Column) => sheet.held === undefined && new Set(sheet.rows.map((r) => String(r[time.key]))).size === sheet.rows.length && sheet.rows.length <= 31;
      for (const time of times) offer({ over, want: "trend", how: single(time) ? "sum" : how, of: f.key, by: time.key, ...(manyDays(sheet, time.key) ? { grain: "month" as const } : {}) });
      offer({ over, want: "value", how, of: f.key });
    }
    // One row for each name is no count.
    if (groups[0] && new Set(sheet.rows.map((r) => r[groups[0]!.key])).size < (sheet.held ?? sheet.rows.length)) offer({ over, want: "rank", how: "count", by: groups[0].key, order: "desc" });
  }
  return steps;
}
