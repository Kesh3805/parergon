/**
 * Whether an ask somebody else wrote may be answered: a model's, or one that was kept.
 *
 * Two things are checked. That it is one, over this data: its fields are there and its names are in them. And, given
 * the question, that it is this question's: a name of the data that was said must be in it, a figure in it must have
 * been said, and a thing left out must have been asked to be. An ask can be sound and still answer something else.
 */
import { formatNumber, humanize } from "../catalog/format.js";
import { besideOf, canStand, otherOf } from "./beside.js";
import { stems } from "./words.js";
import { editAsk, isEdit, lostThread, THOSE } from "./edit.js";
import { isPlainObject } from "../protocol/guards.js";
import { fieldsOf, metOf, TODAY, type Ask, type Beside, type Calc, type Condition, type End, type Figure, type Having, type How, type Stop, type Want } from "./ask.js";
import { gistOf, isNot, mentions, monthsIn, whensIn, type MentionOptions } from "./read.js";
import { nameAt, unlike, whenOf, worked } from "./run.js";
import { isAbsent, type Sheet, type Sheets } from "./sheet.js";
import { figureLabel, lower, rowsIn, unitOf } from "./say.js";
import { MOST_LINES, namesOf } from "./split.js";
import type { Step } from "./steps.js";
import { addDays, around, coarsest, daysIn, GRAINS, monthOf } from "./time.js";
import { asSide, isElsewhen, isSide, termsIn, withTerms } from "./terms.js";

export type AskProblem =
  | { readonly code: "shape"; readonly at: string }
  /** Two ends given, and no comparison of them asked for. */
  /** A change to an answer that is not there. */
  /** The two fields do not go together. */
  | { readonly code: "no-figure"; readonly why: Stop }
  | { readonly code: "no-last" }
  /** Each row was to weigh the same, and a rate is worked out over all of them. */
  | { readonly code: "weighted" }
  | { readonly code: "parts" }
  | { readonly code: "grain"; readonly by: string; readonly date: string; readonly grain: string }
  | { readonly code: "both"; readonly from: string; readonly to: string }
  | { readonly code: "lines"; readonly field: string; readonly most: number }
  | { readonly code: "average"; readonly by: string }
  | { readonly code: "ends" }
  /** Two times to compare, and no field that says when a row was. */
  | { readonly code: "no-dates"; readonly fields: readonly string[] }
  /** One of two times compared lies outside what "where" keeps, and would come out as nothing. */
  | { readonly code: "cut"; readonly said: string }
  /** The name says the figure was worked out, and it is a field as it stands. */
  | { readonly code: "misnamed"; readonly said: string; readonly field: string }
  | { readonly code: "no-field"; readonly field: string; readonly fields: readonly string[] }
  | { readonly code: "no-value"; readonly field: string; readonly value: unknown; readonly values: readonly unknown[] }
  /** The question names it, and the ask does not have it. */
  | { readonly code: "left-out"; readonly said: string; /** For several names of one field, over time: the field to draw a line for each of. */ readonly split?: string }
  /** The ask has a figure the question does not. */
  | { readonly code: "added"; readonly figure: number; /** What the lengths that were said come to in that field. */ readonly lengths?: readonly number[]; readonly unit?: string }
  | { readonly code: "turned"; readonly said: string }
  /** The question has a defined word, and the ask does not use it. */
  | { readonly code: "term"; readonly said: string; readonly figure: boolean }
  | { readonly code: "no-term"; readonly said: string; readonly terms: readonly string[] }
  /** The question has a defined word that is made of fields these rows do not have. */
  | { readonly code: "lacks"; readonly said: string; readonly fields: readonly string[] }
  /** The question has a word that is about the days up to today, and asks for another time. */
  | { readonly code: "now"; readonly said: string }
  /** The question has a word with more than one meaning, and only the person can say which. */
  | { readonly code: "choose"; readonly said: string; readonly readings: readonly string[] };
export type Checked = { readonly ok: true; readonly ask: Ask; readonly sheet: Sheet; /** What looks unlike the question and may be meant all the same, in words for the model. Ask once whether it is. */ readonly doubts: readonly string[]; /** The same for the person, for when it is answered all the same. */ readonly notes: readonly string[]; /** A doubt that makes it the answer to another question. When the model stands by it, the person says whether that will do. */ readonly unused?: readonly [Stop, readonly Step[]] } | { readonly ok: false; readonly problems: readonly AskProblem[]; /** Unlike the question besides, and worth asking once before the person is asked anything. */ readonly doubts?: readonly string[]; /** For a word with more than one meaning: an ask for each. */ readonly next?: readonly Step[] };

const WANTS: readonly Want[] = ["value", "rank", "change", "share", "trend", "rows"];
const HOWS: readonly How[] = ["sum", "avg", "median", "min", "max", "count", "distinct"];
const FINER: Readonly<Partial<Record<string, "month" | "day">>> = { year: "month", quarter: "month", month: "day", week: "day" };
/** What a length of time is divided by to say it in a longer unit. */
const LONGER: Readonly<Record<string, readonly number[]>> = { ms: [1000, 60_000, 3_600_000], s: [60, 3600, 86_400], min: [60, 1440] };
const LIMITS = ["above", "below", "atLeast", "atMost"] as const;
const DAY = /^\d{4}-\d\d-\d\d$/;

export interface CheckOptions extends MentionOptions {
  /** What was asked before in the same conversation: a figure or a name said there may be meant still. */
  readonly earlier?: readonly string[];
  /** Meanings the person has picked for words that have more than one, the newest first. They hold for the rest of the conversation. */
  readonly picked?: readonly string[];
  /** The ask that was answered last, which a change to it is made to. */
  readonly last?: Ask;
}

