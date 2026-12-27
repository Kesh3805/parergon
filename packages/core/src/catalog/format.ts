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

const ACRONYMS = new Set(["id", "url", "uri", "api", "sku", "ip", "kpi", "sso"]);

/**
 * Field name → column label: "createdAt" / "created_at" → "Created at", "id" → "ID". Deterministic,
 * and only reformats the field name the host already exposed; it never invents words.
 */
export function humanize(name: string): string {
  const words = name
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[._-]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (ACRONYMS.has(w.toLowerCase()) ? w.toUpperCase() : w.toLowerCase()));
  if (words.length === 0) return name;
  const first = words[0]!;
  words[0] = first === first.toUpperCase() ? first : first.charAt(0).toUpperCase() + first.slice(1);
  return words.join(" ");
}

/** What a tool is doing, for a reader: "get_sales" is a name for a program. */
export function toolWords(name: string, failed = false, error?: string): string {
  // "mcp__crm__get_sales" is the sales of a server.
  const all = humanize(name.split("__").at(-1) || name);
  const [, search, what] = /^(?:get|fetch|list|load|read|query|find|retrieve|look ?up|(search))(?: for)? (.+)$/i.exec(all) ?? [];
  if (!failed) return `${what ? `${search ? "Searching" : "Looking up"} ${what}` : all}\u2026`;
  return `${what ? `Could not ${search ? "search" : "look up"} ${what}` : `${all} did not work`}${error ? `: ${error}` : ""}`;
}

/** Every decimal a figure came with: 0.9987 is not 1, and a rate of 1.27346 is not 1.27. Only one of twelve digits or more, as 14 / 3 has and a sum worked out here is rounded to, is cut. */
function decimals(value: number, least: number): number {
  const [digits, power] = value.toExponential(14).split("e") as [string, string];
  const count = digits.replace(/\D/g, "").replace(/0+$/, "").length;
  return Math.min(20, Math.max(2, count < 12 ? count - 1 - +power : Math.abs(value) < least ? Math.max(4, 1 - +power) : 0));
}

/** Deterministic number formatting (fixed locale for hydration safety). */
export function formatNumber(value: number, unit?: string, compact = false): string {
  // Two units are how a database keeps a figure, not how it is read: 0.9 for 90%, and cents for dollars.
  if (unit === "plain") return minus(String(value));
  if (unit === "ratio") return formatNumber(value * 100, "%", compact);
  // Once: a unit cannot ask to be divided again.
  if (unit?.endsWith("/100")) return formatNumber(value / 100, unit.replace(/(\/100)+$/, ""), compact);
  const currency = isCurrency(unit) ? unit : undefined;
  // Whole amounts drop the cents ("$774,050"); fractional amounts keep them ("$12.50").
  const cents = currency && !compact ? (Number.isInteger(value) ? 0 : 2) : undefined;
  const most = cents === 0 ? 0 : compact && Math.abs(value) >= 1 ? 1 : decimals(value, currency ? 0.01 : 1);
  const key = `${currency}${cents}${compact}${most}`;
  let f = formatters.get(key);
  if (!f) {
    if (formatters.size >= MAX_FORMATTERS) formatters.clear();
    f = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: most, minimumFractionDigits: cents, ...(compact ? { notation: "compact" } : {}), ...(currency ? { style: "currency", currency } : {}) } as Intl.NumberFormatOptions);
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

/** Items of a list in one cell before the rest are counted. */
const MAX_LISTED = 12;
/** Lists in lists before the rest is "…". An object may hold itself. */
const MAX_NESTED = 12;

/**
 * What whole amounts of money end in when others beside them have cents: €642.00 under €1,284.50, and €642 on its own.
 * Nothing for any other value.
 */
export function evenly(values: readonly unknown[], unit = ""): (value: unknown) => string {
  const [code, by = 1] = unit.split("/");
  const cents = (v: unknown) => typeof v === "number" && v % +by !== 0;
  const uneven = isCurrency(code) && values.some(cents);
  return (v) => (uneven && typeof v === "number" && !cents(v) ? ".00" : "");
}
type Head = { readonly key: string; readonly unit?: string | undefined };
/** Writes the cells of a table, each column's amounts to the same decimals. */
export function cellsOf(rows: readonly { readonly [key: string]: unknown }[], columns: readonly Head[], rowKey?: string) {
  const ends = new Map(columns.map((c) => [c.key, evenly(rows.map((r) => r[c.key]), c.unit)]));
  return ({ key, unit }: Head, r: { readonly [key: string]: unknown }) => formatField(key, r[key], unit, key === rowKey || undefined) + (key === rowKey ? "" : (ends.get(key)?.(r[key]) ?? ""));
}

