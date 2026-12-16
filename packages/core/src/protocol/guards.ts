import type { Limits } from "./limits.js";
import type {
  ActionRef,
  Binding,
  ComponentNode,
  DataAnnotations,
  DataPatchOp,
  StateRef,
  StreamEvent,
  Surface,
  SurfaceOp,
} from "./types.js";
import { PROTOCOL_VERSION } from "./types.js";

/** True for `{}`-literal or null-prototype objects. Rejects class instances, Maps, Proxies-of-classes, etc. */
export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

export function hasOwn(obj: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(obj, key);
}

/** Keys that must never be traversed or written (threat model T1). */
export const BLOCKED_KEYS: ReadonlySet<string> = new Set(["__proto__", "prototype", "constructor"]);

const ID_PATTERN = /^[A-Za-z0-9_.:-]+$/;

export function isValidId(value: unknown, limits: Limits): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= limits.maxIdLength &&
    ID_PATTERN.test(value) &&
    !BLOCKED_KEYS.has(value)
  );
}

/**
 * A binding is `{ path }` or `{ path, pipe }`: a string JSON Pointer and, optionally, an array of
 * allowlisted operators (validated separately). No other keys.
 */
export function isBinding(value: unknown): value is Binding {
  if (!isPlainObject(value) || typeof value["path"] !== "string") return false;
  for (const key of Object.keys(value)) {
    if (key === "path") continue;
    if (key === "pipe" && Array.isArray(value["pipe"])) continue;
    return false;
  }
  return true;
}

/** A reference to surface-local interaction state: exactly `{ state: "<key>" }`. */
export function isStateRef(value: unknown): value is StateRef {
  if (!isPlainObject(value)) return false;
  const keys = Object.keys(value);
  return keys.length === 1 && keys[0] === "state" && typeof value["state"] === "string";
}

export function isActionRef(value: unknown): value is ActionRef {
  if (!isPlainObject(value) || typeof value["action"] !== "string") return false;
  for (const key of Object.keys(value)) if (key !== "action" && key !== "payload") return false;
  return value["payload"] === undefined || isPlainObject(value["payload"]);
}

/**
 * Checks that a value is JSON-like (finite numbers, plain objects, arrays), within depth,
 * string-length and array-length limits. Returns a reason on failure.
 */
export function checkJsonValue(value: unknown, limits: Limits, maxDepth = limits.maxDataDepth): string | undefined {
  const stack: Array<[unknown, number]> = [[value, 0]];
  while (stack.length > 0) {
    const [current, depth] = stack.pop()!;
    if (depth > maxDepth) return "too deep";
    if (current === null || typeof current === "boolean") continue;
    if (typeof current === "string") {
      if (current.length > limits.maxStringLength) return "string too long";
      continue;
    }
    if (typeof current === "number") {
      if (!Number.isFinite(current)) return "non-finite number";
      continue;
    }
    if (Array.isArray(current)) {
      if (current.length > limits.maxArrayLength) return "array too long";
      for (const item of current) stack.push([item, depth + 1]);
      continue;
    }
    if (isPlainObject(current)) {
      for (const key of Object.keys(current)) {
        const descriptor = Object.getOwnPropertyDescriptor(current, key);
        if (!descriptor || !("value" in descriptor)) return "accessor property";
        // As JSON.stringify does, a key with no value is passed over.
        if (descriptor.value !== undefined) stack.push([descriptor.value, depth + 1]);
      }
      continue;
    }
    return `unsupported value: ${typeof current === "object" ? (current.constructor?.name ?? "object") : typeof current}`;
  }
  return undefined;
}

export function isComponentNodeShape(value: unknown): value is ComponentNode {
  if (!isPlainObject(value)) return false;
  if (typeof value["id"] !== "string" || typeof value["type"] !== "string") return false;
  if (!isPlainObject(value["props"])) return false;
  const children = value["children"];
  if (children !== undefined && (!Array.isArray(children) || !children.every((c) => typeof c === "string"))) return false;
  return true;
}

