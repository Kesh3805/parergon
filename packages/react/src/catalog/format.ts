import type { FrameNode, ValueState } from "@parergon/core";

const ISO_CURRENCY = /^[A-Z]{3}$/;
const LOCALE = "en-US";

/** True for ISO 4217-style codes ("USD"), which format with a currency symbol. */
export const isCurrency = (unit: string | undefined): boolean => unit !== undefined && ISO_CURRENCY.test(unit);

/** Building an Intl formatter costs far more than using one, and units repeat across a surface. */
const formatters = new Map<string, Intl.NumberFormat>();
const MAX_FORMATTERS = 200;
function formatter(opts: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = JSON.stringify(opts);
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat(LOCALE, opts);
    if (formatters.size >= MAX_FORMATTERS) formatters.clear();
    formatters.set(key, f);
  }
  return f;
}

const minus = (s: string) => s.replace("-", "\u2212"); // a real minus sign: as wide as a digit, and read as "minus"

/** Deterministic number formatting (fixed locale for hydration safety). */
export function formatNumber(value: number, unit?: string, compact = false): string {
  const opts: Intl.NumberFormatOptions = compact ? { notation: "compact", maximumFractionDigits: 1 } : { maximumFractionDigits: 2 };
  if (unit && isCurrency(unit)) {
    try {
      // Whole amounts drop the cents ("$774,050"); fractional amounts keep them ("$12.50").
      const cents = Number.isInteger(value) ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 };
      return minus(formatter({ ...opts, style: "currency", currency: unit, ...(compact ? {} : cents) }).format(value));
    } catch {
      /* fall through to suffix */
    }
  }
  const n = minus(formatter(opts).format(value));
  if (!unit) return n;
  return unit === "%" ? `${n}%` : `${n} ${unit}`;
}

export function formatCell(value: unknown, unit?: string): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "number") return formatNumber(value, unit);
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "string") return value;
  return JSON.stringify(value);
}

/**
 * A value that names something rather than measuring it: an axis label, a row key, a year.
 * Identifiers are never digit-grouped, so 2024 stays "2024" and not "2,024".
 */
export const formatLabel = (value: unknown): string => (typeof value === "number" ? String(value) : formatCell(value));
export const isYearField = (key: string): boolean => /(^|[^a-z])year$/i.test(key) || /Year$/.test(key);

/** Value state of a bound prop (e.g. "/value"); "present" for literals. */
export function stateOf(node: FrameNode, propPointer: string): ValueState {
  return node.bindings.find((b) => b.propPointer === propPointer)?.state ?? "present";
}

export const STATE_LABEL: Record<Exclude<ValueState, "present">, string> = {
  null: "No value",
  missing: "Not available",
  loading: "Loading",
  suppressed: "Suppressed",
  invalid: "Unavailable",
};

export function rowsOf(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter((r): r is Record<string, unknown> => typeof r === "object" && r !== null && !Array.isArray(r)) : [];
}

/** What a share is measured against: the host's figure, 100 when none is named, nothing when the named one cannot be used. */
export function maxOf(max: unknown, node: FrameNode): number | undefined {
  if (max === undefined && stateOf(node, "/max") === "present") return 100;
  return typeof max === "number" && max > 0 ? max : undefined;
}

/** What stands in place of rows: nothing to show, or the reason there is none. */
export function noRows(node: FrameNode, pointer: string, none: string): string {
  const state = stateOf(node, pointer);
  return state === "present" ? none : STATE_LABEL[state];
}