/** Whether it is an ask over this data, whatever was asked. Apart from `checkAsk`, so that a page which only changes answers does not load the reading of questions. */
export function readAsk(value: unknown, { sheets }: Sheets): { readonly ok: true; readonly ask: Ask; readonly sheet: Sheet } | { readonly ok: false; readonly problems: readonly AskProblem[] } {
  const problems: AskProblem[] = [];
  const bad = (at: string) => void problems.push({ code: "shape", at });
  if (!isPlainObject(value)) return { ok: false, problems: [{ code: "shape", at: "" }] };
  const sheet = sheets.find((s) => s.path === value["over"]) ?? (sheets.length === 1 ? sheets[0] : sheets.find((s) => s.label === value["over"]));
  if (!sheet) return { ok: false, problems: [{ code: "shape", at: "over" }] };
  const one = clean(value, sheet, problems, bad, true);
  const ask = one && !problems.length ? withBeside(one, value["beside"], sheet, problems) : one;
  return ask && !problems.length ? { ok: true, ask, sheet } : { ok: false, problems };
}
/** What stands beside it is made anew from its name, or, on a page that has no definitions, read as strictly as the ask itself. */
function withBeside(ask: Ask, said: unknown, sheet: Sheet, problems: AskProblem[]): Ask {
  const name = typeof said === "string" ? said : isPlainObject(said) ? said["name"] : undefined;
  if (typeof name !== "string") return ask;
  if (sheet.terms) {
    const known = sheet.terms.find((t) => [t.name, ...t.also].some((n) => n.toLowerCase() === name.toLowerCase()));
    if (!known) problems.push({ code: "no-term", said: name, terms: sheet.terms.filter((t) => !t.lacks.length).map((t) => t.name) });
    const beside = known && besideOf(ask, known.name, sheet.terms);
    return beside ? { ...ask, beside } : ask;
  }
  const other = canStand(ask) ? otherOf({ ...ask, beside: said as Beside }) : undefined;
  const read = other && clean(other as unknown as Readonly<Record<string, unknown>>, sheet, [], () => {}, true);
  if (!read) return ask;
  const where = (read.where ?? []).filter((c) => c.term === name);
  return { ...ask, beside: { name, instead: String((said as Beside).instead), ...(read.figure && read.of !== undefined ? { of: read.of } : {}), how: read.how, ...(where.length ? { where } : {}) } };
}
export function checkAsk(value: unknown, sheets: Sheets, question?: string, options: CheckOptions = {}): Checked {
  if (isEdit(value) && !options.last) return { ok: false, problems: [{ code: "no-last" }] };
  // Whose words they are is for the app to say: with none defined, an ask may not claim one.
  if (question !== undefined) sheets = { ...sheets, sheets: sheets.sheets.map((s) => (s.terms ? s : { ...s, terms: [] })) };
  const taken = readAsk(isEdit(value) ? editAsk(options.last!, value) : value, sheets);
  if (!taken.ok) return taken;
  let read = taken;
  const { called } = read.ask;
  if (question !== undefined && called && !read.ask.figure) {
    const { called: _, ...plain } = read.ask;
    // A word with two meanings is no name for one of them, and "units sold" is none for a number of orders.
    // Nor is "category gets refunded the most".
    const loose = /\b(the (most|least)|gets)\b/i.test(called) || read.sheet.terms?.some((t) => (t.readings || t.figure) && [t.name, ...t.also].some((n) => stems(n).join(" ") === stems(called).join(" ")));
    const other = read.ask.how === "count" && /\b(units?|items?|pieces?|quantit(?:y|ies)|volumes?|sales)\b/i.test(called) && !stems(called).some((w) => read.sheet.nouns.includes(w));
    // 3,862 is no "percentage of orders refunded".
    const part = PART.test(called) && !isPart(read.ask, read.sheet);
    if (loose || other || part) read = { ...read, ask: plain };
  }
  // "How many ratings" are the rows that have one, as COUNT(rating) is.
  const held = question !== undefined && read.ask.how === "count" && read.ask.want !== "rows" ? read.sheet.columns.find((c) => c.key === read.ask.of && c.role === "measure") : undefined;
  if (held && !read.ask.where?.some((c) => c.field === held.key) && held.stems.some((w) => stems(question!).includes(w) && !read.sheet.nouns.includes(w))) read = { ...read, ask: { ...read.ask, where: [...(read.ask.where ?? []), { field: held.key, not: [null] }] } };
  const problems: AskProblem[] = [];
  // Two dates divided, or euros less hours: sent back, and not told to the person as if they had asked for it.
  for (const f of [read.ask.of, ...(read.ask.where ?? []).map((c) => c.field)]) if (f !== undefined && typeof f !== "string") { const made = worked(f, read.sheet); if ("stop" in made) problems.push({ code: "no-figure", why: made }); }
  const odd = unlike(read.ask, read.sheet);
  if (odd) problems.push({ code: "no-figure", why: odd });
  if (question === undefined) return problems.length ? { ok: false, problems } : { ...read, doubts: [], notes: [] };
  /** The same ask with one meaning of a word in it, and no other. */
  const as = (r: string, readings: readonly string[]) => {
    const { figure: _, terms, ...rest } = read.ask;
    const left = (terms ?? []).filter((t) => !readings.includes(t));
    const known = (name: string) => read.sheet.terms!.find((t) => t.name === name)!;
    const side = asSide(read.ask, readings.map(known), known(r));
    if (side) return readAsk({ ...read.ask, of: { over: side }, called: `${lower(figureLabel(side[0], read.sheet))} as a share of ${r}` }, sheets);
    return readAsk(read.sheet.terms!.find((t) => t.name === r)!.figure ? { ...rest, terms: left, figure: r } : { ...read.ask, terms: [...left, r] }, sheets);
  };
  const { bare, choose, doubts, picked } = defined(read.ask, read.sheet, question, options, problems);
  faithful(read.ask, read.sheet, bare, options, problems);
  if (problems.length) return { ok: false, problems };
  // "Leave out the app" of a ranking is a ranking still.
  const turnedInto: Doubt[] = isEdit(value) && options.last && options.last.want !== "rows" && read.ask.want === "rows" && !/\b(list|rows?|records?|entries|each|every|individual|show|see|which|details?|items?|them|those|ones)\b/i.test(question) && !stems(question).some((w) => read.sheet.nouns.includes(w)) ? [{ ask: `The answer on the page is not a list of rows, and this makes it one. Write only what the question changes, without "want". If they ask to see the rows, send exactly the same again.` }] : [];
  if (options.last) turnedInto.push(...lostThread(value, read.ask, options.last, question).map((ask) => ({ ask })));
  if (choose) {
    const next = choose.readings.flatMap((r): Step[] => {
      const one = as(r, choose.readings);
      // "Active customers" says nothing of October, and is not there to pick.
      return one.ok && !isElsewhen(one.ask, read.sheet.terms!.find((t) => t.name === r)!) ? [{ text: r[0]!.toUpperCase() + r.slice(1), ask: one.ask, reading: r }] : [];
    });
    const both = next.length === 2 && next[0]!.ask.beside === undefined && (next[0]!.ask.figure || next[0]!.ask.terms) ? besideOf(next[0]!.ask, next[1]!.reading!, read.sheet.terms!) : undefined;
    if (both) next.push({ text: "Show both", ask: { ...next[0]!.ask, beside: both } });
    // The buttons carry the rest of the ask, so the wrong November would be in each of them.
    const { of } = read.ask;
    const meanings = choose.readings.map((r) => read.sheet.terms!.find((t) => t.name === r)!);
    // "Refunds as a share of sales" has two figures in it, and a button for one of them would lose the other.
    // "Its" is about what was just shown, even when the ask is a new one.
    const before = (isEdit(value) || /\b(its|their|that|those|these|this)\b/i.test(question)) && !options.last?.figure && /\b(share|percent\w*|proportion|fraction|ratio|rate|relative|part)\b/i.test(question) ? options.last?.of : undefined;
    const about = read.ask.figure ? before : of;
    const aside: Doubt[] = typeof about === "string" && read.ask.how === "sum" && meanings.every((t) => t.figure && JSON.stringify(t.of) !== JSON.stringify(about)) ? [{ ask: `The question says "${choose.said}", and the figure is ${JSON.stringify(about)}. If one is asked as a part of the other, write "want": "rank" or "value", "how": "sum" and "of": ${JSON.stringify({ over: [about, meanings.find((t) => typeof t.of === "string")?.of ?? meanings[0]!.of] })}, without "figure". If not, send exactly the same again.` }] : [];
    const besides = [...aside, ...turnedInto, ...doubtsOf(read.ask, read.sheet, bare, options)].filter((d) => !d.unused).map((d) => d.ask);
    return { ok: false, problems: [{ code: "choose", said: choose.said, readings: choose.readings }], next, ...(besides.length ? { doubts: besides } : {}) };
  }
  if (picked) {
    // A model that writes the other meaning is not asked again: this was the person's to say, and they have.
    const one = as(picked.reading, picked.readings);
    return one.ok ? checkAsk(one.ask, sheets, question, options) : one;
  }
  const all = [...doubts, ...turnedInto, ...doubtsOf(read.ask, read.sheet, bare, options)];
  const unused = all.find((d) => d.unused)?.unused;
  // A count of everything goes by its own name, and not by that of what was asked for.
  const { called: _, ...every } = read.ask;
  const count = formatNumber(read.sheet.held ?? read.sheet.rows.length);
  const step = { text: every.terms?.length || every.by || every.where?.length || every.how !== "count" ? `Go on without ${(unused ?? []).map((w) => `\u201c${w}\u201d`).join(" and ")}` : `Count all ${count} ${rowsIn(every, read.sheet)}`, ask: every };
  return { ...read, doubts: all.map((d) => d.ask), notes: all.flatMap((d) => d.note ?? []), ...(unused ? { unused: [{ stop: "unused" as const, said: unused }, [step]] as const } : {}) };
}

/** What a doubt says to the model, and to the person when the model has said that it meant it. */
interface Doubt {
  readonly ask: string;
  readonly note?: string;
  /** What nothing in the ask stands for, when it would have said which rows count. */
  readonly unused?: readonly string[];
}
/** Words the app has defined: each one in the question is used, and none with two meanings is settled by a model. */
function defined(ask: Ask, sheet: Sheet, question: string, options: CheckOptions, problems: AskProblem[]): { readonly bare: string; readonly choose?: { readonly said: string; readonly readings: readonly string[] }; readonly picked?: { readonly reading: string; readonly readings: readonly string[] }; readonly doubts: readonly Doubt[] } {
  const terms = sheet.terms ?? [];
  if (!terms.length) return { bare: question, doubts: [] };
  const own = [ask, ...(ask.among ? [ask.among] : [])];
  const names = own.flatMap((a) => (a.where ?? []).flatMap((c) => (c.term ? [] : [...(c.is ?? []), ...(c.not ?? [])].filter((v) => typeof v === "string"))));
  const { said, bare } = termsIn(question, terms, isNot, names);
  // Active in the last 30 days, and in October: together they are nobody, and that is no answer about October.
  for (const a of own) for (const t of terms) if ((a.figure === t.name || a.terms?.includes(t.name)) && isElsewhen(a, t)) problems.push({ code: "now", said: t.name });
  const used = own.flatMap((a) => [...(a.figure ? [a.figure] : []), ...(a.terms ?? []), ...metOf(a.of).flatMap((c) => c.term ?? []), ...(a.beside ? [a.beside.name] : []), ...terms.filter((t) => isSide(a, t)).map((t) => t.name)]);
  const doubts: Doubt[] = [];
  let choose: { said: string; readings: readonly string[] } | undefined;
  let picked: { reading: string; readings: readonly string[] } | undefined;

  for (const { term: t, not } of said) {
    if (t.lacks.length) problems.push({ code: "lacks", said: t.name, fields: t.lacks });
    // The other way round it is not defined, so whatever stands for it is a guess and is told as one.
    else if (not) doubts.push({ ask: `The question leaves out "${t.name}", which is a defined word, and there is no way to name its opposite. If what you wrote is the opposite of it, send exactly the same again.`, note: `Which are not \u201c${t.name}\u201d was worked out for this question, and is not a definition of yours.` });
    else if (t.readings) {
      if (said.some((s) => t.readings!.includes(s.term.name))) continue;
      // Both, next to each other, leave nothing to choose.
      if (ask.beside && t.readings.includes(ask.beside.name) && t.readings.includes(ask.beside.instead)) continue;
      // Only what they said themselves: that a question asked for gross sales once does not make "sales" gross.
      const reading = options.picked?.find((n) => t.readings!.includes(n));
      if (!reading) choose = { said: t.name, readings: t.readings };
      else if (!used.includes(reading)) picked = { reading, readings: t.readings };
    } else if (!used.includes(t.name) && t.figure && said.some((s) => s.term.figure && used.includes(s.term.name))) doubts.push({ ask: `The question also says "${t.name}", and this has one figure. To show both next to each other, add "beside": ${JSON.stringify(t.name)}. If only this one is asked for, send exactly the same again.`, note: `This does not say anything about \u201c${t.name}\u201d.` });
    else if (!used.includes(t.name)) problems.push({ code: "term", said: t.name, figure: t.figure });
  }
  const heard = new Set([...said, ...(options.earlier ?? []).flatMap((q) => termsIn(q, terms, isNot).said)].flatMap((s) => [s.term.name, ...(s.term.readings ?? [])]));
  // "Net and gross sales" has one of the names in full, and means both.
  if (ask.beside) for (const t of terms) if (t.readings?.some((r) => heard.has(r))) for (const r of t.readings) heard.add(r);
  const unsaid = used.filter((n) => !heard.has(n) && options.last?.figure !== n && !options.last?.terms?.includes(n));
  if (unsaid.length) doubts.push({ ask: `Nobody has said ${unsaid.map((n) => JSON.stringify(n)).join(" or ")}. If the question means that in other words, send exactly the same again.` });
  return { bare, doubts, ...(choose ? { choose } : {}), ...(picked ? { picked } : {}) };
}

