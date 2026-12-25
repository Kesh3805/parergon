/** Spans of days, as data writes them and as people say them. All in the calendar the data is written in: no zones and no clock. */

/** Both ends are in it. Days as "2026-03-05". */
export interface Span {
  readonly from: string;
  readonly to: string;
}
/** The finest first. */
export const GRAINS = ["day", "week", "month", "quarter", "year"] as const;
export type Grain = (typeof GRAINS)[number];

export const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
export const monthOf = (word: string): number | undefined => {
  const w = word.toLowerCase().replace(/\.$/, "");
  const at = MONTHS.findIndex((m) => m === w || (w.length >= 3 && w.length <= 4 && m.startsWith(w)));
  return at < 0 ? undefined : at + 1;
};
const two = (n: number) => String(n).padStart(2, "0");
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const DAY = 86_400_000;
export const addDays = (day: string, n: number): string => iso(Date.parse(day) + n * DAY);
export const daysIn = ({ from, to }: Span): number => Math.round((Date.parse(to) - Date.parse(from)) / DAY) + 1;

/** `n` months, quarters or years from a month: 1 to 12, however far that goes. */
export function spanOf(grain: Exclude<Grain, "day" | "week">, year: number, n = 1): Span {
  const size = grain === "month" ? 1 : grain === "quarter" ? 3 : 12;
  const first = year * 12 + (n - 1) * size;
  const last = first + size;
  return { from: `${Math.floor(first / 12)}-${two((first % 12) + 1)}-01`, to: addDays(`${Math.floor(last / 12)}-${two((last % 12) + 1)}-01`, -1) };
}
/** Weeks start on Monday, as ISO has them. */
export function weekOf(day: string): Span {
  const from = addDays(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));
  return { from, to: addDays(from, 6) };
}
export function around(grain: Grain, day: string): Span {
  const [y, m] = [Number(day.slice(0, 4)), Number(day.slice(5, 7))];
  if (grain === "day") return { from: day, to: day };
  if (grain === "week") return weekOf(day);
  return spanOf(grain, y, grain === "month" ? m : grain === "quarter" ? Math.ceil(m / 3) : 1);
}
/** The span of the same kind `n` before or after. */
export function shift(grain: Grain, span: Span, n: number): Span {
  if (grain === "day" || grain === "week") return { from: addDays(span.from, n * (grain === "day" ? 1 : 7)), to: addDays(span.to, n * (grain === "day" ? 1 : 7)) };
  const at = (Number(span.from.slice(0, 4)) * 12 + Number(span.from.slice(5, 7)) - 1) + n * (grain === "month" ? 1 : grain === "quarter" ? 3 : 12);
  return around(grain, `${Math.floor(at / 12)}-${two((at % 12) + 1)}-01`);
}

const real = (day: string) => !Number.isNaN(Date.parse(day)) && iso(Date.parse(day)) === day;

/** What a cell says about time, and how fine it is. Nothing for "03/04/2026": which of the two is the month cannot be known. */
export function timeOf(value: unknown): (Span & { readonly grain: Grain }) | undefined {
  if (typeof value !== "string" || value.length > MOST_LETTERS) return undefined;
  const known = read.get(value);
  if (known !== undefined) return known ?? undefined;
  const at = readTime(value);
  if (read.size >= MOST_KEPT) read.clear();
  read.set(value, at ?? null);
  return at;
}
/** Thousands of rows hold the same few hundred days, and each question reads them all. */
const read = new Map<string, (Span & { readonly grain: Grain }) | null>();
const MOST_KEPT = 5000;
const MOST_LETTERS = 60;
function readTime(value: string): (Span & { readonly grain: Grain }) | undefined {
  const s = value.trim();
  let m = /^(\d{4})-(\d\d)-(\d\d)(?:[T ]\d\d:\d\d.*)?$/.exec(s);
  if (m) return real(s.slice(0, 10)) ? { grain: "day", from: s.slice(0, 10), to: s.slice(0, 10) } : undefined;
  m = /^(\d{4})-(\d\d)$/.exec(s);
  if (m) return +m[2]! >= 1 && +m[2]! <= 12 ? { grain: "month", ...spanOf("month", +m[1]!, +m[2]!) } : undefined;
  m = /^(\d{4})[- ]?Q([1-4])$/i.exec(s) ?? undefined!;
  if (m) return { grain: "quarter", ...spanOf("quarter", +m[1]!, +m[2]!) };
  m = /^Q([1-4])[- ,]*(\d{4})$/i.exec(s) ?? undefined!;
  if (m) return { grain: "quarter", ...spanOf("quarter", +m[2]!, +m[1]!) };
  m = /^(\d{4})-?W(\d\d)$/i.exec(s) ?? undefined!;
  if (m) {
    const first = weekOf(`${m[1]}-01-04`).from;
    const from = addDays(first, (+m[2]! - 1) * 7);
    return { grain: "week", from, to: addDays(from, 6) };
  }
  m = /^([A-Za-z]{3,9})\.?[ -]+'?(\d{4}|\d\d)$/.exec(s) ?? undefined!;
  if (m && monthOf(m[1]!)) return { grain: "month", ...spanOf("month", +m[2]! < 100 ? 2000 + +m[2]! : +m[2]!, monthOf(m[1]!)!) };
  m = /^(?:[A-Za-z]{3}, )?(\d{1,2})[ -]([A-Za-z]{3,9})[ ,-]+(\d{4})(?: .*)?$/.exec(s) ?? undefined!;
  if (m && monthOf(m[2]!)) return day(+m[3]!, monthOf(m[2]!)!, +m[1]!);
  m = /^([A-Za-z]{3,9})\.? (\d{1,2}),? (\d{4})$/.exec(s) ?? undefined!;
  if (m && monthOf(m[1]!)) return day(+m[3]!, monthOf(m[1]!)!, +m[2]!);
  return undefined;
}
function day(y: number, mo: number, d: number): (Span & { grain: Grain }) | undefined {
  const at = `${y}-${two(mo)}-${two(d)}`;
  return real(at) ? { grain: "day", from: at, to: at } : undefined;
}
/** A moment counted in seconds or thousandths since 1970, between 2001 and 2100. */
export const fromEpoch = (n: unknown): (Span & { readonly grain: Grain }) | undefined => (typeof n === "number" && ((n > 1e9 && n < 4.1e9) || (n > 1e12 && n < 4.1e12)) ? timeOf(iso(n * (n > 1e11 ? 1 : 1000))) : undefined);

/** The coarsest of them all, and no finer than `least`. */
export const coarsest = (all: readonly (Grain | undefined)[], least: Grain): Grain => all.reduce<Grain>((a, b) => (b && GRAINS.indexOf(b) > GRAINS.indexOf(a) ? b : a), least);
