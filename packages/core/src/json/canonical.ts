/**
 * Canonical JSON: object keys sorted, -0 normalised to 0, undefined object members omitted.
 * Used only for duplicate-event comparison and `test` patch ops (ADR-010).
 */
export function canonicalStringify(value: unknown): string {
  if (value === null || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number") return Number.isFinite(value) ? JSON.stringify(Object.is(value, -0) ? 0 : value) : "null";
  if (typeof value === "string") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map((v) => (v === undefined ? "null" : canonicalStringify(v))).join(",") + "]";
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).filter((k) => record[k] !== undefined).sort();
    return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonicalStringify(record[k])).join(",") + "}";
  }
  return "null";
}

export function canonicalEqual(a: unknown, b: unknown): boolean {
  return a === b || canonicalStringify(a) === canonicalStringify(b);
}