function clean(raw: Readonly<Record<string, unknown>>, sheet: Sheet, problems: AskProblem[], bad: (at: string) => void, outer: boolean): Ask | undefined {
  // Without definitions here, as in a page that only shows an answer, what the words stood for is already in it.
  const defs = sheet.terms ? withTerms(raw, sheet.terms) : undefined;
  const v = defs?.ask ?? raw;
  const keys = sheet.columns.map((c) => c.key);
  const field = (x: unknown, at: string): x is string => {
    if (typeof x !== "string") return bad(at), false;
    if (!keys.includes(x)) return problems.push({ code: "no-field", field: x, fields: keys }), false;
    return true;
  };
  /** How much larger the field's own unit makes a figure than the one the ask was written in: 60 for minutes of a field in seconds. */
  let scale = 1;
  const calc = (x: unknown, at: string, depth = 0): Figure | undefined => {
    if (x === TODAY && depth && sheet.today) return x;
    if (typeof x === "string") return field(x, at) ? x : undefined;
    if (isPlainObject(x) && Object.keys(x).length === 1 && Array.isArray(x["met"])) {
      const met = depth || at !== "of" ? [] : conditionsOf(x["met"], "of.met");
      scale = 1;
      return met.length ? { met } : (bad(at), undefined);
    }
    const [op, parts] = isPlainObject(x) ? (Object.entries(x)[0] ?? []) : [];
    if (!isPlainObject(x) || Object.keys(x).length !== 1 || !["minus", "plus", "times", "over"].includes(op!) || !Array.isArray(parts) || parts.length !== 2 || depth > 3) return bad(at), undefined;
    // "In minutes", "in dollars": the unit is known and written by the one who draws it, so the figure stays as it is.
    if (typeof parts[1] === "number" && (op === "over" || op === "times")) {
      const inner = calc(parts[0], at, depth + 1);
      if (inner === undefined) return undefined;
      const made = typeof inner === "string" ? undefined : worked(inner, sheet);
      const unit = made && !("stop" in made) ? made.sheet.columns.at(-1)!.unit : sheet.columns.find((c) => c.key === inner)?.unit;
      const n = parts[1];
      const only = op === "over" ? !!LONGER[unit ?? ""]?.includes(n) || (n === 100 && (unit === "%" || unit?.endsWith("/100"))) : n === 100 && unit === "ratio";
      scale *= op === "over" ? n : 1 / n;
      return only ? inner : (bad(at), undefined);
    }
    const [[a, x1], [b, x2]] = parts.map((p) => { scale = 1; return [calc(p, at, depth + 1), scale] as const; }) as [readonly [Figure | undefined, number], readonly [Figure | undefined, number]];
    // Minutes less seconds is neither.
    if ((op === "minus" || op === "plus") && x1 !== x2) return bad(at), undefined;
    // Less itself, or per itself, it is always the same.
    if ((op === "minus" || op === "over") && a !== undefined && JSON.stringify(a) === JSON.stringify(b)) return bad(at), undefined;
    scale = op === "over" ? x1 / x2 : op === "times" ? x1 * x2 : x1;
    return a === undefined || b === undefined ? undefined : ({ [op!]: [a, b] } as unknown as Calc);
  };
  const limits = (x: Readonly<Record<string, unknown>>, at: string, by = 1) => Object.fromEntries(LIMITS.flatMap((k) => (x[k] === undefined || x[k] === null ? [] : typeof x[k] === "number" ? [[k, Number(((x[k] as number) * by).toPrecision(15))]] : (bad(`${at}.${k}`), []))));
  const list = (x: unknown): unknown[] => (Array.isArray(x) ? x : [x]);
  const span = (x: unknown, at: string) => (isPlainObject(x) && DAY.test(String(x["from"])) && DAY.test(String(x["to"])) && String(x["from"]) <= String(x["to"]) ? { from: String(x["from"]), to: String(x["to"]) } : (bad(at), undefined));

  const conditionsOf = (all: unknown, of: string): Condition[] => (all == null ? [] : list(all)).flatMap((c, i): Condition[] => {
    const at = `${of}.${i}`;
    if (!isPlainObject(c)) return bad(at), [];
    scale = 1;
    const made = calc(c["field"], `${at}.field`);
    if (made === undefined) return [];
    const f = typeof made === "string" ? made : "";
    const column = sheet.columns.find((x) => x.key === f) ?? { role: "measure" };
    const held = sheet.rows.map((r) => r[f]);
    const term = typeof c["term"] === "string" ? { term: c["term"] } : {};
    const known = (x: unknown): unknown[] => {
      const found = held.find((h) => h === x);
      // Written another way, it means each spelling there is.
      const near = found === undefined && x !== null ? [...new Set(held.filter((h) => !isAbsent(h) && String(h).trim().toLowerCase() === String(x).trim().toLowerCase()))] : [];
      if (near.length) return near;
      if (x === null && !held.some((h) => isAbsent(h, column.role === "measure" || column.role === "time"))) return [null];
      if (found === undefined && x !== null && column.role !== "measure" && column.role !== "flag" && !("more" in column) && !c["term"]) return problems.push({ code: "no-value", field: f, value: x, values: [...new Set(held)].slice(0, 12) }), [];
      return [found ?? x];
    };
    const than = c["than"];
    // "Below" a day is before it.
    const edge = (k: (typeof LIMITS)[number], by: number) => (column.role === "time" && typeof c[k] === "string" && DAY.test(c[k]) ? addDays(c[k], by) : undefined);
    const [since, until] = [edge("above", 1) ?? edge("atLeast", 0), edge("below", -1) ?? edge("atMost", 0)];
    const stretch = since || until ? (c["during"] ?? { from: since ?? "0001-01-01", to: until ?? "9999-12-31" }) : c["during"];
    const during = stretch == null ? undefined : span(stretch, `${at}.during`);
    const outside = c["outside"] == null ? undefined : span(c["outside"], `${at}.outside`);
    if ((during || outside) && column.role !== "time") return bad(`${at}.during`), [];
    const out = {
      field: made,
      ...("is" in c ? { is: list(c["is"]).flatMap(known) } : {}),
      ...("not" in c ? { not: list(c["not"]).flatMap(known) } : {}),
      ...(since || until ? {} : limits(c, at, scale)),
      ...(during ? { during } : {}),
      ...(outside ? { outside } : {}),
      ...(isPlainObject(than) && field(than["field"], `${at}.than`) ? { than: { field: than["field"], is: than["is"] === "less" || than["is"] === "same" ? than["is"] : "more" } } : {}),
    } as Condition;
    // "Is one of nothing" is a condition nobody finished, and would find no rows.
    if (Object.keys(out).length < 2 || [c["is"], c["not"]].some((x) => Array.isArray(x) && !x.length)) bad(at);
    // One condition for each way of saying it: the engine takes the first of these it finds.
    const { field: name, ...rest } = out;
    // "Is 2025-Q1" is that quarter, and is said and changed as one. A time of day stays what it is.
    const only = rest.is?.length === 1 && !during && !sheet.held && column.role === "time" && !/\d{5}|:/.test(String(rest.is[0])) ? whenOf(rest.is[0]) : undefined;
    if (only) Object.assign(rest, { is: undefined, during: { from: only.from, to: only.to } });
    const amounts = Object.fromEntries(LIMITS.flatMap((k) => (rest[k] === undefined ? [] : [[k, rest[k]]])));
    return [...(["is", "not", "during", "outside", "than"] as const).flatMap((k) => (rest[k] === undefined ? [] : [{ field: name, [k]: rest[k], ...term } as Condition])), ...(Object.keys(amounts).length ? [{ field: name, ...amounts, ...term } as Condition] : [])];
  });
  if (sheet.terms) for (const said of defs!.unknown) problems.push({ code: "no-term", said, terms: sheet.terms.filter((t) => !t.lacks.length).map((t) => t.name) });
  // The part of the rows that meets something is a figure already, and has no parts.
  const part = v["want"] === "share" && isPlainObject(v["of"]) && "met" in v["of"];
  const want = (part ? (v["by"] ? "rank" : "value") : (v["want"] === "tally" && v["tally"]) || (v["want"] === "rank" && v["how"] === "distinct" && v["of"] === v["by"] && v["tally"] !== true) ? "value" : v["want"] ?? (v["from"] && v["to"] ? "change" : v["by"] ? "rank" : v["of"] || v["how"] ? "value" : v["where"] ? "rows" : undefined)) as Want;
  if (!WANTS.includes(want)) bad("want");
  if (want !== "change" && (v["from"] != null || v["to"] != null)) problems.push({ code: "ends" });
  // A part of the rows is their average, whatever word was used for it.
  const how = (isPlainObject(v["of"]) && "met" in v["of"] && !["median", "min", "max", "distinct"].includes(v["how"] as string) ? "avg" : v["how"] ?? "sum") as How;
  if (!HOWS.includes(how)) bad("how");
  let of = v["of"] == null ? undefined : calc(v["of"], "of");
  const ofScale = scale;
  if (v["of"] == null && how !== "count" && want !== "rows" && want !== "change") bad("of");
  // Different markets for each market are always one.
  const by = v["by"] == null || (how === "distinct" && v["of"] === v["by"] && v["tally"] !== true) ? undefined : field(v["by"], "by") ? v["by"] : undefined;
  if (!by && (want === "rank" || want === "share" || want === "trend") && v["by"] == null) want === "share" ? problems.push({ code: "parts" }) : bad("by");
  let grain = v["grain"] == null ? undefined : ["weekday", ...GRAINS].includes(v["grain"] as string) ? (v["grain"] as Ask["grain"]) : (bad("grain"), undefined);

  let where = conditionsOf(v["where"], "where");
  // Kept to those that were cancelled, all of them were cancelled. The condition belongs to the part.
  const sure = (m: Condition, w: Condition) => m.field === w.field && typeof m.field === "string" && (JSON.stringify(m) === JSON.stringify(w) || (!!w.during && m.not?.length === 1 && m.not[0] === null));
  const inner = metOf(of);
  if (inner.length && inner.every((m) => where.some((w) => sure(m, w)))) {
    const moved = where.filter((w) => inner.some((m) => sure(m, w)));
    of = { met: moved };
    where = where.filter((w) => !moved.includes(w));
  }
  const having = (v["having"] == null ? [] : list(v["having"])).flatMap((h, i): Having[] => {
    const at = `having.${i}`;
    if (!isPlainObject(h) || !["value", "change", "percent", "count", "before"].includes(h["on"] as string)) return bad(at), [];
    const amounts = limits(h, at, h["on"] === "percent" || h["on"] === "count" ? 1 : ofScale);
    return Object.keys(amounts).length ? [{ on: h["on"] as Having["on"], ...amounts }] : (bad(at), []);
  });
  const end = (x: unknown, at: string): End | undefined => {
    if (x == null) return undefined;
    if (typeof x === "string") return field(x, at) ? { key: x } : undefined;
    // Days that are given say which rows. A name beside them is not a second end.
    if (isPlainObject(x) && "key" in x && !(x["from"] && x["to"])) return field(x["key"], at) ? { key: x["key"] } : undefined;
    const s = span(isPlainObject(x) && isPlainObject(x["span"]) ? x["span"] : x, at);
    const on = isPlainObject(x) && x["on"] != null ? (field(x["on"], `${at}.on`) && sheet.columns.some((c) => c.key === x["on"] && c.role === "time") ? (x["on"] as string) : (bad(`${at}.on`), undefined)) : undefined;
    return s && { span: s, said: isPlainObject(x) && typeof x["said"] === "string" ? x["said"] : `${s.from} to ${s.to}`, ...(on ? { on } : {}) };
  };
  const [from, to] = [end(v["from"], "from"), end(v["to"], "to")];
  if (want === "change" && (!from || !to)) bad(from ? "to" : "from");
  if (want === "change" && from && "span" in from && !sheet.columns.some((c) => c.role === "time")) problems.push({ code: "no-dates", fields: sheet.columns.filter((c) => c.period).map((c) => c.key) });
  if (want === "change" && of === undefined && from && "span" in from) bad("of");
  if (want === "change" && from && to && "key" in from !== "key" in to) bad("from");
  // What is in both would be compared with itself.
  if (want === "change" && from && to && "span" in from && "span" in to && from.span.from <= to.span.to && to.span.from <= from.span.to) problems.push({ code: "both", from: `${from.span.from} to ${from.span.to}`, to: `${to.span.from} to ${to.span.to}` });
  // Orders placed in one month against orders paid in another are two questions.
  if (from && to && "on" in from && "on" in to && from.on !== to.on) bad("to.on");
  if (grain && by && sheet.columns.find((c) => c.key === by)?.role !== "time" && sheet.columns.some((c) => c.role === "time") && !sheet.rows.some((r) => whenOf(r[by]))) problems.push({ code: "grain", by, date: sheet.columns.find((c) => c.role === "time")!.key, grain });
  if (grain === "weekday" && want === "trend") bad("want");
  // Within October a figure for each month is one figure, and goes nowhere.
  const stretch = want === "trend" ? where.find((c) => c.field === by && c.during)?.during : undefined;
  const timeline = sheet.columns.find((c) => c.key === by);
  while (stretch && timeline && grain && FINER[grain] && nameAt({ grain }, timeline, stretch.from) === nameAt({ grain }, timeline, stretch.to)) grain = FINER[grain];
  // What is kept by the month cannot be said by the week.
  if (timeline && grain && grain !== "weekday") grain = coarsest(sheet.rows.map((r) => whenOf(r[timeline.key])?.grain), grain);
  // From the web to the app is no way through time.
  const along = want === "trend" ? sheet.columns.find((c) => c.key === by) : undefined;
  if (along && along.role !== "time" && !sheet.rows.some((r) => whenOf(r[along.key]) || (typeof r[along.key] === "string" && monthOf(r[along.key] as string)))) bad("trend");
  const order = v["order"] == null ? undefined : v["order"] === "asc" || v["order"] === "desc" ? v["order"] : (bad("order"), undefined);
  const top = v["top"] == null ? undefined : Number.isInteger(v["top"]) && (v["top"] as number) > 0 ? (v["top"] as number) : (bad("top"), undefined);
  const split = v["split"] == null || v["split"] === by ? undefined : want === "trend" && field(v["split"], "split") && ["name", "flag"].includes(sheet.columns.find((c) => c.key === v["split"])!.role) ? v["split"] : (bad("split"), undefined);
  const names = split ? namesOf({ where }, split, sheet) : [];
  if (split && (names.length > MOST_LINES || sheet.columns.some((c) => c.key === split && c.more && !where.some((w) => w.field === split && w.is)))) problems.push({ code: "lines", field: split, most: MOST_LINES });
  const show = v["show"] == null ? undefined : list(v["show"]).filter((x): x is string => field(x, "show"));
  const among = v["among"] == null || !outer ? undefined : isPlainObject(v["among"]) ? clean(v["among"], sheet, problems, bad, false) : (bad("among"), undefined);
  const rankBy = v["rankBy"] == null ? undefined : ["value", "change", "percent"].includes(v["rankBy"] as string) ? (v["rankBy"] as Ask["rankBy"]) : (bad("rankBy"), undefined);
  // Two times are compared over what lies in them, so a stretch that holds both says nothing more.
  const spans = want === "change" ? [from, to].flatMap((e) => (e && "span" in e ? [e] : [])) : [];
  const kept = where.filter((c) => {
    // About another date it narrows, and says something else.
    const on = spans.find((e) => e.on)?.on ?? sheet.columns.find((x) => x.role === "time")?.key;
    if (!c.during || !spans.length || c.field !== on) return true;
    const cut = spans.find((e) => e.span.from < c.during!.from || e.span.to > c.during!.to);
    if (cut) problems.push({ code: "cut", said: cut.said });
    return !!cut;
  });
  // One figure has nothing to pick from. Whether it went up is in the answer.
  if (having.length && !by) { if (want === "change") having.length = 0; else bad("having"); }
  const called = typeof v["called"] === "string" ? v["called"] : "";
  const plain = typeof of === "string" ? sheet.columns.find((c) => c.key === of) : undefined;
  const figure = typeof v["figure"] === "string" ? v["figure"] : undefined;
  const named = sheet.terms?.find((t) => t.figure && !t.lacks.length && t.name.toLowerCase() === called.toLowerCase());
  if (!figure && named) problems.push({ code: "term", said: named.name, figure: true });
  if (plain && !figure && !named && how !== "count" && how !== "distinct") {
    const word = /\b(net|profit|margin)\b/i.exec(called)?.[1] ?? (how === "sum" && plain.adds !== "rate" ? /\b(per|rate|ratio)\b/i.exec(called)?.[1] : undefined);
    if (word && !new RegExp(word, "i").test(`${plain.key} ${plain.label} ${plain.about ?? ""}`)) problems.push({ code: "misnamed", said: word, field: plain.key });
  }
  // Paid less refunded is no profit until something that was spent is in it.
  if (of !== undefined && !figure && !named && typeof of !== "string") {
    const word = /\b(profit|margin)\b/i.exec(called)?.[1];
    if (word && !fieldsOf(of).some((k) => /cost|expense|cogs|spen[dt]|wage|fee|profit|margin/i.test(k))) problems.push({ code: "misnamed", said: word, field: fieldsOf(of).join(" and ") });
  }
  if (problems.length) return undefined;
  // A figure for each of one thing is that thing's figure. A place in an order needs the others.
  const average = v["tally"] === "average";
  if (average && (!by || want === "change" || (of === undefined && how !== "count") || how === "min" || how === "max" || how === "median")) return bad("tally"), undefined;
  // One figure, and a thing to have one for each of: the average of its rows for each, or the average one of them.
  if (how === "avg" && by && v["want"] === "value" && !v["tally"] && !metOf(of).length) return problems.push({ code: "average", by }), undefined;
  // November against October has nothing in it that is in both, when it is split by month.
  const within = want === "change" && !!by && grain !== "weekday" && spans.length === 2 && by === (spans.find((e) => e.on)?.on ?? sheet.columns.find((x) => x.role === "time")?.key);
  const alone = within || (want === "change" && !!by && !v["tally"] && !having.length && kept.some((c) => c.field === by && c.is?.length === 1));
  const meant = average ? "value" : want === "value" && by && v["tally"] !== true ? "rank" : want;
  return {
    over: sheet.path,
    want: meant,
    how: average && how === "avg" ? "sum" : how,
    ...(of !== undefined ? { of } : from && "key" in from ? { of: from.key } : {}),
    ...(figure ? { figure } : {}),
    ...(list(v["terms"] ?? []).length ? { terms: list(v["terms"]).map(String) } : {}),
    ...(typeof v["called"] === "string" && !(NO_NAME.test(v["called"].trim()) && !figure) && (figure || /^[^\d\n]{2,40}$/.test(v["called"].trim())) ? { called: v["called"].trim() } : {}),
    ...(by && !alone ? { by } : {}),
    ...(split && names.length > 1 ? { split } : {}),
    ...(grain && !within ? { grain } : {}),
    ...(kept.length ? { where: kept } : {}),
    ...(having.length ? { having } : {}),
    ...(from && to ? { from, to } : {}),
    ...(rankBy ? { rankBy } : {}),
    // The largest first, unless it was said otherwise: nobody reads a list of figures to find it.
    ...(order || top !== undefined || meant === "rank" || (want === "change" && by && !alone) ? { order: order ?? "desc" } : {}),
    ...(top !== undefined && !alone && !average ? { top } : {}),
    ...(average ? { tally: "average" as const } : v["tally"] === true && by ? { tally: true } : {}),
    ...(show?.length ? { show } : {}),
    ...(among ? { among } : {}),
  };
}

