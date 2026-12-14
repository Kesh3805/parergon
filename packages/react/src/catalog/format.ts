import type { FrameNode, ValueState } from "@parergon/core";

const ISO_CURRENCY = /^[A-Z]{3}$/;
const LOCALE = "en-US";

/** True for ISO 4217-style codes ("USD"), which format with a currency symbol. */
export const isCurrency = (unit: string | undefined): boolean => unit !== undefined && ISO_CURRENCY.test(unit);

/** Deterministic number formatting (fixed locale for hydration safety). */
export function formatNumber(value: number, unit?: string, compact = false): string {
  const opts: Intl.NumberFormatOptions = compact ? { notation: "compact", maximumFractionDigits: 1 } : { maximumFractionDigits: 2 };
  if (unit && isCurrency(unit)) {
    try {
      // Whole amounts drop the cents ("$774,050"); fractional amounts keep them ("$12.50").
      const cents = Number.isInteger(value) ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 };
      return new Intl.NumberFormat(LOCALE, { ...opts, style: "currency", currency: unit, ...(compact ? {} : cents) }).format(value);
    } catch {
      /* fall through to suffix */
    }
  }
  const n = new Intl.NumberFormat(LOCALE, opts).format(value);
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
