import type { ValueState } from "../bindings/index.js";
import type { FrameNode } from "../stream/index.js";

const ISO_CURRENCY = /^[A-Z]{3}$/;
const LOCALE = "en-US";

/** True for ISO 4217-style codes ("USD"), which format with a currency symbol. */
export const isCurrency = (unit: string | undefined): boolean => unit !== undefined && ISO_CURRENCY.test(unit);

/** Building an Intl formatter costs far more than using one, and units repeat across a surface. */
const formatters = new Map<string, Intl.NumberFormat>();
const MAX_FORMATTERS = 200;

const minus = (s: string) => s.replace("-", "\u2212"); // a real minus sign: as wide as a digit, and read as "minus"

/** Deterministic number formatting (fixed locale for hydration safety). */
export function formatNumber(value: number, unit?: string, compact = false): string {
  // Two units are how a database keeps a figure, not how it is read: 0.9 for 90%, and cents for dollars.
  if (unit === "ratio") return formatNumber(value * 100, "%", compact);
  // Once: a unit cannot ask to be divided again.
  if (unit?.endsWith("/100")) return formatNumber(value / 100, unit.replace(/(\/100)+$/, ""), compact);
  const currency = isCurrency(unit) ? unit : undefined;
  // Whole amounts drop the cents ("$774,050"); fractional amounts keep them ("$12.50").
  const cents = currency && !compact ? (Number.isInteger(value) ? 0 : 2) : undefined;
  const key = `${currency}${cents}${compact}`;
  let f = formatters.get(key);
  if (!f) {
    if (formatters.size >= MAX_FORMATTERS) formatters.clear();
    f = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: cents ?? (compact ? 1 : 2), minimumFractionDigits: cents, ...(compact ? { notation: "compact" } : {}), ...(currency ? { style: "currency", currency } : {}) } as Intl.NumberFormatOptions);
    formatters.set(key, f);
  }
  const n = minus(f.format(value));
  return !unit || currency ? n : unit === "%" ? `${n}%` : `${n} ${unit}`;
}

const days = new Map<string, Intl.DateTimeFormat>();

/** "2026-03-05" and "2026-03" as people write them; anything else, impossible dates included, as it is. */
export function formatDate(value: unknown, year = true): string | undefined {
  const [, month, day] = typeof value === "string" ? (/^(\d{4}-\d\d)(-\d\d)?$/.exec(value) ?? []) : [];
  const time = month ? Date.parse(`${month}${day ?? "-01"}`) : NaN;
  if (Number.isNaN(time) || new Date(time).getUTCMonth() + 1 !== Number(month!.slice(5))) return undefined;
  const key = `${!day}${year}`;
  if (!days.has(key)) days.set(key, new Intl.DateTimeFormat(LOCALE, { month: "short", timeZone: "UTC", ...(day ? { day: "numeric" } : {}), ...(year ? { year: "numeric" } : {}) }));
  return days.get(key)!.format(time);
}

export function formatCell(value: unknown, unit?: string): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "number") return formatNumber(value, unit);
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "string") {
    // A month on its own ("2026-03") could as well be a number someone gave an order. A time is said as it was written,
    // in the zone it was written in: moved to the reader's, the same row would name another day on the server.
    const [, day, clock, zone] = /^(.{10})(?:[T ]([0-2]\d:[0-5]\d(?::\d\d(?:\.\d+)?)?)(Z|[+-]\d\d:?\d\d|))?$/.exec(value) ?? [];
    const date = formatDate(day);
    return !date ? value : clock ? `${date}, ${clock.replace(/(?<=:..)(:00)?(\.0+)?$/, "")}${zone && " UTC" + zone.replace("Z", "")}` : date;
  }
  return JSON.stringify(value);
}

/**
 * A value that names something rather than measuring it: an axis label, a row key, a year.
 * Identifiers are never digit-grouped, so 2024 stays "2024" and not "2,024".
 */
export const formatLabel = (value: unknown): string => (typeof value === "number" ? String(value) : formatCell(value));
/** A place on a time axis, where a month on its own is a month. */
export const formatPoint = (value: unknown): string => formatDate(value) ?? formatLabel(value);
export const isYearField = (key: string): boolean => /(^|[^a-z])year$/i.test(key) || /Year$/.test(key);
/** A number that is a name, such as an id: never grouped by thousands, and never drawn as an amount. */
export const isNameField = (key: string): boolean => /((^|[._-])i?id|[a-z0-9]I[dD])$/.test(key) || /(number|code|zip|phone|sku|founded|_account)$/i.test(key) || isYearField(key);
/** A field's value as a table or a list of facts shows it. Under a name that says month, "2026-03" is one. */
export const formatField = (key: string, value: unknown, unit?: string, name = !unit && isNameField(key)): string => (/(^|[^a-z])month$|Month$/.test(key) && formatDate(value)) || (name ? formatLabel(value) : formatCell(value, unit));

/** Value state of a bound prop (e.g. "/value"); "present" for literals. */
export function stateOf(node: FrameNode, propPointer: string): ValueState {
  return node.bindings.find((b) => b.propPointer === propPointer)?.state ?? "present";
}

export const STATE_LABEL: Record<Exclude<ValueState, "present">, string> = {
  null: "No value",
  missing: "Not available",
  loading: "Loading",
  suppressed: "Withheld",
  invalid: "Unavailable",
};

export function rowsOf(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter((r): r is Record<string, unknown> => typeof r === "object" && r !== null && !Array.isArray(r)) : [];
}

/** What a share is measured against: the host's figure, 100 when none is named, nothing when the named one cannot be used. */
export function maxOf(max: unknown, node: FrameNode): number | undefined {
  if (max === undefined && stateOf(node, "/max") === "present") return node.props["unit"] === "ratio" ? 1 : 100;
  return typeof max === "number" && max > 0 ? max : undefined;
}

/** What stands in place of rows: nothing to show, or the reason there is none. */
export function noRows(node: FrameNode, pointer: string, none: string): string {
  const state = stateOf(node, pointer);
  return state === "present" ? none : STATE_LABEL[state];
}

/** Words to be read, not a figure to be looked up: a cell of them wraps. */
export const isLong = (text: string): boolean => text.length > 26;
/** A last row that adds up the others is set apart from them. */
export const isTotal = (text: string, last: boolean): boolean => last && /^((grand|sub)[ -]?)?total$/i.test(text);
/** What stands over this row and those after it that share its value: said at the first of them only. */
export function headOf(rows: readonly Record<string, unknown>[], i: number, by: { readonly key: string; readonly label: string; readonly unit?: string } | undefined): string | undefined {
  if (!by || (i > 0 && rows[i]![by.key] === rows[i - 1]![by.key])) return undefined;
  const value = rows[i]![by.key];
  return typeof value === "number" ? `${by.label} ${value}` : formatField(by.key, value, by.unit);
}