const LENGTHS: Readonly<Record<string, number>> = { second: 1, sec: 1, minute: 60, min: 60, hour: 3600, hr: 3600, day: 86_400, week: 604_800 };
const HELD_IN: Readonly<Record<string, number>> = { ms: 0.001, s: 1, min: 60, h: 3600, hours: 3600, days: 86_400 };
/** Lengths of time that are said, in seconds: "an hour", "half a day", "2 weeks". */
const lengthsIn = (text: string): number[] =>
  [...text.matchAll(/\b(half an?|an?|one|\d+(?:\.\d+)?)[\s-]+(second|sec|minute|min|hour|hr|day|week)s?\b/gi)].map(([, n, unit]) => (/^half/i.test(n!) ? 0.5 : /^(an?|one)$/i.test(n!) ? 1 : Number(n)) * LENGTHS[unit!.toLowerCase()]!);

/** Fields of which one value alone is kept, so there is nothing to tell apart. */
const oneOf = (ask: Ask): string[] => (ask.where ?? []).flatMap((c) => (typeof c.field === "string" && c.is?.length === 1 ? [c.field] : []));
const PART = /\b(percent(age)?|proportion|fraction|share)\b|%/i;
/** "Over 20%" is a limit that was said, and does not ask for one. */
const spokenPercent = (question: string): boolean => /\d\s*(%|percent)/i.test(question);
/** Whether the figure is a part of something, or says how much of itself something moved. */
const isPart = (ask: Ask, sheet: Sheet): boolean => ask.want === "share" || ask.want === "change" || metOf(ask.of).length > 0 || (typeof ask.of === "object" && "over" in ask.of) || ask.beside !== undefined || (ask.how !== "count" && ask.how !== "distinct" && ["%", "ratio"].includes(unitOf(ask.of, sheet) ?? ""));

