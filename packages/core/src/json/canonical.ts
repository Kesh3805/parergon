import { isPlainObject } from "../protocol/guards.js";

/**
 * Canonical JSON: object keys sorted, -0 normalised to 0, undefined object members omitted.
 * Used only for duplicate-event comparison and `test` patch ops (ADR-010).
 */
export function canonicalStringify(value: unknown): string {
  return JSON.stringify(value, (_, v: unknown) => (isPlainObject(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v)) ?? "null";
}

export function canonicalEqual(a: unknown, b: unknown): boolean {
  return a === b || canonicalStringify(a) === canonicalStringify(b);
}