export function formatCell(value: unknown, unit?: string, depth = 0): string {
  if (value === null || value === undefined) return "—";
  // No date for a moment past what a date can hold.
  if (typeof value === "number") return unit === "epoch" ? formatCell(new Date(value * (value > 1e11 ? 1 : 1000)).toJSON()) : depth && !unit && value >= 0 && Number.isInteger(value) ? String(value) : formatNumber(value, unit);
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "string") {
    // A month on its own ("2026-03") could as well be a number someone gave an order. A time is said as it was written,
    // in the zone it was written in: moved to the reader's, the same row would name another day on the server.
    const [, day, clock, zone] = /^(.{10})(?:[T ]([0-2]\d:[0-5]\d(?::\d\d(?:\.\d+)?)?)(Z|[+-]\d\d:?\d\d|))?$/.exec(value) ?? [];
    const date = formatDate(day);
    return !date ? value : clock ? `${date}, ${clock.replace(/(?<=:..)(:00)?(\.0+)?$/, "")}${zone && " UTC" + zone.replace("Z", "")}` : date;
  }
  if (depth > MAX_NESTED) return "…";
  if (!Array.isArray(value)) return !Object.keys(value).length ? "None" : Object.entries(value).map(([k, v]) => `${humanize(k)}: ${formatField(k, v, undefined, undefined, depth + 1)}`).join(", ");
  const rest = value.length - MAX_LISTED;
  return value.length ? value.slice(0, MAX_LISTED).map((v) => formatCell(v, unit, depth + 1)).join(value.some((v) => v && typeof v === "object") ? "; " : ", ") + (rest > 0 ? ` and ${rest} more` : "") : "None";
}

/**
 * A value that names something rather than measuring it: an axis label, a row key, a year.
 * Identifiers are never digit-grouped, so 2024 stays "2024" and not "2,024".
 */
export const formatLabel = (value: unknown): string => (typeof value === "number" ? String(value) : formatCell(value));
/** A place on a time axis, where a month on its own is a month, and "2026-Q1" the first quarter of 2026. */
export const formatPoint = (value: unknown): string => formatDate(value) ?? (typeof value === "string" && /^\d{4}-?Q[1-4]$/.test(value) ? `${value.slice(-2)} ${value.slice(0, 4)}` : undefined) ?? formatLabel(value);
export const isYearField = (key: string): boolean => /(^|[^a-z])year$/i.test(key) || /Year$/.test(key);
/** A number that is a name, such as an id: never grouped by thousands, and never drawn as an amount. */
export const isNameField = (key: string): boolean => /((^|[._-])i?id|[a-z0-9]I[dD])$/.test(key) || /(number|code|zip|phone|sku|founded|_account)$/i.test(key) || isYearField(key);
/** A field's value as a table or a list of facts shows it. Under a name that says month, "2026-03" is one. */
export const formatField = (key: string, value: unknown, unit?: string, name = unit ? unit === "plain" : isNameField(key), depth = 0): string => (/month$/i.test(key) && formatDate(value)) || (name ? formatLabel(value) : formatCell(value, unit, depth));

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
type Said = { readonly key: string; readonly label: string; readonly unit?: string };
/** What stands over this row and those after it that share its value: said at the first of them only. `more` are the other things said once for the whole group, such as its own total. */
export function headOf(rows: readonly Record<string, unknown>[], i: number, by: Said | undefined, more: readonly Said[] = []): string | undefined {
  if (!by || (i > 0 && rows[i]![by.key] === rows[i - 1]![by.key])) return undefined;
  const value = rows[i]![by.key];
  return [typeof value === "number" ? `${by.label} ${value}` : formatField(by.key, value, by.unit), ...more.map((c) => `${c.label}: ${formatField(c.key, rows[i]![c.key], c.unit)}`)].join(" \u00b7 ");
}
