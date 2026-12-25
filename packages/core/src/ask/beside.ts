/**
 * Two meanings of one word, next to each other. "Sales" is net or gross, and which was meant may change who comes
 * first. That can be worked out for every meaning there is, so a reader learns whether it matters before they choose.
 */
import { formatNumber, formatPoint } from "../catalog/format.js";
import type { Ask, Beside } from "./ask.js";
import type { Found, Result } from "./run.js";
import { fitted, listed, sized } from "./say.js";
import { isElsewhen, type Known } from "./terms.js";

/** What stands beside an ask when the other word is put for the one it has. Nothing when the two are of different kinds. */
export function besideOf(ask: Ask, name: string, terms: readonly Known[]): Beside | undefined {
  const other = terms.find((t) => t.name === name && !t.readings && !t.lacks.length);
  if (!other || !canStand(ask) || isElsewhen(ask, other)) return undefined;
  const of = { name, ...(other.of === undefined ? {} : { of: other.of }), how: other.how, where: other.where.map((c) => ({ ...c, term: name })) };
  if (other.figure) return ask.figure && ask.figure !== name ? { ...of, instead: ask.figure } : undefined;
  const instead = ask.terms?.find((t) => t !== name && terms.some((k) => k.readings?.includes(t) && k.readings.includes(name)));
  return instead && !ask.terms!.includes(name) ? { ...of, instead } : undefined;
}
/** One figure, or one for each thing. A share, a change or a condition on the figure says more than two columns can hold. */
export const canStand = (ask: Ask): boolean => (ask.want === "value" || (ask.want === "rank" && ask.by !== undefined)) && !ask.tally && !ask.having?.length && !ask.among;

/** The same question with the other meaning. All of its things, so that each can be found. */
export function otherOf(ask: Ask): Ask | undefined {
  const b = ask.beside;
  if (!b || (ask.figure !== b.instead && !ask.terms?.includes(b.instead))) return undefined;
  const { beside: _, top: __, where = [], ...rest } = ask;
  const all = [...where.filter((c) => c.term !== b.instead), ...(b.where ?? [])];
  const kept = all.length ? { where: all } : {};
  if (ask.figure !== b.instead) return { ...rest, ...kept, terms: ask.terms!.map((t) => (t === b.instead ? b.name : t)) };
  const { of: ___, ...plain } = rest;
  return { ...plain, ...kept, ...(b.of === undefined ? {} : { of: b.of }), how: b.how, figure: b.name, called: b.name };
}

/** All of its things. Cut to the first, two that share that place would look like one. */
export const whole = ({ top: _, ...ask }: Ask): Ask => ask;
const counts = (ask: Ask) => ask.how === "count" || ask.how === "distinct";
/** Whether both can be measured on one scale. How many buyers and how many euros have no unit in common, though neither may say one. */
export const alike = (ask: Ask, found: Found, other: Found): boolean => found.unit === other.unit && counts(ask) === counts(otherOf(ask)!);

/** Those that come first, or nothing when that is not known. */
const firsts = (ask: Ask, found: Found): readonly string[] => {
  const known = (found.items ?? []).filter((i) => i.value !== null);
  const at = known.length ? (ask.order === "asc" ? Math.min : Math.max)(...known.map((i) => i.value!)) : undefined;
  return known.filter((i) => i.value === at).map((i) => formatPoint(i.name));
};
const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x) => b.includes(x));
const value = (found: Found, ask: Ask, v: number): string => { const size = sized(found.unit, [v]); return formatNumber(fitted(v, size, ask), size.unit); };
/** From 25% to 45% is 20 points, and not 20% more. */
const gap = (found: Found, ask: Ask, v: number): string => { if (found.unit !== "%" && found.unit !== "ratio") return value(found, ask, v); const n = Number((v * (found.unit === "ratio" ? 100 : 1)).toPrecision(12)); return `${formatNumber(Math.round(n * 10) / 10)} point${n === 1 ? "" : "s"}`; };
const isOrAre = (names: readonly string[], ask: Ask) => `${names.length > 1 ? "are" : "is"} ${ask.order === "asc" ? "lowest" : "highest"}`;

/** Said after the answer itself: what the other meaning makes of it. */
export function sayBeside(ask: Ask, found: Found, other: Result): string {
  const b = ask.beside!;
  const oa = otherOf(ask)!;
  if (!other.ok) return `There is no answer by ${b.name}.`;
  if (found.mixed || other.mixed) return `${b.name[0]!.toUpperCase()}${b.name.slice(1)} cannot be shown beside it, as there is more than one currency.`;
  if (ask.want === "value") {
    if (other.value == null) return `By ${b.name}, it is not known.`;
    const more = found.value == null || !alike(ask, found, other) ? 0 : other.value - found.value;
    return `By ${b.name}, it is ${value(other, oa, other.value)}${more ? `: ${gap(other, oa, Math.abs(more))} ${more > 0 ? "more" : "less"}` : ""}.`;
  }
  const [a, z] = [firsts(ask, found), firsts(oa, other)];
  if (!z.length) return `By ${b.name}, no figure is known.`;
  const at = other.items!.find((i) => formatPoint(i.name) === z[0])!.value!;
  // Spain with no refund to its name may be first by both. Only what is known on both sides can be called another one.
  const gone = [...new Set([...found.unknown, ...other.unknown])].map((u) => formatPoint(u));
  if (gone.length) return `By ${b.name}, ${other.unknown.length ? "of what is known, " : ""}${listed(z)} ${isOrAre(z, ask)}, at ${value(other, oa, at)}. Whether that is ${same(a, z) ? "the same" : "another"} one by both cannot be said, as ${listed(gone)} ${gone.length > 1 ? "have" : "has"} no figure.`;
  return `By ${b.name}, ${other.unknown.length ? "of what is known, " : ""}${same(a, z) ? `${listed(z)} ${isOrAre(z, ask)} too` : `it is ${listed(z)} instead`}, at ${value(other, oa, at)}.`;
}

/** Said beside the choice: whether it matters which is meant. Nothing when a figure is missing, as then nobody can say. */
export function sayChoice(all: readonly { readonly name: string; readonly ask: Ask; readonly found: Result }[]): string {
  const sure = all.flatMap((x) => (x.found.ok && !x.found.mixed && !x.found.unknown.length ? [{ ...x, found: x.found }] : []));
  if (sure.length < 2 || sure.length !== all.length || !canStand(sure[0]!.ask)) return "";
  const ask = sure[0]!.ask;
  if (ask.want === "value") {
    if (sure.some((x) => x.found.value == null)) return "";
    return `${sure.map((x, i) => `${i ? "by" : "By"} ${x.name} it is ${value(x.found, x.ask, x.found.value!)}`).join(", and ")}.`;
  }
  const lead = sure.map((x) => firsts(x.ask, x.found));
  if (lead.some((l) => !l.length)) return "";
  if (lead.every((l) => same(l, lead[0]!))) return `Either way, ${listed(lead[0]!)} ${isOrAre(lead[0]!, ask)}.`;
  return `It changes the answer: ${sure.map((x, i) => `${listed(lead[i]!)} ${isOrAre(lead[i]!, ask)} by ${x.name}`).join(", and ")}.`;
}
