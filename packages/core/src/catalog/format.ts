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
/** A cell with more than this is a text of its own, too much for a column. */
const READ = 160;
/** Rows past this stay a table, which is as long as it has rows. */
const MAX_STACKED = 40;
/**
 * How a table may be laid out row by row, each field under its name, so that nothing is past the edge: "narrow" where the
 * columns do not fit, "always" for texts. Not for a long list, nor for many figures, which are read down their columns.
 */
export function stackable(cells: readonly (readonly { readonly text: string; readonly align: string }[])[]): "always" | "narrow" | undefined {
  const [first] = cells;
  if (!first || first.length < 2 || cells.length > MAX_STACKED) return undefined;
  if (cells.some((row) => row.some((c) => c.text.length > READ))) return "always";
  return first.length > 5 && first.slice(1).every((c) => c.align === "end") ? undefined : "narrow";
}
/** Which column a row is known by when it stands by itself: its name, where the first is only an id. */
export function titleOf(columns: readonly { readonly key: string }[]): number {
  const at = /(id|key|slug|hash|code|ean|sku|number)$/i.test(columns[0]?.key ?? "") ? columns.findIndex((c) => /^(\w+_|properties\.|attributes\.|fields\.|node\.)?(name|title|headline|subject|event)$/i.test(c.key)) : 0;
  return Math.max(at, 0);
}
interface Box { readonly clientWidth: number; readonly scrollWidth: number; readonly toggleAttribute: (name: string, on: boolean) => unknown }
/** Lays the rows of this box one under another when its columns do not fit. Gives back the width they need, for the next time. */
export function fitRows(box: Box, how: "always" | "narrow", needs = 0): number {
  const over = how === "always" || box.clientWidth < needs;
  box.toggleAttribute("data-stack", over);
  if (over || box.scrollWidth <= box.clientWidth + 1) return needs;
  needs = box.scrollWidth;
  box.toggleAttribute("data-stack", true);
  return needs;
}
const WORDS = {
  danger: "overdue|past due|failed|failure|error|critical|down|rejected|declined|blocked|expired|urgent|breached",
  warning: "warning|at risk|delayed|degraded|late|high|on hold",
  success: "paid|complete|completed|done|delivered|resolved|active|healthy|passed|success|succeeded|operational",
  none: "open|closed|draft|new|pending|merged|queued|running|scheduled|cancelled|canceled|in progress|in review|medium|low",
};
const TONES = new Map(Object.entries(WORDS).flatMap(([tone, words]) => words.split("|").map((w) => [w, tone])));
/** The tone of a status, which is set apart in rows and facts. Only words known to be one: a state may be Ohio. */
export const markOf = (key: string, value: unknown): string | undefined => (typeof value === "string" && /(status|state|severity|priority)$/i.test(key) ? TONES.get(value.toLowerCase().replace(/[_-]/g, " ")) : undefined);
/** One fact as a list of facts shows it. `long` is one to be read: it goes under its name, with its lines, and a list with an item on each. */
export function factOf(key: string, value: unknown, unit?: string): { readonly text: string; readonly long: boolean; readonly mark?: string | undefined } {
  let text = formatField(key, value, unit);
  if (Array.isArray(value) && value.length > 1 && text.length > 60) text = [...value.slice(0, MAX_LISTED).map((v) => formatCell(v, unit, 1)), ...(value.length > MAX_LISTED ? [`and ${value.length - MAX_LISTED} more`] : [])].join("\n");
  return { text, long: text.length > 60 || text.includes("\n"), mark: markOf(key, value) };
}
/** A last row that adds up the others is set apart from them. */
export const isTotal = (text: string, last: boolean): boolean => last && /^((grand|sub)[ -]?)?total$/i.test(text);
type Said = { readonly key: string; readonly label: string; readonly unit?: string };
/** What stands over this row and those after it that share its value: said at the first of them only. `more` are the other things said once for the whole group, such as its own total. */
export function headOf(rows: readonly Record<string, unknown>[], i: number, by: Said | undefined, more: readonly Said[] = []): string | undefined {
  if (!by || (i > 0 && rows[i]![by.key] === rows[i - 1]![by.key])) return undefined;
  const value = rows[i]![by.key];
  return [typeof value === "number" ? `${by.label} ${value}` : formatField(by.key, value, by.unit), ...more.map((c) => `${c.label}: ${formatField(c.key, rows[i]![c.key], c.unit)}`)].join(" \u00b7 ");
}

/**
 * What a line's latest value leaves out: the value furthest from the middle one, when it stands alone
 * and is not the latest. "Highest 655 ms, Nov 26, 2026". Under five values the eye has them all.
 */
export function farthest(rows: readonly { readonly [field: string]: unknown }[], x: string, y: string, unit?: string): string | undefined {
  const all = rows.map((r) => r[y]).filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  if (all.length < 5) return undefined;
  const sorted = [...all].sort((a, b) => a - b);
  const middle = sorted[all.length >> 1]!;
  const [low, high] = [sorted[0]!, sorted.at(-1)!];
  const top = high - middle >= middle - low;
  const v = top ? high : low;
  if (all.indexOf(v) !== all.lastIndexOf(v) || v === all.at(-1)) return undefined;
  const at = rows.find((r) => r[y] === v)![x];
  // The latest says the year, when it is the same one.
  return `${top ? "Highest" : "Lowest"} ${formatNumber(v, unit)}, ${(String(at).slice(0, 4) === String(rows.at(-1)![x]).slice(0, 4) && formatDate(at, false)) || formatPoint(at)}`;
}
