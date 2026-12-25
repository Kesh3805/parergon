/**
 * What a question has in it that the data has too: names, dates and figures. Fixed rules and no model.
 *
 * It does not say what the question means. A reader made of rules alone was built and measured, and was wrong in four
 * of the ten answers it gave (ADR-059). It says what an ask for this question cannot leave out.
 */
import { isAbsent, type Column, type Sheet } from "./sheet.js";
import { around, addDays, monthOf, MONTHS, shift, spanOf, type Grain, type Span } from "./time.js";
import { whenOf } from "./run.js";
import { apart, stem, stems } from "./words.js";

export interface MentionOptions {
  /** The day the question was asked, "2026-12-25". Without it, "last month" cannot be placed. */
  readonly today?: string | undefined;
  /** Other names for a value of the data: `{ "big apple": "New York" }`. */
  readonly aliases?: Readonly<Record<string, string>>;
}

const set = (words: string) => new Set(words.split(" "));
/** Words that change nothing about the figure. Stems. Anything else that is not understood stops the reading. */
const EMPTY = set(
  "a an the is be do can could you u me my our we i us they them their it its there here to of for in on at by with from and or so that which who whom what whats when where how please pls plz show give tell list find get see want would like need know let lets look pull up out quick quickly just hey hi ok okay thank thanks um uh actual actually really current currently right now have got go come happen each every any all overall total altogether whole entire figure number amount value data result row record entry item thing one ones was did much many lot also then me say says about as than per across among between within into over exactly roughly we've we're what's it's that's who's i'm i'd wa breakdown break down split table chart graph plot summary summarise summarize report overview view display compare comparison vs versus against relative see seen stand make made use using give given out off still only ever do does doing done such both same if any time during through run ran running put order sort sorted rank ranked ranking".split(" ").map(stem).join(" "),
);
const UP = set("up increas grow growth ris rise climb gain higher jump rose more expensiv");
const DOWN = set("down decreas drop fall declin shrink declin lower reduc reduction lose dip cheaper sank less");
const CHANGE = set("change differenc delta chang move movement mov shift swing");
const MOST = set("highest biggest largest most top max maximum greatest longest best-selling leading priciest dearest heaviest oldest fastest richest high expensivest");
const LEAST = set("lowest smallest least fewest bottom min minimum shortest cheapest low lightest");
const NOT = set("exclud excluding without except ignor ignoring minus not isn't isnt non besides besid aside omit remov leaving leave drop aren't arent wasn't didn't didnt don't dont");
export const isNot = (word: string): boolean => NOT.has(word);
const NUMBER: Readonly<Record<string, number>> = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, twenty: 20 };
const GRAINS: Readonly<Record<string, Grain>> = { day: "day", daily: "day", week: "week", weekly: "week", month: "month", monthly: "month", quarter: "quarter", quarterly: "quarter", year: "year", yearly: "year", annual: "year", annually: "year" };

interface Token {
  readonly text: string;
  readonly stem: string;
  readonly number?: number;
  readonly unit?: "%" | "money";
  used: string | undefined;
}

