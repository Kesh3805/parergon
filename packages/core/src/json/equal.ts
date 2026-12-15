/**
 * Structural equality for JSON-like values. Shared references compare at once, so untouched data is
 * cheap. Anything that is not an array or a plain object (Date, Map, Set, class instances) is equal
 * only to itself: its contents are invisible here, and guessing "equal" would hide a change.
 */
import { isPlainObject } from "../protocol/guards.js";

export function structuralEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => structuralEqual(v, b[i]));
  if (!isPlainObject(a) || !isPlainObject(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => Object.prototype.hasOwnProperty.call(b, k) && structuralEqual(a[k], b[k]));
}
