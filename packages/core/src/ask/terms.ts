/**
 * What a team means by its own words. "Active customer" and "net sales" have one meaning in a company, and a model
 * that picks another gives a sound answer to a different question. So a word that is defined is used by its name, what
 * it stands for is put in here, and a question that has it is not answered without it.
 */
import { fieldsOf, type Ask } from "./ask.js";
import { isPlainObject } from "../protocol/guards.js";
import type { Condition, Figure, How } from "./ask.js";
import type { Column } from "./sheet.js";
import { addDays } from "./time.js";
import { stem, stems, wordsIn } from "./words.js";

/** One word of a team. It says how a figure is made (`of`, `how`), which rows count (`where`), or that it has more than one meaning (`readings`). */
export interface Term {
  /** The field, or what is worked out from two: `{ minus: ["paid", "refund"] }`. */
  readonly of?: Figure;
  /** `sum` when it is left out. For `count`, leave `of` out. */
  readonly how?: How;
  /** Rows that count. `last: 30` on a date is the last 30 days, today among them. Such a word is about now: it is not worked out for another time. */
  readonly where?: readonly (Condition | { readonly field: string; readonly last: number })[];
  /** Names of other terms it can mean. The person is asked which, and nobody picks one for them. */
  readonly readings?: readonly string[];
  /** Other words for it. */
  readonly also?: readonly string[];
  /** What it means, in a sentence for the model. */
  readonly about?: string;
}
export type Terms = Readonly<Record<string, Term>>;

/** A term, held against the columns there are. */
export interface Known {
  readonly name: string;
  /** It says how a figure is made, and not only which rows count. */
  readonly figure: boolean;
  readonly of?: Figure;
  readonly how: How;
  readonly where: readonly Condition[];
  readonly readings?: readonly string[];
  readonly also: readonly string[];
  readonly about?: string;
  /** Dates it holds to the days up to today. */
  readonly now: readonly string[];
  /** Fields it needs and that are not here. */
  readonly lacks: readonly string[];
}

export function termsOf(terms: Terms, columns: readonly Column[], today: string | undefined): Known[] {
  return Object.entries(terms).map(([name, t]): Known => {
    for (const r of t.readings ?? []) if (!Object.hasOwn(terms, r) || terms[r]!.readings) throw new Error(`"${name}" can be read as "${r}", and that is no term with one meaning.`);
    if (t.readings ? t.readings.length < 2 : !t.of && !t.how && !t.where?.length) throw new Error(`"${name}" says nothing: give it "of", "how" or "where", or two "readings".`);
    const where = (t.where ?? []).map((c): Condition => {
      if (!("last" in c)) return c;
      if (!today) throw new Error(`"${name}" is about the last ${c.last} days, so it needs "today".`);
      return { field: c.field, during: { from: addDays(today, 1 - c.last), to: today } };
    });
    const needs = [...(t.of ? fieldsOf(t.of) : []), ...where.flatMap((c) => [...fieldsOf(c.field), ...(c.than ? [c.than.field] : [])])];
    return { name, figure: !!(t.of || t.how), ...(t.of ? { of: t.of } : {}), how: t.how ?? "sum", where, ...(t.readings ? { readings: t.readings } : {}), also: t.also ?? [], ...(t.about ? { about: t.about } : {}), now: (t.where ?? []).flatMap((c) => ("last" in c ? [c.field] : [])), lacks: [...new Set(needs)].filter((k) => !columns.some((c) => c.key === k)) };
  });
}

/** A word about the days up to today, in an ask about other days: together they are nobody. Rows may still be put by date. */
export function isElsewhen(ask: Ask, t: Known): boolean {
  if (!t.now.length) return false;
  if (ask.want === "change" && [ask.from, ask.to].some((e) => e && "span" in e)) return true;
  return (t.figure && ask.by !== undefined && t.now.includes(ask.by)) || (ask.where ?? []).some((c) => !c.term && typeof c.field === "string" && t.now.includes(c.field));
}

const overOf = (ask: Ask): readonly [Figure, Figure] | undefined => (ask.figure === undefined && typeof ask.of === "object" && "over" in ask.of ? ask.of.over : undefined);
const alike = (a: Figure, b: Figure | undefined) => JSON.stringify(a) === JSON.stringify(b);
/** "Refunds as a share of gross sales": the word is one side of what is worked out, and has no place of its own. */
export const isSide = (ask: Ask, t: Known): boolean => t.figure && t.how === "sum" && !t.where.length && !!overOf(ask)?.some((s) => alike(s, t.of));
/** The same with another word on that side. */
export function asSide(ask: Ask, readings: readonly Known[], t: Known): readonly [Figure, Figure] | undefined {
  const sides = overOf(ask);
  const at = sides ? sides.findIndex((s) => readings.some((r) => isSide(ask, r) && alike(s, r.of))) : -1;
  return at < 0 || t.of === undefined || t.how !== "sum" || t.where.length ? undefined : at ? [sides![0], t.of] : [t.of, sides![1]];
}