export function tokensOf(question: string): Token[] {
  const out: Token[] = [];
  for (const m of question.normalize("NFKC").matchAll(/(?:[$€£₹¥]\s?)?-?\d[\d,]*(?:\.\d+)?(?:-\d\d(?:-\d\d)?)?\s?(?:%|(?:k|m|bn|million|thousand|percent)\b)?|[\p{L}\p{N}]+(?:['\u2019._&/+-][\p{L}\p{N}]+)*|[<>]=?/gu)) {
    const text = m[0].trim();
    const n = /^([$€£₹¥]?)\s?(-?[\d,]+(?:\.\d+)?)\s?(%|k|m|bn|million|thousand|percent)?$/i.exec(text);
    if (n) {
      const by = { k: 1e3, thousand: 1e3, m: 1e6, million: 1e6, bn: 1e9 }[(n[3] ?? "").toLowerCase()] ?? 1;
      out.push({ text, stem: text.toLowerCase(), number: Number(n[2]!.replace(/,/g, "")) * by, ...(n[3] === "%" || n[3] === "percent" ? { unit: "%" as const } : n[1] ? { unit: "money" as const } : {}), used: undefined });
    } else out.push({ text, stem: stem(text), used: undefined });
  }
  return out;
}

interface Hit {
  readonly at: number;
  readonly length: number;
}
interface ValueHit extends Hit {
  readonly column: Column;
  readonly value: unknown;
}
/** Every place the question names a value of the data, longest names first. */
function valuesIn(tokens: readonly Token[], sheet: Sheet, aliases: MentionOptions["aliases"]): ValueHit[] {
  const known = new Map<string, { column: Column; value: unknown }[]>();
  const add = (words: readonly string[], column: Column, value: unknown) => {
    const key = words.join(" ");
    if (!key) return;
    const list = known.get(key) ?? [];
    if (!list.some((x) => x.column.key === column.key && x.value === value)) list.push({ column, value });
    known.set(key, list);
  };
  const single = new Map<string, Set<string>>();
  for (const column of sheet.columns) {
    if (column.role !== "name" && column.role !== "id" && column.role !== "text") continue;
    for (const value of new Set(sheet.rows.map((r) => r[column.key]))) {
      if (isAbsent(value)) continue;
      const words = stems(String(value));
      if (words.length > 8) continue;
      add(words, column, value);
      if (column.role !== "name" || words.length < 2) continue;
      for (const w of words) if (w.length > 2 && !EMPTY.has(w) && !/^\d+$/.test(w)) single.set(w, (single.get(w) ?? new Set()).add(`${column.key}\u0000${String(value)}`));
    }
  }
  // One word of a longer name will do when only one name has it: "Acme" for "Acme Ltd".
  const fields = new Set(sheet.columns.flatMap((c) => [...c.stems]));
  for (const [w, of] of single) {
    if (of.size !== 1 || known.has(w) || fields.has(w) || sheet.nouns.includes(w) || UP.has(w) || DOWN.has(w) || MOST.has(w) || LEAST.has(w)) continue;
    const [key, text] = [...of][0]!.split("\u0000") as [string, string];
    const column = sheet.columns.find((c) => c.key === key)!;
    add([w], column, sheet.rows.map((r) => r[key]).find((v) => String(v) === text));
  }
  for (const [said, value] of Object.entries(aliases ?? {})) for (const column of sheet.columns) for (const v of new Set(sheet.rows.map((r) => r[column.key]))) if (column.role === "name" && v === value) add(stems(said), column, v);
  const hits: ValueHit[] = [];
  const taken = new Set<number>();
  const words = tokens.map((t) => stems(t.text));
  for (let size = 8; size >= 1; size--) {
    for (let at = 0; at + size <= tokens.length; at++) {
      const span = Array.from({ length: size }, (_, k) => at + k);
      if (span.some((i) => taken.has(i) || tokens[i]!.used)) continue;
      const key = span.flatMap((i) => words[i]!).join(" ");
      let found = known.get(key);
      if (!found && size === 1 && key.length >= 5 && !fields.has(key) && !EMPTY.has(key) && !understood(key)) {
        const near = [...known.keys()].filter((k) => k.length >= 5 && !k.includes(" ") && k[0] === key[0] && apart(k, key) === 1);
        if (near.length === 1) found = known.get(near[0]!);
      }
      if (!found) continue;
      // A value that is also an everyday word is only meant when it is written as in the data.
      if (size === 1 && (EMPTY.has(key) || understood(key)) && !found.some((f) => String(f.value) === tokens[at]!.text && /[A-Z]/.test(tokens[at]!.text) && at > 0)) continue;
      for (const f of found) hits.push({ at, length: size, ...f });
      for (const i of span) taken.add(i);
    }
  }
  return hits;
}
const understood = (w: string) => UP.has(w) || DOWN.has(w) || MOST.has(w) || LEAST.has(w) || CHANGE.has(w) || NOT.has(w) || w in GRAINS || w in NUMBER || ["average", "mean", "median", "share", "percent", "trend", "above", "below", "under"].includes(w);

/** Stretches of time the question names. `need` says a day to count from is missing. */
function timesIn(tokens: Token[], today: string | undefined, sheet: Sheet): { spans: (Hit & { span: Span; said: string; grain: Grain })[]; need?: string } {
  const spans: (Hit & { span: Span; said: string; grain: Grain })[] = [];
  let need: string | undefined;
  const time = sheet.columns.find((c) => c.role === "time");
  const whens = time ? sheet.rows.map((r) => whenOf(r[time.key])).filter((x) => x !== undefined) : [];
  const years = new Set(whens.map((w) => w.from.slice(0, 4)));
  /** The only year in the data, or else the last one that is not in the future. */
  const yearFor = (month: number): number | undefined => {
    const held = [...new Set(whens.filter((w) => Number(w.from.slice(5, 7)) <= month && month <= Number(w.to.slice(5, 7))).map((w) => Number(w.from.slice(0, 4))))];
    if (held.length === 1) return held[0];
    if (held.length > 1) return undefined;
    return years.size === 1 ? Number([...years][0]) : today ? Number(today.slice(0, 4)) - (month > Number(today.slice(5, 7)) ? 1 : 0) : undefined;
  };
  const add = (at: number, length: number, span: Span, grain: Grain) => {
    spans.push({ at, length, span, grain, said: tokens.slice(at, at + length).map((t) => t.text).join(" ") });
    for (let i = at; i < at + length; i++) tokens[i]!.used = `${span.from} to ${span.to}`;
  };
  for (let i = 0; i < tokens.length; i++) {
    const [t, n, m] = [tokens[i]!, tokens[i + 1], tokens[i + 2]];
    if (t.used) continue;
    const w = t.text.toLowerCase().replace(/['\u2019]s$/, "");
    const iso = /^(\d{4})-(\d\d)(-\d\d)?$/.exec(w) ? whenOf(w) : undefined;
    if (iso) { add(i, 1, iso, iso.grain); continue; }
    const q = /^q([1-4])$/.exec(w);
    if (q || (stem(w) === "quarter" && n?.number && n.number <= 4)) {
      const nr = q ? Number(q[1]) : n!.number!;
      const next = tokens[i + (q ? 1 : 2)];
      const y = next?.number && next.number > 1999 && next.number < 2100 ? next.number : yearFor(nr * 3);
      if (y === undefined) { need = t.text; continue; }
      add(i, (q ? 1 : 2) + (next?.number === y ? 1 : 0), spanOf("quarter", y, nr), "quarter");
      continue;
    }
    const mo = w === "may" && !(i > 0 && /^(in|since|from|for|until|vs|and|to|than|of|before|after|during|last)$/i.test(tokens[i - 1]!.text)) ? undefined : /^(mar|sun|dec|jan|feb|apr|jun|jul|aug|sep|sept|oct|nov)$/.test(w) || MONTHS.includes(w) ? monthOf(w === "sept" ? "sep" : w) : undefined;
    if (mo) {
      const day = n?.number && Number.isInteger(n.number) && n.number >= 1 && n.number <= 31 ? n.number : undefined;
      const yearAt = day ? m : n;
      const y = yearAt?.number && yearAt.number > 1999 && yearAt.number < 2100 ? yearAt.number : yearFor(mo);
      if (y === undefined) { need = t.text; continue; }
      const span = spanOf("month", y, mo);
      const size = 1 + (day ? 1 : 0) + (yearAt?.number === y ? 1 : 0);
      if (day) { const at = addDays(span.from, day - 1); add(i, size, { from: at, to: at }, "day"); } else add(i, size, span, "month");
      continue;
    }
    if (t.number && Number.isInteger(t.number) && t.number > 1999 && t.number < 2100 && !t.unit && /^\d{4}$/.test(w) && i > 0 && /^(in|since|from|for|during|of|vs|and|to|than|before|after|until|between)$/i.test(tokens[i - 1]!.text)) { add(i, 1, spanOf("year", t.number), "year"); continue; }
    const day = w === "today" ? 0 : w === "yesterday" ? -1 : undefined;
    if (day !== undefined) {
      if (!today) need = t.text; else { const at = addDays(today, day); add(i, 1, { from: at, to: at }, "day"); }
      continue;
    }
    if (/^(this|last|previous|prior|current|past)$/.test(w) && n) {
      const grain = GRAINS[stem(n.text)];
      if (grain) {
        if (!today) { need = `${t.text} ${n.text}`; continue; }
        add(i, 2, shift(grain, around(grain, today), w === "this" || w === "current" ? 0 : -1), grain);
        continue;
      }
      const count = n.number ?? NUMBER[n.stem];
      const g = m && GRAINS[m.stem];
      if (count && g && /^(last|past|previous)$/.test(w)) {
        if (!today) { need = `${t.text} ${n.text} ${m.text}`; continue; }
        // "The last 7 days" end today. The last three months are the three whole ones before this.
        if (g === "day" || g === "week") add(i, 3, { from: addDays(today, 1 - count * (g === "day" ? 1 : 7)), to: today }, "day");
        else add(i, 3, { from: shift(g, around(g, today), -count).from, to: shift(g, around(g, today), -1).to }, g);
      }
    }
  }
  return { spans, ...(need ? { need } : {}) };
}

/** Dates the question names, where the data has more than one to choose from. */
/** Months said with no year, as "2026-11": the last one there was. Only where the data has that month in more than one year. */
export function monthsIn(question: string, sheet: Sheet, today: string | undefined): readonly { readonly said: string; readonly month: string }[] {
  const time = sheet.columns.find((c) => c.role === "time");
  // Another year is in what was said, so which one is meant is not for us to say.
  if (!time || !today || /\b(?:19|20)\d\d\b|'\d\d\b|\b(?:year|years|ago)\b/i.test(question)) return [];
  const dates = sheet.rows.flatMap((r) => { const w = whenOf(r[time.key]); return w ? [w] : []; });
  const first = dates.map((d) => d.from).sort()[0];
  const said = question.matchAll(/\b(?:in|since|for|during|from|to|of|and|vs|until|through|than|with)\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/gi);
  const quarters = [...question.matchAll(/\b(?:q([1-4])|(first|second|third|fourth) quarter)\b/gi)].flatMap(([word, n, name]) => {
    const nr = n ? Number(n) : ["first", "second", "third", "fourth"].indexOf(name!.toLowerCase()) + 1;
    const year = Number(today.slice(0, 4)) - (nr * 3 - 2 > Number(today.slice(5, 7)) ? 1 : 0);
    const end = String(nr * 3).padStart(2, "0");
    return first && first.slice(0, 7) <= `${year - 1}-${end}` ? [{ said: word, month: `${year}-${end}` }] : [];
  });
  return [...said].flatMap(([, word]) => {
    const nr = MONTHS.findIndex((m) => m.startsWith(word!.slice(0, 3).toLowerCase())) + 1;
    const year = Number(today.slice(0, 4)) - (nr > Number(today.slice(5, 7)) ? 1 : 0);
    const month = `${year}-${String(nr).padStart(2, "0")}`;
    return first && first.slice(0, 7) <= `${year - 1}${month.slice(4)}` ? [{ said: word!, month }] : [];
  }).concat(quarters);
}

export function whensIn(question: string, sheet: Sheet, today?: string): readonly string[] {
  const time = sheet.columns.find((c) => c.role === "time");
  if (!time || new Set(sheet.rows.map((r) => String(r[time.key]).slice(0, 7))).size < 2) return [];
  return timesIn(tokensOf(question), today, sheet).spans.map((s) => s.said);
}

/** What is left of a question once names, numbers and everyday words are taken away, and which way it says a figure went. */
export function gistOf(question: string, sheet: Sheet, options: MentionOptions = {}): { readonly rest: readonly string[]; /** Those that say what kind of thing: "overdue" in "overdue orders". */ readonly kinds: readonly string[]; readonly figures: readonly { readonly said: string; readonly field: string }[]; readonly went?: "up" | "down" } {
  const tokens = tokensOf(question);
  timesIn(tokens, options.today, sheet);
  const named = new Set(valuesIn(tokens, sheet, options.aliases).flatMap((h) => Array.from({ length: h.length }, (_, k) => h.at + k)));
  const own = new Set([...sheet.nouns, ...stems(sheet.label)]);
  const left = tokens.map((t, i) => !t.used && !named.has(i) && t.number === undefined && !understood(t.stem) && !EMPTY.has(t.stem) && !stems(t.text).every((w) => own.has(w) || EMPTY.has(w)));
  const rest = tokens.filter((_, i) => left[i]).map((t) => t.text);
  const things = new Set([...own, ...sheet.columns.flatMap((c) => (c.role === "name" || c.role === "id" ? c.stems : []))]);
  const isThing = (t: Token | undefined) => !!t && (/^ones?$/i.test(t.text) || stems(t.text).some((w) => things.has(w)));
  const kinds = tokens.flatMap((t, i) => {
    let at = i + 1;
    while (left[at] && !isThing(tokens[at])) at++;
    return left[i] && !isThing(t) && isThing(tokens[at]) ? [t.text] : [];
  });
  const said = new Map(tokens.flatMap((t) => stems(t.text).map((w) => [w, t.text] as const)));
  const figures = sheet.columns.flatMap((c) => {
    const words = c.stems.filter((w) => !EMPTY.has(w));
    return c.role === "measure" && words.length && words.every((w) => said.has(w) && !own.has(w)) ? [{ said: words.map((w) => said.get(w)!).join(" "), field: c.key }] : [];
  });
  const [up, down] = [UP, DOWN].map((l) => tokens.some((t) => l.has(t.stem) || l.has(t.text.toLowerCase())));
  return { rest, kinds, figures, ...(up !== down ? { went: up ? ("up" as const) : ("down" as const) } : {}) };
}

export interface Mention {
  readonly said: string;
  /** The places the data has it: one word may be a value of two fields. */
  readonly is: readonly { readonly field: string; readonly value: unknown }[];
  /** It was said to be left out. */
  readonly not: boolean;
  /** An everyday word, or part of a name: it may not have been meant as that value. */
  readonly loose: boolean;
}
/** The names of the data and the figures a question has in it, whatever else it says. */
export function mentions(question: string, sheet: Sheet, options: MentionOptions = {}): { readonly values: readonly Mention[]; readonly numbers: readonly number[] } {
  const tokens = tokensOf(question);
  const hits = valuesIn(tokens, sheet, options.aliases);
  const at = new Map<number, ValueHit[]>();
  for (const h of hits) at.set(h.at, [...(at.get(h.at) ?? []), h]);
  const values = [...at].map(([i, list]): Mention => {
    const said = tokens.slice(i, i + list[0]!.length).map((t) => t.text).join(" ");
    const before = [1, 2].map((n) => tokens[i - n]?.text.toLowerCase() ?? "");
    const not = NOT.has(before[0]!) || (NOT.has(before[1]!) && /^(the|for|from|any|all)$/.test(before[0]!));
    const whole = list.some((h) => stems(String(h.value)).join(" ") === stems(said).join(" "));
    const field = sheet.columns.some((c) => list.every((h) => h.column.key !== c.key) && c.stems.includes(stem(said)));
    return { said, is: list.map((h) => ({ field: h.column.key, value: h.value })), not, loose: /^includ/.test(before[0]!) || !whole || field || list.every((h) => h.column.role !== "name") };
  });
  const numbers = tokens.flatMap((t) => (t.number !== undefined ? [t.number] : NUMBER[t.stem] !== undefined ? [NUMBER[t.stem]!] : []));
  return { values, numbers };
}
