/** Amounts as they were given: what a price, a rate and a gap look like, whichever renderer writes them. */
import { isCurrency } from "./format.js";

const codes = typeof Intl.supportedValuesOf === "function" ? new Set(Intl.supportedValuesOf("currency")) : undefined;
/** A currency there is. "BPM" has the shape of one, and is not. */
export const isMoney = (unit: string | undefined) => isCurrency(unit) && (codes?.has(unit!) ?? true);

const formats = new Map<string, Intl.NumberFormat>();
function write(v: number, unit: string | undefined, least: number, most: number): string {
  const currency = isMoney(unit) ? unit : undefined;
  const key = `${currency}${least}/${most}`;
  let f = formats.get(key);
  if (!f) {
    if (formats.size >= 200) formats.clear();
    f = new Intl.NumberFormat("en-US", { minimumFractionDigits: least, maximumFractionDigits: most, ...(currency ? { style: "currency", currency } : {}) });
    formats.set(key, f);
  }
  const n = f.format(v).replace("-", "\u2212");
  return !unit || currency ? n : unit === "%" ? `${n}%` : `${n} ${unit}`;
}
/** How many decimals a number was given with. The last digits of 0.1 + 0.2 are the machine's, not the host's. */
const decimals = (given: number) => {
  const v = Number(given.toPrecision(15));
  for (let n = 0; n < 12; n++) if (Number(v.toFixed(n)) === v) return n;
  return 12;
};
const coins = new Map<string, number>();
/** The decimals of a currency: two for most, none for yen, three for dinars. */
export function coin(unit: string | undefined) {
  if (!isMoney(unit)) return 2;
  if (!coins.has(unit!)) coins.set(unit!, new Intl.NumberFormat("en-US", { style: "currency", currency: unit! }).resolvedOptions().maximumFractionDigits ?? 2);
  return coins.get(unit!)!;
}
/** Amounts of one column, to the same decimals, so that they line up. */
export const inColumn = (amounts: readonly number[], unit: string | undefined) => {
  const most = Math.max(0, ...amounts.map(decimals));
  const least = most === 0 ? 0 : Math.max(most, isMoney(unit) ? coin(unit) : 0);
  return (v: number) => write(v, unit, least, least);
};
/** A figure as it was given. Rounding a rate, a reading or a small price would make another figure of it. */
export const price = (v: number, unit?: string) => {
  const most = decimals(v);
  const least = most > 0 && isMoney(unit) ? coin(unit) : 0;
  return write(v, unit, least, Math.max(most, least));
};
/** A figure worked out by dividing: whole when it is large, and never rounded to nothing. */
export const near = (v: number) => (Math.abs(v) >= 100 ? Math.round(v) : Math.abs(v) >= 1 ? Math.round(v * 100) / 100 : Number(v.toPrecision(2)));

/** Adding decimals leaves dust: 0.1 + 0.2 is 0.3 to the person reading it. */
export const tidy = (n: number) => (Number.isSafeInteger(n) ? n : Number(n.toPrecision(12)));
/** How far apart two figures are, and in what. Two percentages are points apart, not a percentage. */
export const gapOf = (n: number, unit: string | undefined): readonly [number, string | undefined] => (unit === "ratio" ? [tidy(n * 100), "points"] : [tidy(n), unit === "%" ? "points" : unit]);