/** The words of a question that are defined, the longest first, and the question without them. */
export function termsIn(question: string, terms: readonly Known[], not: (word: string) => boolean, /** Names the ask keeps rows by. "Sales" can be a team. */ held: readonly string[] = []): { readonly said: readonly { readonly term: Known; readonly not: boolean }[]; readonly bare: string } {
  const words = [...question.matchAll(/[\p{L}\p{N}%'\u2019]+/gu)].map((m) => ({ at: m.index, end: m.index + m[0].length, stem: stem(m[0]), used: false }));
  const said: { term: Known; not: boolean }[] = [];
  const names = terms.flatMap((term) => [term.name, ...term.also].map((n) => ({ term, stems: stems(n) }))).filter((n) => n.stems.length).sort((a, b) => b.stems.length - a.stems.length);
  for (const { term, stems: name } of names) {
    // One of them is the team's name: the one that is written as it, or else the last. Any other is the word.
    const value = held.find((v) => stems(v).join(" ") === name.join(" "));
    const all = value === undefined ? [] : words.flatMap((_, i) => { const run = words.slice(i, i + name.length); return run.length === name.length && run.every((w, k) => !w.used && w.stem === name[k]) ? [{ i, text: question.slice(run[0]!.at, run.at(-1)!.end) }] : []; });
    const kept = (all.filter((x) => x.text === value).at(-1) ?? all.at(-1))?.i;
    for (let i = 0; i + name.length <= words.length; i++) {
      const run = words.slice(i, i + name.length);
      if (i === kept || run.some((w, k) => w.used || w.stem !== name[k])) continue;
      for (const w of run) w.used = true;
      const before = [words[i - 1], words[i - 2]].map((w) => w && question.slice(w.at, w.end).toLowerCase());
      if (!said.some((s) => s.term === term)) said.push({ term, not: !!before[0] && (not(before[0]) || (/^(the|for|from|any|all)$/.test(before[0]) && !!before[1] && not(before[1]))) });
    }
  }
  let bare = question;
  for (const w of words) if (w.used) bare = bare.slice(0, w.at) + " ".repeat(w.end - w.at) + bare.slice(w.end);
  return { said, bare };
}

const list = (x: unknown): readonly unknown[] => (x === undefined || x === null ? [] : Array.isArray(x) ? x : [x]);
const same = (a: string, b: string) => wordsIn(a).join(" ").toLowerCase() === wordsIn(b).join(" ").toLowerCase();

/**
 * An ask with what its terms stand for put in, whatever stood there. Conditions that came from a term carry its name,
 * so they are shown and taken away as the one word they are, and are made anew here each time.
 */
export function withTerms(v: Readonly<Record<string, unknown>>, terms: readonly Known[]): { readonly ask: Readonly<Record<string, unknown>>; readonly unknown: readonly string[] } {
  const find = (n: unknown) => terms.find((t) => typeof n === "string" && !t.readings && !t.lacks.length && [t.name, ...t.also].some((x) => same(x, n)));
  // "What percentage are active": the word says which part, and not which rows to look at.
  const parts = isPlainObject(v["of"]) && Array.isArray(v["of"]["met"]) ? v["of"]["met"] : undefined;
  const named = [...new Set((parts ?? []).flatMap((c) => (isPlainObject(c) && typeof c["term"] === "string" ? [c["term"]] : [])))];
  const given = [...list(v["figure"]), ...list(v["terms"]), ...named];
  const unknown = given.filter((n) => !find(n)).map(String);
  const used = [...new Set([...list(v["figure"]), ...list(v["terms"])].flatMap((n) => find(n) ?? []))];
  const figure = used.find((t) => t.figure);
  const rows = used.filter((t) => !t.figure);
  const { figure: _, terms: __, where, ...given0 } = v;
  const rest = named.length ? { ...given0, of: { met: [...parts!.filter((c) => !(isPlainObject(c) && c["term"] !== undefined)), ...named.flatMap((n) => { const t = find(n); return t && !t.figure ? t.where.map((c) => ({ ...c, term: t.name })) : []; })] } } : given0;
  const kept = list(where).filter((c) => !(isPlainObject(c) && c["term"] !== undefined));
  const all = [...kept, ...used.filter((t) => t === figure || !t.figure).flatMap((t) => t.where.map((c) => ({ ...c, term: t.name })))];
  const { of: ___, how: ____, called: _____, ...plain } = rest;
  return { unknown, ask: { ...(figure ? { ...plain, ...(figure.of !== undefined ? { of: figure.of } : {}), how: figure.how, called: figure.name, figure: figure.name } : rest), ...(rows.length ? { terms: rows.map((t) => t.name) } : {}), ...(all.length ? { where: all } : {}) } };
}

/** For the model: which words there are, and how to use them. */
export function sayTerms(terms: readonly Known[]): string {
  const usable = terms.filter((t) => !t.lacks.length);
  if (!usable.length) return "";
  const say = (t: Known) => `- ${JSON.stringify(t.name)}${t.also.length ? ` (${t.also.map((a) => JSON.stringify(a)).join(", ")})` : ""}: ${t.readings ? `can mean ${t.readings.map((r) => JSON.stringify(r)).join(" or ")}. Write the object with the first of them, and the person is asked which` : t.figure ? "a figure" : "which rows count"}${t.about ? `. ${t.about}` : ""}`;
  return `These words are defined, and mean this and nothing else. Do not write out what they stand for. Name a figure in "figure", in place of "of" and "how". Name those that say which rows count in "terms": ["..."], a list, or inside "met" as {"term": "..."}. To show another defined word next to the one you name, as in "net and gross sales by region", put it in "beside". To stop using one of an earlier answer, put its name in "drop".\n${usable.map(say).join("\n")}`;
}
