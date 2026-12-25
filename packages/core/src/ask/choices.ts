/**
 * The sentence an answer stands on, open to be changed: which figure, by what, and when. Each way is a whole ask, made as
 * a typed follow-up is, so that a press and "and February?" lead to the same answer. No model is needed for either.
 */
import type { Ask } from "./ask.js";
import { readAsk } from "./check.js";
import { editAsk } from "./edit.js";
import { run, whenOf } from "./run.js";
import { figureLabel, lower, sayCondition, sayTime, title } from "./say.js";
import type { Sheet } from "./sheet.js";
import { groupsOf, type Step } from "./steps.js";
import { around, daysIn, shift, type Grain } from "./time.js";

export interface Choice {
  readonly part: "figure" | "by" | "when";
  /** What there is to choose, for whoever cannot see it: "Grouped by". */
  readonly label: string;
  /** Which of them is shown now. */
  readonly now: number;
  readonly options: readonly Step[];
}
const GRAINS: readonly Grain[] = ["day", "week", "month", "quarter", "year"];
const LABEL = { figure: "Figure", by: "Grouped by", when: "Time" } as const;
/** As many stretches of time as somebody looks through. */
const MOST = 24;
/** Trying each way over more rows than this would be felt after a press. */
const MOST_TRIED = 5000;

export function choicesOfAsk(ask: Ask, sheet: Sheet): Choice[] {
  // Rows have no figure, and a question inside a question has two of each.
  if (ask.want === "rows" || ask.among || ask.tally) return [];
  const out: Choice[] = [];
  const held = sheet.held !== undefined;
  const say = (part: Choice["part"], text: string, ways: readonly (readonly [string, object])[], tried = !held && sheet.rows.length <= MOST_TRIED) => {
    const options = ways.flatMap(([t, change]): Step[] => {
      if (t === text) return [{ text, ask }];
      const read = readAsk(editAsk(ask, { keep: true, ...change }), { sheets: [sheet], facts: [], data: undefined });
      // A month goes by days whatever was asked for, and is not offered as anything else.
      if (!read.ok || (read.ask.want === "trend" && "grain" in change && (read.ask.grain ?? "day") !== change.grain)) return [];
      // One that has no answer is not offered. Over a database, or very many rows, none is tried.
      const r = tried ? run(read.ask, sheet) : undefined;
      if (r && (!r.ok || (read.ask.by ? (r.items?.filter((i) => i.value !== null).length ?? 0) < ("by" in change ? Math.min(2, read.ask.top ?? 2) : 1) : r.value == null))) return [];
      return [{ text: t, ask: read.ask }];
    });
    if (!options.some((o) => o.text === text)) options.unshift({ text, ask });
    if (options.length > 1) out.push({ part, label: LABEL[part], now: options.findIndex((o) => o.text === text), options });
  };
  const ends = ask.want === "change" && ask.from && "key" in ask.from;

  // A limit on the figure would be a limit on another one.
  if (!ends && !ask.having?.length) {
    const named = (sheet.terms ?? []).filter((t) => t.figure && !t.lacks.length);
    const plain = sheet.columns.filter((c) => c.role === "measure" && !named.some((t) => t.of === c.key && t.how === "sum" && !t.where.length));
    const count = { how: "count", of: null, beside: null };
    say("figure", nameOf(ask, sheet), [
      ...named.map((t) => [t.name[0]!.toUpperCase() + t.name.slice(1), { figure: t.name, beside: null }] as const),
      ...plain.map((c) => { const how = c.adds === "rate" ? "avg" : "sum"; return [nameOf({ over: ask.over, want: "value", how, of: c.key }, sheet), { of: c.key, how, beside: null }] as const; }),
      [nameOf({ over: ask.over, want: "value", how: "count" }, sheet), count],
    ]);
  }

  const by = ask.by ? sheet.columns.find((c) => c.key === ask.by) : undefined;
  const time = by?.role === "time" ? by : sheet.columns.find((c) => c.role === "time");
  // How far the dates reach, and not how many there are.
  const spans = time ? sheet.rows.flatMap((r) => whenOf(r[time.key]) ?? []).sort((a, b) => a.from.localeCompare(b.from)) : [];
  const long = spans.length > 1 && daysIn({ from: spans[0]!.from, to: spans.at(-1)!.to }) > 31;
  const kept = ask.where?.find((c) => c.during && !c.term);
  if (!(ask.want === "share" && !by)) {
    const list = ask.want === "trend" || ask.want === "value" ? { want: "rank", order: "desc", grain: null, split: null } : {};
    say("by", ask.want === "trend" ? `by ${ask.grain ?? "day"}` : by ? `by ${ask.grain ?? lower(figureLabel(by.key, sheet))}` : "in total", [
      ...(ask.want === "share" ? [] : [["in total", ask.want === "change" ? { by: null, order: null, top: null } : { want: "value", by: null }] as const]),
      ...groupsOf(sheet).map((c) => [`by ${lower(figureLabel(c.key, sheet))}`, { ...list, by: c.key }] as const),
      ...(time && ask.want !== "change" && long ? GRAINS.filter((g) => g !== "day" || (kept && daysIn(kept.during!) <= 92)).map((grain) => [`by ${grain}`, { want: "trend", by: time.key, grain, order: null, top: null }] as const) : []),
    ]);
  }

  if (ask.want === "change") return out;
  const on = kept ? sheet.columns.find((c) => c.key === kept.field) : by?.role === "time" ? undefined : time;
  if (!on) return out;
  const grain = kept ? GRAINS.find((g) => around(g, kept.during!.from).to === kept.during!.to && around(g, kept.during!.from).from === kept.during!.from) : long ? "month" : undefined;
  const dates = on === time ? spans : sheet.rows.flatMap((r) => whenOf(r[on.key]) ?? []);
  if (!grain || !dates.length) return out;
  const there = new Set(dates.map((s) => around(grain, s.from).from));
  const [first, last] = [[...there].sort()[0]!, [...there].sort().at(-1)!];
  const ways: (readonly [string, object])[] = [["at any time", { drop: [on.key] }]];
  for (let s = around(grain, last); s.from >= first && ways.length <= MOST; s = shift(grain, s, -1)) if (held || there.has(s.from)) ways.push([sayTime(s), { where: [{ field: on.key, during: s }] }]);
  say("when", kept ? sayCondition(kept, sheet) : "at any time", ways);
  return out;
}
const nameOf = (ask: Ask, sheet: Sheet): string => { const { by: _, grain: __, split: ___, from: ____, to: _____, ...rest } = ask; return title({ ...rest, want: "value" }, sheet); };