/** What a figure that was said may be multiplied by. 150 euros are 15,000 only where the field counts cents. */
const timesOf = (unit: string | undefined): readonly number[] =>
  unit === undefined ? [1, 100, 0.01, 1000, 60, 3600, 0.001] : unit.endsWith("/100") ? [1, 100] : unit === "ratio" ? [1, 0.01] : unit === "%" || /^[A-Z]{3}$/.test(unit) ? [1] : LONGER[unit] ? [1, 1000, ...LONGER[unit]!] : [1, 1000, 1024, 1e6, 1e9, 0.001];

/** Whether the ask is about what was said. It proves a reading wrong, and none right. */
function faithful(ask: Ask, sheet: Sheet, question: string, options: CheckOptions, problems: AskProblem[]): void {
  const said = mentions(question, sheet, options);
  const conditions = [...metOf(ask.of), ...(ask.where ?? []), ...(ask.among?.where ?? [])].filter((c) => !c.term);
  const same = (a: unknown, b: unknown) => String(a).toLowerCase() === String(b).toLowerCase();
  for (const m of said.values) {
    const kept = conditions.some((c) => m.is.some((v) => v.field === c.field && (c.is?.some((x) => same(x, v.value)) || c.not?.some((x) => same(x, v.value)))));
    // A name that is only one of the things listed anyway takes nothing away.
    const listed = m.is.some((v) => v.field === ask.by || v.field === ask.split) && ask.top === undefined;
    const apart = ask.want === "trend" ? m.is.find((v) => v.field !== ask.by && sheet.columns.some((c) => c.key === v.field && c.role === "name") && said.values.some((o) => o !== m && !o.not && !o.loose && o.is.some((x) => x.field === v.field)))?.field : undefined;
    if (!kept && !listed && !m.loose) problems.push({ code: "left-out", said: m.said, ...(apart ? { split: apart } : {}) });
    const turned = conditions.some((c) => m.is.some((v) => v.field === c.field && (m.not ? c.is : c.not)?.some((x) => same(x, v.value)) && !(m.not ? c.not : c.is)?.length));
    if (turned && !(m.not === false && conditions.some((c) => c.not?.length))) problems.push({ code: "turned", said: m.said });
  }
  // A rate over many rows is the rate of all of them. There is no way here to say the other one.
  if (/\b(un-?weighted|equal(ly)? weight(ed)?|(simple|plain) (average|mean)|(average|mean) of (the |each )?(\p{L}+ )?(rates?|ratios?|percentages?))\b/iu.test(question) && typeof ask.of === "object" && "over" in ask.of) problems.push({ code: "weighted" });
  // What stands in the answer on the page was said, or pressed.
  const spoken = [...said.numbers, ...(options.earlier ?? []).flatMap((q) => mentions(q, sheet, options).numbers), ...(options.last ? [options.last.top ?? 1, ...[...(options.last.where ?? []), ...(options.last.having ?? [])].flatMap((c) => LIMITS.flatMap((k) => (c[k] === undefined ? [] : [c[k]!])))] : [])];
  // "More than an hour" is 60 on a field in minutes, and nothing else is.
  const lengths = [question, ...(options.earlier ?? [])].flatMap(lengthsIn);
  const inIt = (unit: string | undefined) => (unit && HELD_IN[unit] ? lengths.map((l) => Number((l / HELD_IN[unit]!).toPrecision(12))) : []);
  const limits = (c: Condition | Having, unit: string | undefined) => LIMITS.flatMap((k) => (c[k] === undefined || inIt(unit).includes(Math.abs(c[k]!)) ? [] : [[c[k]!, timesOf(unit), unit] as const]));
  const limitsOf = (a: Ask | undefined) => (a?.having ?? []).flatMap((h) => limits(h, h.on === "count" || h.on === "percent" ? "%" : a!.how === "count" || a!.how === "distinct" ? "%" : unitOf(a!.of, sheet)));
  const numbers = [...conditions.flatMap((c) => limits(c, unitOf(c.field, sheet))), ...limitsOf(ask), ...limitsOf(ask.among)];
  /** What was said, in the unit of the field: there are no 526.76 cents. */
  const inCents = (unit: string | undefined) => !!unit?.endsWith("/100");
  const whole = (unit: string | undefined) => (inCents(unit) ? spoken.filter((x) => !Number.isInteger(x)).map((x) => Math.round(x * 100)) : [...new Set(inIt(unit))]);
  // Nothing is no figure: "any refund" is more than 0. Cents of dollars, and a share of a percentage, are the figure said.
  for (const [n, times, unit] of numbers) if (n !== 0 && !spoken.some((x) => times.some((k) => !(k === 1 && inCents(unit) && !Number.isInteger(x)) && Math.abs(Math.abs(n) - Math.abs(x) * k) < 1e-9 * Math.max(1, Math.abs(n))))) problems.push({ code: "added", figure: n, ...(whole(unit).length ? { lengths: whole(unit), unit: unit! } : {}) });
  for (const top of [ask.top, ask.among?.top]) if (top !== undefined && top !== 1 && !spoken.includes(top)) problems.push({ code: "added", figure: top });
  const placed = ask.from !== undefined || ask.grain !== undefined || sheet.columns.some((c) => c.role === "time" && (ask.by === c.key || conditions.some((x) => x.field === c.key)));
  if (!placed) for (const when of whensIn(question, sheet, options.today)) problems.push({ code: "left-out", said: when });
}

/**
 * What in an ask is unlike the question, though it may be meant: "still open" can be the data's "Pending". Only the
 * model can say which, so each of these is asked once. What is left after that is told to the person, unless the answer shows it anyway.
 */
