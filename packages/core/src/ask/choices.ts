/**
 * The sentence an answer stands on, open to be changed: which figure, by what, and when. Each way is a whole ask, made as
 * a typed follow-up is, so that a press and "and February?" lead to the same answer. No model is needed for either.
 */
import type { Ask } from "./ask.js";
import { readAsk } from "./check.js";
import { editAsk } from "./edit.js";
import { run, whenOf } from "./run.js";
import { dateName, figureLabel, lower, sayCondition, title } from "./say.js";
import { datesOf, type Sheet } from "./sheet.js";
import { groupsOf, partsOfAsk, shadowed, type Step } from "./steps.js";
import { around, coarsest, daysIn, GRAINS, shift } from "./time.js";

export interface Choice {
  readonly part: "figure" | "by" | "when";
  /** What there is to choose, for whoever cannot see it: "Grouped by". */
  readonly label: string;
  /** Which of them is shown now. */
  readonly now: number;
  readonly options: readonly Step[];
}
/** As many stretches of time as somebody looks through. */
const MOST = 24;
/** Trying each way over more rows than this would be felt after a press. */
const MOST_TRIED = 5000;

export function choicesOfAsk(ask: Ask, sheet: Sheet): Choice[] {
  // Rows have no figure, and a question inside a question has two of each.
  if (ask.want === "rows" || ask.among || ask.tally) return [];
  const out: Choice[] = [];
  const held = sheet.held !== undefined;
  const say = (part: Choice["part"], label: string, text: string, ways: readonly (readonly [string, object])[]) => {
    const options = ways.flatMap(([t, change], i): Step[] => {
      // Two of one name are told apart by nobody. The first is the defined one.
      if (ways.findIndex((w) => w[0].toLowerCase() === t.toLowerCase()) < i) return [];
      if (t === text) return [{ text, ask }];
      const read = readAsk(editAsk(ask, { keep: true, ...change }), { sheets: [sheet], facts: [], data: undefined });
      // A month goes by days whatever was asked for, and is not offered as anything else.
      if (!read.ok || (read.ask.want === "trend" && "grain" in change && (read.ask.grain ?? "day") !== change.grain)) return [];
      // One press changes one thing: what narrows the answer now still does.
      const parts = partsOfAsk(read.ask, sheet).map((p) => p.text);
      if (narrow.some((p) => !parts.includes(p))) return [];
      // One that has no answer is not offered. Over a database, or very many rows, none is tried.
      const r = !held && sheet.rows.length <= MOST_TRIED ? run(read.ask, sheet) : undefined;
      if (r && (!r.ok || (read.ask.by ? (r.items?.filter((i) => i.value !== null).length ?? 0) < ("by" in change ? Math.min(2, read.ask.top ?? 2) : 1) : r.value == null))) return [];
      return [{ text: t, ask: read.ask }];
    });
    if (!options.some((o) => o.text === text)) options.unshift({ text, ask });
    if (options.length > 1) out.push({ part, label, now: options.findIndex((o) => o.text === text), options });
  };
  const during = (ask.where ?? []).filter((c) => c.during && !c.term);
  // Of two dates that are held to a time, neither is "the" time.
  const kept = during.length === 1 ? during[0] : undefined;
  const narrow = partsOfAsk(ask, sheet).map((p) => p.text).filter((p) => !kept || p !== sayCondition(kept, sheet));
  const ends = ask.want === "change" && ask.from && "key" in ask.from;

  // A limit on the figure would be a limit on another one.
  const raw = ask.figure === undefined && typeof ask.of === "string" ? sheet.columns.find((c) => c.key === ask.of) : undefined;
  // Nor is there a list for a field that goes by the name of another figure.
  if (!ends && !ask.having?.length && !(raw && shadowed(raw, sheet))) {
    const named = (sheet.terms ?? []).filter((t) => t.figure && !t.lacks.length);
    const plain = sheet.columns.filter((c) => c.role === "measure" && !shadowed(c, sheet) && !named.some((t) => t.of === c.key && t.how === "sum" && !t.where.length));
    const count = { how: "count", of: null };
    say("figure", "Figure", nameOf(ask, sheet), [
      ...named.map((t) => [t.name[0]!.toUpperCase() + t.name.slice(1), { figure: t.name }] as const),
      ...plain.map((c) => { const how = c.adds === "rate" ? "avg" : "sum"; return [nameOf({ over: ask.over, how, of: c.key }, sheet), { of: c.key, how }] as const; }),
      [nameOf({ over: ask.over, how: "count" }, sheet), count],
    ]);
  }

  const by = ask.by ? sheet.columns.find((c) => c.key === ask.by) : undefined;
  // Orders placed in March and orders paid in March are not the same. With no date settled, each is offered under its own name.
  const settled = kept?.field ?? (by?.role === "time" ? by.key : undefined);
  const times = datesOf(sheet).filter((c) => settled === undefined || c.key === settled).map((c) => {
    // How far the dates reach, and not how many there are.
    const spans = sheet.rows.flatMap((r) => whenOf(r[c.key]) ?? []).sort((a, b) => a.from.localeCompare(b.from));
    const name = dateName(c.key, sheet);
    return { key: c.key, spans, in: name && ` (${name})`, long: spans.length > 1 && daysIn({ from: spans[0]!.from, to: spans.at(-1)!.to }) > 31 };
  });
  if (!(ask.want === "share" && !by)) {
    const list = ask.want === "trend" || ask.want === "value" ? { want: "rank", order: "desc", grain: null, split: null } : {};
    const mine = times.find((t) => t.key === by?.key)?.in ?? "";
    say("by", "Grouped by", ask.want === "trend" ? `by ${ask.grain ?? "day"}${mine}` : by ? `by ${ask.grain ? ask.grain + mine : lower(figureLabel(by.key, sheet))}` : "in total", [
      ...(ask.want === "share" ? [] : [["in total", { want: ask.want === "change" ? "change" : "value", by: null, order: null, top: null }] as const]),
      ...groupsOf(sheet).map((c) => [`by ${lower(figureLabel(c.key, sheet))}`, { ...list, by: c.key }] as const),
      ...(ask.want === "change" ? [] : times.filter((t) => t.long).flatMap((t) => GRAINS.filter((g) => g !== "day" || (kept && daysIn(kept.during!) <= 92)).map((grain) => [`by ${grain}${t.in}`, { want: "trend", by: t.key, grain, order: null, top: null }] as const))),
    ]);
  }

  if (ask.want === "change" || during.length > 1 || (!kept && by?.role === "time")) return out;
  const ways: (readonly [string, object])[] = [["at any time", { drop: kept ? [kept.field] : [], where: (ask.where ?? []).filter((c) => c.field === kept?.field && c !== kept && !c.term) }]];
  for (const { key, spans, long } of times) {
    const grain = kept ? GRAINS.find((g) => around(g, kept.during!.from).to === kept.during!.to && around(g, kept.during!.from).from === kept.during!.from) : long ? coarsest(spans.map((s) => s.grain), "month") : undefined;
    if (!grain || !spans.length) continue;
    const there = new Set(spans.map((s) => around(grain, s.from).from));
    const [first, last] = [[...there].sort()[0]!, [...there].sort().at(-1)!];
    const most = ways.length + MOST;
    for (let s = around(grain, last); s.from >= first && ways.length < most; s = shift(grain, s, -1)) if (held || there.has(s.from)) ways.push([sayCondition({ field: key, during: s }, sheet), { where: [{ field: key, during: s }] }]);
  }
  if (ways.length > 1) say("when", "Time", kept ? sayCondition(kept, sheet) : "at any time", ways);
  return out;
}
const nameOf = ({ over, called, figure, of, how }: Pick<Ask, "over" | "called" | "figure" | "of" | "how">, sheet: Sheet): string => title({ over, want: "value", how, ...(called ? { called } : {}), ...(figure ? { figure } : {}), ...(of === undefined ? {} : { of }) }, sheet);