export function isSurfaceShape(value: unknown): value is Surface {
  if (!isPlainObject(value)) return false;
  return (
    typeof value["id"] === "string" &&
    Number.isSafeInteger(value["revision"]) &&
    (value["revision"] as number) >= 0 &&
    typeof value["rootId"] === "string" &&
    isPlainObject(value["nodes"])
  );
}

function isDataPatchOp(value: unknown): value is DataPatchOp {
  if (!isPlainObject(value) || typeof value["path"] !== "string") return false;
  switch (value["op"]) {
    case "add":
    case "replace":
    case "test":
      return hasOwn(value, "value");
    case "remove":
      return true;
    default:
      return false;
  }
}

function isSurfaceOp(value: unknown): value is SurfaceOp {
  if (!isPlainObject(value)) return false;
  switch (value["op"]) {
    case "upsert":
      return isComponentNodeShape(value["node"]);
    case "remove":
    case "setRoot":
      return typeof value["id"] === "string";
    default:
      return false;
  }
}

function isAnnotations(value: unknown): value is DataAnnotations {
  if (!isPlainObject(value)) return false;
  return Object.values(value).every((v) => v === "loading" || v === "suppressed");
}

export type ParseResult<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly reason: string };

/**
 * Validates an untrusted value as a stream event (shape only; semantic checks happen in the reducer).
 */
export function parseEvent(value: unknown, limits: Limits): ParseResult<StreamEvent> {
  if (!isPlainObject(value)) return { ok: false, reason: "event is not an object" };
  if (value["v"] !== PROTOCOL_VERSION) return { ok: false, reason: "unsupported protocol version" };
  if (!isValidId(value["messageId"], limits)) return { ok: false, reason: "invalid messageId" };
  if (!isValidId(value["streamId"], limits)) return { ok: false, reason: "invalid streamId" };
  const seq = value["seq"];
  if (!Number.isSafeInteger(seq) || (seq as number) < 0) return { ok: false, reason: "invalid seq" };

  const fail = (reason: string): ParseResult<StreamEvent> => ({ ok: false, reason });
  switch (value["type"]) {
    case "message.start":
      if (value["annotations"] !== undefined && !isAnnotations(value["annotations"])) return fail("invalid annotations");
      if (hasOwn(value, "data") && checkJsonValue(value["data"], limits) !== undefined) return fail("invalid data");
      break;
    case "text.delta":
      if (!isValidId(value["partId"], limits)) return fail("invalid partId");
      if (typeof value["delta"] !== "string") return fail("delta must be a string");
      break;
    case "surface.snapshot":
      if (!isSurfaceShape(value["surface"])) return fail("invalid surface");
      break;
    case "surface.patch": {
      if (typeof value["surfaceId"] !== "string") return fail("invalid surfaceId");
      if (!Number.isSafeInteger(value["baseRevision"])) return fail("invalid baseRevision");
      const ops = value["ops"];
      if (!Array.isArray(ops) || !ops.every(isSurfaceOp)) return fail("invalid ops");
      const dataOps = value["dataOps"];
      if (dataOps !== undefined && (!Array.isArray(dataOps) || !dataOps.every(isDataPatchOp))) return fail("invalid dataOps");
      if (ops.length + (Array.isArray(dataOps) ? dataOps.length : 0) > limits.maxPatchOps) return fail("too many ops");
      break;
    }
    case "data.patch": {
      const ops = value["ops"];
      if (!Array.isArray(ops) || !ops.every(isDataPatchOp)) return fail("invalid ops");
      if (ops.length > limits.maxPatchOps) return fail("too many ops");
      const base = value["baseDataRevision"];
      if (base !== undefined && !Number.isSafeInteger(base)) return fail("invalid baseDataRevision");
      break;
    }
    case "message.end": {
      const status = value["status"];
      if (status !== undefined && status !== "complete" && status !== "error") return fail("invalid status");
      if (value["error"] !== undefined && typeof value["error"] !== "string") return fail("invalid error");
      break;
    }
    default:
      return fail("unknown event type");
  }
  return { ok: true, value: value as unknown as StreamEvent };
}