function doubtsOf(ask: Ask, sheet: Sheet, question: string, options: CheckOptions): Doubt[] {
  const doubts: Doubt[] = [];
  const conditions = [...metOf(ask.of), ...(ask.where ?? []), ...(ask.among?.where ?? [])].filter((c) => !c.term);
  const again = "If the question means that, send exactly the same again.";
  const said = [question, ...(options.earlier ?? [])].flatMap((q) => mentions(q, sheet, options).values.flatMap((m) => m.is.map((v) => String(v.value).toLowerCase()))).concat((options.last?.where ?? []).flatMap((c) => [...(c.is ?? []), ...(c.not ?? [])].map((v) => String(v).toLowerCase())));
  // "Those same three" are named by the answer before, and not by anybody.
  const listed = options.last?.want !== "rows" && THOSE.test(question) ? options.last?.by : undefined;
  const named = conditions.filter((c) => c.field !== listed && sheet.columns.some((x) => x.key === c.field && x.role === "name"));
  const unsaid = [...new Set(named.flatMap((c) => [...(c.is ?? []), ...(c.not ?? [])]).filter((v): v is string => typeof v === "string" && !said.includes(v.toLowerCase())))];
  if (unsaid.length) doubts.push({ ask: `Nobody has said ${unsaid.map((n) => JSON.stringify(n)).join(" or ")}. If the question means ${unsaid.length > 1 ? "them" : "it"} in other words, send exactly the same again. If not, leave ${unsaid.length > 1 ? "them" : "it"} out.` });

  const blank = (ask.where ?? []).find((c) => c.field === ask.of && c.is?.every((v) => v === null));
  if (blank && ask.how !== "count" && ask.want !== "rows") doubts.push({ ask: `This keeps only rows in which ${JSON.stringify(blank.field)} is missing. For another field, write it in "of". ${again}` });

  const dates = sheet.columns.filter((c) => c.role === "time");
  const chosen = [ask.from, ask.to].find((e) => e && "span" in e);
  if (chosen && "span" in chosen && !chosen.on && dates.length > 1) doubts.push({ ask: `Each row has ${dates.length} dates: ${dates.map((c) => c.key).join(", ")}. This compares by "${dates[0]!.key}". For another, add "on": that field to "from" and "to". ${again}`, note: `Compared by ${dates[0]!.label.toLowerCase()}.` });

  // "In November" is the last one there was, unless the talk is of another year.
  const spansOf = (a: Ask | undefined): string[] => (a ? [...(a.where ?? []).flatMap((c) => (c.during ? [c.during] : [])), ...[a.from, a.to].flatMap((e) => (e && "span" in e ? [e.span] : []))].flatMap((s) => [s.from.slice(0, 7), s.to.slice(0, 7)]) : []);
  const asked = spansOf(ask);
  const talked = new Set(spansOf(options.last).map((m) => m.slice(0, 4)));
  for (const { said: word, month } of monthsIn(question, sheet, options.today)) {
    const other = asked.find((m) => m.slice(5) === month.slice(5) && m !== month && !talked.has(m.slice(0, 4)));
    if (other && !asked.includes(month)) doubts.push({ ask: `"${word}" with no year is the last one there was, ${month}, and this asks for ${other}. Put that right, unless another year was meant. ${again}` });
  }

  // "The share of the app" is one thing's, and all of them are a longer answer to another question.
  const parts = ask.want === "share" && ask.top === undefined && !conditions.some((c) => c.field === ask.by) ? [...new Set(mentions(question, sheet, options).values.filter((m) => !m.not && !m.loose).flatMap((m) => m.is.filter((v) => v.field === ask.by).map((v) => v.value)))] : [];
  if (parts.length === 1) doubts.push({ ask: `The question names ${JSON.stringify(parts[0])}. For its share of the whole, add {"field": ${JSON.stringify(ask.by)}, "is": [${JSON.stringify(parts[0])}]} to "where". ${again}` });

  // "Which market is behind that?" is about the change that was just shown.
  const { last } = options;
  const lost = last && /\b(behind|caus\w*|driv\w*|explains?|responsible for|contribut\w*)\b.*\b(that|this|it)\b/i.test(question) ? (last.want === "change" && ask.want !== "change" ? `"want": "change" with its "from" and "to"` : (last.where ?? []).some((c) => c.during) && !conditions.some((c) => c.during) && ask.want !== "change" ? "its dates" : undefined) : undefined;
  if (lost) doubts.push({ ask: `The question is about the answer on the page, and this leaves out ${lost}. Write {"keep": true} and only what is different, such as "by". ${again}` });

  // "As a share of its sales" is of what was just shown, and that has to stay in it.
  const shown = last?.of !== undefined && last.how === "sum" ? last.of : undefined;
  if (shown !== undefined && ask.of !== undefined && ask.how === "sum" && PART.test(question) && /\b(its|their)\b/i.test(question) && !fieldsOf(shown).every((f) => fieldsOf(ask.of).includes(f))) doubts.push({ ask: `The answer on the page is about ${JSON.stringify(shown)}, and this leaves it out. For it as a part of ${JSON.stringify(ask.figure ?? ask.of)}, write "want": "rank" or "value", "how": "sum" and "of": ${JSON.stringify({ over: [shown, ask.of] })}, without "figure". ${again}` });

  // "Which day of the week" is one of seven, and not one of the year's.
  if (ask.by && sheet.columns.some((c) => c.key === ask.by && c.role === "time") && ask.grain !== "weekday" && /\b(days? of the week|weekdays?)\b/i.test(question)) doubts.push({ ask: `The question asks for a day of the week. Write "grain": "weekday" with "by": ${JSON.stringify(ask.by)}. ${again}` });

  // "Monthly revenue by plan" is what "monthly_usd" holds, and no walk through the months.
  const monthly = ask.want === "trend" && ask.grain === "month" && /\bmonthly\b/i.test(question) && !/\b(over time|trend|(per|by|each|every) month|month (by|over) month|develop|history|since|last|past)\b/i.test(question) ? fieldsOf(ask.of).find((f) => /month/i.test(f)) : undefined;
  if (monthly) doubts.push({ ask: `"Monthly" is part of what ${JSON.stringify(monthly)} holds, and the question asks for nothing over time. Write ${ask.split ? `"want": "rank", "by": ${JSON.stringify(ask.split)}` : '"want": "value"'}, without "grain" and "split". ${again}` });
  // "Per seat" is for one seat, and not for each number of seats.
  const per = ask.of === undefined ? undefined : sheet.columns.find((c) => c.key === ask.by && c.role === "measure");
  if (per && [...question.matchAll(/\bper (\p{L}+)/giu)].some((m) => stems(m[1]!).some((w) => per.stems.includes(w)))) doubts.push({ ask: `This gives a figure for each number of ${JSON.stringify(per.key)}. For one of them on average, write "want": "value" and "of": {"over": [${JSON.stringify(ask.of)}, ${JSON.stringify(per.key)}]}, without "by". ${again}` });

  // "What is the most expensive laptop?" is answered by a laptop, and "the highest price" by a price.
  const single = sheet.columns.find((c) => c.role === "id") ?? sheet.columns.find((c) => c.role === "name" && !c.more && new Set(sheet.rows.map((r) => r[c.key])).size === sheet.rows.length);
  if (single && ask.want === "value" && !ask.by && (ask.how === "max" || ask.how === "min") && /^\s*(which|who|what(?:['\u2019]s| is| was| are| were)? (?:the|our|my))\b.*\b(most|least|\p{L}+est)\b/iu.test(question) && !fieldsOf(ask.of).some((f) => sheet.columns.find((c) => c.key === f)!.stems.some((w) => stems(question).includes(w)))) doubts.push({ ask: `The question asks which one it is, and this gives only its figure. Write "want": "rank", "how": "sum", "by": ${JSON.stringify(single.key)}, "order": "${ask.how === "max" ? "desc" : "asc"}", "top": 1. ${again}` });

  // "Total sales" is one figure, and a first place among several is another question.
  const first = sheet.columns.find((c) => c.key === ask.by);
  if (first && ask.top === 1 && (ask.want === "rank" || ask.want === "value") && /\b(total|overall|altogether|in all)\b/i.test(question) && !/\b(which|who|whose|where|when|what|most|least|top|best|worst|biggest|largest|highest|lowest|smallest|fewest|first|leading|main|by|per|each)\b/i.test(question) && !first.stems.some((w) => stems(question).includes(w))) doubts.push({ ask: `The question asks for a total, and this finds the first ${JSON.stringify(ask.by)}. For one figure, leave out "by", "order" and "top". ${again}` });

  // "Never bought B" is about all the rows of a customer. A condition sees one row at a time.
  const whole = /\b(never|always|none of|not once|(?:where|whose|that|who|which|have|has|had) (?:every|all|only)|every (?:single )?\p{L}+ (?:has|have|had|is|are|was|were|met|passed|failed|exceeded|beat|did)|at least one)\b/iu.exec(question)?.[1];
  if (whole && conditions.length) doubts.push({ ask: `The question says "${whole}". "where" looks at one row at a time: it finds customers with a row that is not B, and not customers with no row that is B. If that is not what was asked, and nothing else here can say it, answer {"stop":"missing","what":...}. ${again}`, note: `This looks at one row at a time, and \u201c${whole}\u201d may ask for more than that.` });

  const { rest, kinds, figures, went } = gistOf(question, sheet, options);
  const used = (a: Ask): string[] => [...fieldsOf(a.of), ...(a.by ? [a.by] : []), ...(a.split ? [a.split] : []), ...(a.where ?? []).flatMap((c) => [...fieldsOf(c.field), ...(c.than ? [c.than.field] : [])]), ...[a.from, a.to].flatMap((e) => (e && "key" in e ? [e.key] : [])), ...(a.among ? used(a.among) : [])];
  const fields = used(ask);
  // "Overdue orders" are some of them. "Orders placed" may be all of them, so that is only remarked on.
  // "In Poland" is said by its own word, and says nothing of "overdue". What a limit stands for is not known here.
  const meant = mentions(question, sheet, options).values.flatMap((m) => m.is);
  const told = (c: Condition) => { const all = [...(c.is ?? []), ...(c.not ?? [])]; return !c.term && all.length > 0 && LIMITS.every((k) => c[k] === undefined) && all.every((v) => meant.some((m) => m.field === c.field && String(m.value) === String(v))); };
  const every = (ask.how === "count" || ask.how === "distinct") && ask.want !== "rows" && conditions.every((c) => c.during || c.outside || told(c)) && !ask.having?.length && !ask.among;
  // New ones are those that came in the time that was asked for.
  const isNew = (w: string) => /^new(ly)?$/i.test(w) && conditions.some((c) => c.during);
  const counted = (kinds.length ? kinds : ask.how === "count" && ask.want === "value" && !ask.by && !conditions.length ? rest : []).filter((w) => !isNew(w));
  if (every && counted.length) doubts.push({ ask: `The question says ${counted.map((w) => JSON.stringify(w)).join(", ")}, and nothing here does. If that says which rows to count, put it in "where". If it does not, send exactly the same again.`, ...(kinds.length ? { unused: counted } : { note: `All of them are counted: ${counted.map((w) => `\u201c${w}\u201d`).join(" and ")} in the question changed nothing.` }) });
  const words = new Set(fields.flatMap((f) => sheet.columns.find((c) => c.key === f)?.stems ?? []));
  const missed = figures.find((f) => !fields.includes(f.field) && !(sheet.columns.find((c) => c.key === f.field)?.stems ?? []).every((w) => words.has(w)));
  if (missed && ask.want !== "rows") doubts.push({ ask: `The question says "${missed.said}", which is the field "${missed.field}", and nothing here uses it. ${again}`, note: `\u201c${missed.said}\u201d in the question changed nothing.` });

  // A row with no figure makes a total unknown, and that is worth saying.
  const hidden = conditions.find((c) => c.not?.every((v) => v === null) && fieldsOf(c.field).some((f) => fieldsOf(ask.of).includes(f)));
  if (hidden && ask.how !== "avg" && ask.how !== "median") doubts.push({ ask: `"where" leaves out rows with no figure, so nobody would learn that some are missing. Take that condition out unless the question asks for only those that have one. ${again}` });

  const period = (f: Figure) => (typeof f === "string" ? sheet.columns.find((c) => c.key === f)?.period?.at : undefined);
  const ways = [
    ...conditions.flatMap((c) => {
      if (typeof c.field === "string" || !("minus" in c.field)) return [];
      const [a, b] = c.field.minus.map(period);
      const sign = a === "after" && b === "before" ? 1 : a === "before" && b === "after" ? -1 : 0;
      return sign ? [[c, sign] as const] : [];
    }),
    ...(ask.having ?? []).flatMap((h) => (h.on === "change" || h.on === "percent" ? [[h, 1] as const] : [])),
  ].map(([c, sign]) => sign * ((c.above ?? c.atLeast ?? -1) >= 0 ? 1 : (c.below ?? c.atMost ?? 1) <= 0 ? -1 : 0));
  // "How many orders in Poland" counts orders, and not the one market.
  const many = ask.tally === true && ask.by ? /\bhow many ((?:\p{L}+ )?\p{L}+)/iu.exec(question)?.[1] : undefined;
  const thing = sheet.columns.find((c) => c.key === ask.by);
  if (many && thing && stems(many).some((w) => sheet.nouns.includes(w)) && !stems(question).some((w) => thing.stems.includes(w))) doubts.push({ ask: `The question asks how many ${JSON.stringify(many)}, and this counts how many ${JSON.stringify(ask.by)}s there are. To count rows, leave out "tally" and "by". ${again}` });

  // Web and app over time are two lines. Added together they are compared with nothing.
  if (ask.want === "trend" && !ask.split) {
    const several = sheet.columns.find((c) => c.role === "name" && c.key !== ask.by && new Set(mentions(question, sheet, options).values.filter((m) => !m.not && !m.loose).flatMap((m) => m.is.filter((v) => v.field === c.key).map((v) => String(v.value)))).size > 1);
    const each = several ?? sheet.columns.find((c) => c.role === "name" && c.key !== ask.by && c.stems.length > 0 && [...question.matchAll(/\b(?:by|per|each|every|across|between) ((?:\p{L}+ ){0,2}\p{L}+)/giu)].some((m) => stems(m[1]!).some((w) => c.stems.includes(w))));
    if (each && !oneOf(ask).includes(each.key)) doubts.push({ ask: `This is one line, with every ${JSON.stringify(each.key)} added together. For a line for each, add "split": ${JSON.stringify(each.key)}. ${again}`, note: `Everything is added together here, and not shown for each ${each.label.toLowerCase()}.` });
  }

  if (ask.split && !conditions.some((c) => c.field === ask.split && c.is)) {
    const named = [...new Set(mentions(question, sheet, options).values.filter((m) => !m.not && !m.loose).flatMap((m) => m.is.filter((v) => v.field === ask.split).map((v) => v.value)))];
    if (named.length > 1) doubts.push({ ask: `The question names ${named.map((n) => JSON.stringify(n)).join(" and ")}, and this has a line for every ${JSON.stringify(ask.split)}. For only those, add {"field": ${JSON.stringify(ask.split)}, "is": ${JSON.stringify(named)}} to "where". ${again}` });
  }

  // A part of something is a percentage, and 3,862 is none.
  const parted = ask.want === "share" && sheet.columns.find((c) => c.key === ask.by)?.role === "measure" ? ask.by : undefined;
  if (parted) doubts.push({ ask: `This gives a share to each single figure of ${JSON.stringify(parted)}. For the percentage of rows with some of it, write "want": "value" and "of": {"met": [{"field": ${JSON.stringify(parted)}, "above": 0}]}. ${again}` });
  const share = /\b(percent(?:age)?|proportion|fraction|what (?:share|part)|share) of\b|%/i.exec(question)?.[0];
  if (share && !isPart(ask, sheet) && ask.want !== "rows" && !(ask.having ?? []).length && !spokenPercent(question)) doubts.push({ ask: `The question asks for a part of a whole, and this answers with ${ask.how === "count" || ask.how === "distinct" ? "a number of rows" : "an amount"}. For the percentage of rows that meet something, write "of": {"met": [{"field": ..., ...}]} with "want": "value", and in "where" only which rows to look at. For one sum as a part of another, write "of": {"over": [a, b]}. For one thing's part of the total, "want": "share". ${again}`, note: `This is no percentage, though \u201c${share.trim()}\u201d was asked for.` });

  // A whole year against eleven months of the next is not the same length of time.
  const [one, two] = [ask.from, ask.to].map((e) => (e && "span" in e ? e.span : undefined));
  if (one && two) for (const [whole, part] of [[one, two], [two, one]] as const) {
    const until = options.today && options.today < part.to ? options.today : part.to;
    const g = (["month", "quarter", "year"] as const).find((g) => { const [a, b] = [around(g, whole.from), around(g, part.from)]; return a.from === whole.from && a.to === whole.to && b.from === part.from && b.from !== a.from && until < b.to && until >= b.from; });
    if (!g) continue;
    const same = g === "year" ? `${whole.from.slice(0, 4)}${until.slice(4)}`.replace(/02-29$/, "02-28") : addDays(whole.from, daysIn({ from: part.from, to: until }) - 1);
    if (same < whole.to) doubts.push({ ask: `${whole.from} to ${whole.to} is a whole ${g}, and the other one goes only up to ${until}. To compare the same days of both, write ${(whole === one ? [[whole.from, same], [part.from, until]] : [[part.from, until], [whole.from, same]]).map(([a, b], i) => `"${i ? "to" : "from"}": {"from":"${a}","to":"${b}"}`).join(", ")}. ${again}` });
  }
  if (ask.tally === true && !ask.having?.length && !/\b(how many|number of|count)\b/i.test(question)) doubts.push({ ask: `"tally" answers with how many things there are, and not with their figures. Leave it out unless that is asked. ${again}` });
  // Rows of one thing: their average is not what one thing has.
  const each = ask.how === "avg" && !ask.by ? /\b(?:average|mean|typical)\b.*?\b(?:per|for each|for every) (\p{L}+(?: \p{L}+)?)/iu.exec(question)?.[1] : undefined;
  const whose = each && sheet.columns.find((c) => c.role === "name" && !c.more && c.stems.length > 0 && c.stems.some((w) => stems(each).includes(w)) && new Set(sheet.rows.map((r) => r[c.key])).size < sheet.rows.length);
  if (whose) doubts.push({ ask: `This is the average of single rows, and one ${JSON.stringify(whose.key)} has several. For what one of them has on average, write "how": "sum", "by": ${JSON.stringify(whose.key)}, "tally": "average". ${again}` });
  // "The average order per market" is of orders, and "average sales per market" of markets.
  const mean = /\b(average|avg|mean|typical)\s+(\p{L}+)/iu.exec(question);
  if (mean && ask.tally === "average" && ask.how !== "count" && stems(mean[2]!).some((w) => sheet.nouns.includes(w))) doubts.push({ ask: `The question says "${mean[0]}", and this is the average of whole ${JSON.stringify(ask.by)}s. For the average of the rows, write "how": "avg" without "tally", and "want": "rank" with "by" for one figure each. ${again}` });
  // "How far above average" and a field that is an average already are not asked for as one.
  const averaged = ask.how === "avg" || ask.how === "median" || ask.tally === "average" || (typeof ask.of === "object" && "over" in ask.of) || ask.want === "rows" || ask.how === "count" || !!ask.having?.length || !!ask.among || fields.some((f) => /average|avg|mean|median|typical|rate|per/i.test(sheet.columns.find((c) => c.key === f)?.label ?? ""));
  if (mean && !averaged && !/\b(above|below|than|over|under|versus|vs)\b[^?]*\b(average|avg|mean|typical)\b/i.test(question)) doubts.push({ ask: `The question asks for an average, and this adds up. For the average of the rows, write "how": "avg".${ask.by ? ` For what one ${JSON.stringify(ask.grain ?? ask.by)} has on average, write "want": "value" and "tally": "average".` : ""} ${again}`, note: `\u201c${mean[1]}\u201d in the question changed nothing.` });
  if (went && ways.length === 1 && ways[0] === (went === "up" ? -1 : 1)) doubts.push({ ask: `The question asks what went ${went}, and this keeps what went ${went === "up" ? "down" : "up"}. ${again}` });

  // "Over ten minutes" of a field in seconds is 600.
  const units = (f: Figure | undefined): string | undefined => {
    if (f === undefined) return undefined;
    if (typeof f === "string") return sheet.columns.find((c) => c.key === f)?.unit;
    const made = worked(f, sheet);
    return "stop" in made ? undefined : made.sheet.columns.at(-1)!.unit;
  };
  const spoken = mentions(question, sheet, options).numbers;
  for (const [c, unit] of [...conditions.map((c) => [c, units(c.field)] as const), ...(ask.having ?? []).filter((h) => h.on !== "count" && h.on !== "percent").map((h) => [h, units(ask.of)] as const)]) {
    const n = LIMITS.map((k) => c[k]).find((x) => x !== undefined && x !== 0);
    if (n === undefined || !spoken.includes(n)) continue;
    const [by, name] = unit === "s" && !/\bsec(ond)?s?\b/i.test(question) ? (/\bmin(ute)?s?\b/i.test(question) ? [60, "seconds"] : /\b(hours?|hrs?)\b/i.test(question) ? [3600, "seconds"] : []) : unit?.endsWith("/100") && !/\b(cents?|pence)\b/i.test(question) ? [100, "hundredths"] : [];
    if (by) doubts.push({ ask: `That field is in ${name}, so the ${n} of the question is ${n * by as number}. ${again}` });
  }
  return doubts;
}

/** "Best month" and "highest" say where in a list it is, and not what it is. */
const NO_NAME = /^(?:(?:the|our|best|worst|top|bottom|highest|lowest|largest|smallest|biggest|most|least|busiest|first|last|days?|weeks?|months?|quarters?|years?|results?|answers?|figures?|values?|rank(?:ing)?|change|difference|share|total)(?:\s+|$))+$/i;

/** What is wrong, in words a model can put right. */
export function sayProblem(p: AskProblem): string {
  switch (p.code) {
    case "ends": return `"from" and "to" are only for "change". To compare two times or two fields, want "change". For one stretch of time, leave them out and put {"field": the date, "during": {"from", "to"}} in "where".`;
    case "no-figure": return `${sayStop(p.why)} For a length of time, take the start from the end with "minus".`;
    case "parts": return `"share" gives each thing in "by" its part of a total, and there is no "by". For the percentage of rows that meet something, write "want": "value" and "of": {"met": [the conditions that make a row count]}, and keep in "where" only which rows to look at.`;
    case "grain": return `"grain" is for a date in "by", and ${JSON.stringify(p.by)} is none. For ${JSON.stringify(p.by)} over time, write "want": "trend", "by": the date (such as ${JSON.stringify(p.date)}), "grain": ${JSON.stringify(p.grain)}, "split": ${JSON.stringify(p.by)}. Otherwise leave "grain" out.`;
    case "both": return `"from" is ${p.from} and "to" is ${p.to}, and they have days in common. Two stretches that are compared have none.`;
    case "lines": return `"split" draws a line for each value, and "${p.field}" has more than ${p.most}. Name up to ${p.most} of them in "where", or leave "split" out.`;
    case "average": return `"value" is one figure, and "by" has one for each. For what one ${JSON.stringify(p.by)} has on average, write "how": "sum" and "tally": "average". For the average of its rows for each of them, write "want": "rank".`;
    case "weighted": return `"over" gives one rate for all rows together. An average in which each row weighs the same cannot be worked out here: answer {"stop":"missing","what":"an average in which each row weighs the same"}.`;
    case "no-last": return `There is no answer to change. Write the whole object, without "keep" and "drop".`;
    case "no-dates": return `No field says when a row was, so two stretches of time cannot be compared.${p.fields.length ? ` The two ends are fields: ${p.fields.map((f) => `{"key":"${f}"}`).join(", ")}.` : ""}`;
    case "cut": return `"where" keeps a stretch of time that leaves out ${p.said}, which is one of the two ends. "from" and "to" are enough.`;
    case "misnamed": return `"called" says "${p.said}", and the figure is "${p.field}" as it stands. Work it out from two fields, as in {"minus":["paid","refund"]}, or call it what it is.`;
    case "shape": return p.at === "trend" ? `"trend" goes through time, and "by" is no date here. Put the date in "by", or want "rank" for one figure each.` : p.at === "of" ? `"of" is a field, or one of "minus", "plus", "times" and "over" with two of them, as in {"minus":["paid","refund"]}, or "met" with conditions.` : p.at === "having" ? `"having" is about the figure of each thing, so it needs "by" and "want": "rank" or "change". In a change to an answer, leave "want" out.` : p.at ? `"${p.at}" is missing or not as the rules say.` : "That is not one JSON object.";
    case "no-field": return `There is no field "${p.field}". The fields are ${p.fields.map((f) => `"${f}"`).join(", ")}.`;
    case "no-value": return `"${p.field}" never holds ${JSON.stringify(p.value)}. It holds ${p.values.map((x) => JSON.stringify(x)).join(", ")}.`;
    case "left-out": return `The question says "${p.said}", which the data has, and the ask does nothing with it.${p.split ? ` For a line for each that is named, add "split": ${JSON.stringify(p.split)}, and keep those that are named in "where".` : ""}`;
    case "added": return `Nothing in the question says ${p.figure}.${p.lengths ? ` What it says is ${p.lengths.join(" or ")} in that field, which is in ${p.unit}.` : ""}`;
    case "term": return `"${p.said}" is a defined word. Put ${JSON.stringify(p.said)} in ${p.figure ? '"figure", and leave out "of", "how" and "called"' : `"terms", and leave out conditions that say the same. For the percentage of rows that are one, "of": {"met": [{"term": ${JSON.stringify(p.said)}}]}`}.`;
    case "no-term": return !p.terms.length ? `No words are defined here. Leave out "figure" and "terms", and write what is meant.` : `${JSON.stringify(p.said)} is not a defined word. These are: ${p.terms.map((t) => JSON.stringify(t)).join(", ")}.`;
    case "lacks": return `"${p.said}" is defined by ${p.fields.map((f) => `"${f}"`).join(" and ")}, which this data does not have, and no other field stands for it. Answer {"stop":"missing","what":${JSON.stringify(`what "${p.said}" is made of`)}}, or look up data that has it.`;
    case "now": return `"${p.said}" is about the days up to today, and is not defined for another time or for one stretch of time after another. Answer {"stop":"missing","what":${JSON.stringify(`"${p.said}" for another time than now`)}}, unless the question asks for no other time: then leave the dates out.`;
    case "choose": return `"${p.said}" can mean ${p.readings.map((r) => `"${r}"`).join(" or ")}, and only the person can say which.`;
    case "turned": return `"${p.said}" is kept where the question leaves it out, or the other way round.`;
  }
}

/** Why there is no figure, for a person to read. */
export function sayStop(s: Stop): string {
  switch (s.stop) {
    case "ambiguous": return `${s.about === "The question" ? s.about : `\u201c${s.about}\u201d`} can be read ${s.readings.length > 1 ? "in more than one way" : "another way"}${s.readings.length ? `: ${s.readings.join(", or ")}` : ""}.`;
    case "missing": return /^(the |a )?(cause|reason|explanation)s?\b/i.test(s.what) ? "The data does not say why." : /\b(forecasts?|predictions?|projections?|future)\b/i.test(s.what) ? "The data holds what has been, and not what is still to come." : sayNone(s);
    case "too-many": return `There are more than ${s.most.toLocaleString("en-US")} of these (${s.field}), which is too many to compare. Narrow it down first.`;
    case "unused": return `I could not tell what ${s.said.map((w) => `\u201c${w}\u201d`).join(" and ")} means in this data, so there is no count of those.`;
    case "not-asked": return `This data is added up where it is kept, and ${s.what} cannot be worked out there.`;
    default: return sayNone(s);
  }
}
/** Why rows that are here have no answer. Apart from `sayStop`, so that a page which only changes answers does not load what is said to a question. */
export function sayNone(s: Stop): string {
  if (s.stop !== "no-sum") return `The data does not hold ${"what" in s ? s.what : "that"}.`;
  const name = /^\w+$/.test(s.field) ? humanize(s.field) : s.field;
  return s.why === "repeated" ? `${name} belongs to a whole ${s.per?.replace(/_?(id|no|number|code)$/i, "").replace(/_/g, " ") || "group"} and stands again on each of its rows, so it cannot be split or put together with a figure of one row.` : s.why === "parts" ? "Only a total can be shared out: an average, a lowest or a highest has no parts." : s.why === "rate" ? `${name} is a rate or an average, and those do not add up.` : s.why === "over-time" ? `${name} is a level at a time. Adding it over dates counts the same thing twice.` : s.why === "currencies" ? `${name} is in more than one currency.` : `${name} puts together figures in different units.`;
}
