/**
 * RFC 6901 JSON Pointer: parsing, formatting and safe own-property resolution.
 */
import { BLOCKED_KEYS, isPlainObject } from "../protocol/guards.js";

export type PointerParse =
  | { readonly ok: true; readonly tokens: readonly string[] }
  | { readonly ok: false; readonly reason: string };

const BAD_ESCAPE = /~(?![01])/;

export function parsePointer(pointer: string): PointerParse {
  if (pointer === "") return { ok: true, tokens: [] };
  if (pointer.charCodeAt(0) !== 47 /* "/" */) return { ok: false, reason: "pointer must be empty or start with '/'" };
  const raw = pointer.slice(1).split("/");
  const tokens: string[] = [];
  for (const token of raw) {
    if (BAD_ESCAPE.test(token)) return { ok: false, reason: "invalid '~' escape" };
    tokens.push(token.replace(/~1/g, "/").replace(/~0/g, "~"));
  }
  return { ok: true, tokens };
}

export function formatPointer(tokens: readonly string[]): string {
  return tokens.map((t) => "/" + t.replace(/~/g, "~0").replace(/\//g, "~1")).join("");
}

const ARRAY_INDEX = /^(0|[1-9][0-9]*)$/;

export function isArrayIndex(token: string): boolean {
  return ARRAY_INDEX.test(token);
}

export function hasBlockedToken(tokens: readonly string[]): boolean {
  return tokens.some((t) => BLOCKED_KEYS.has(t));
}

export type StepResult =
  | { readonly kind: "value"; readonly value: unknown }
  | { readonly kind: "missing" }
  | { readonly kind: "invalid"; readonly reason: string };

/**
 * Reads one step using own data properties only. Accessors, non-plain objects and blocked keys are invalid.
 */
export function step(container: unknown, token: string): StepResult {
  if (BLOCKED_KEYS.has(token)) return { kind: "invalid", reason: "blocked key" };
  if (Array.isArray(container)) {
    if (token === "-") return { kind: "invalid", reason: "'-' is not readable" };
    if (!isArrayIndex(token)) return { kind: "missing" };
    const index = Number(token);
    if (index >= container.length) return { kind: "missing" };
    const descriptor = Object.getOwnPropertyDescriptor(container, token);
    if (!descriptor) return { kind: "missing" };
    if (!("value" in descriptor)) return { kind: "invalid", reason: "accessor property" };
    return { kind: "value", value: descriptor.value };
  }
  if (isPlainObject(container)) {
    const descriptor = Object.getOwnPropertyDescriptor(container, token);
    if (!descriptor) return { kind: "missing" };
    if (!("value" in descriptor)) return { kind: "invalid", reason: "accessor property" };
    return { kind: "value", value: descriptor.value };
  }
  if (typeof container === "object" && container !== null) return { kind: "invalid", reason: "non-plain object" };
  return { kind: "missing" };
}
