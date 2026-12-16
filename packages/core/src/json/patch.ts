/**
 * Immutable RFC 6902 subset (add, replace, remove, test) with all-or-nothing semantics.
 * Unchanged branches keep reference identity (structural sharing).
 */
import { isArrayIndex, parsePointer, step } from "../bindings/pointer.js";
import { BLOCKED_KEYS, checkJsonValue, hasOwn, isPlainObject } from "../protocol/guards.js";
import { put } from "./put.js";
import type { Limits } from "../protocol/limits.js";
import type { DataPatchOp, JsonValue } from "../protocol/types.js";
import { canonicalEqual } from "./canonical.js";

export type PatchResult =
  | { readonly ok: true; readonly value: JsonValue | undefined }
  | { readonly ok: false; readonly index: number; readonly reason: string };

class PatchError extends Error {}

type Container = Record<string, unknown> | unknown[];

function asContainer(value: unknown): Container {
  if (Array.isArray(value) || isPlainObject(value)) return value;
  throw new PatchError("path does not resolve to a container");
}

function leafOp(container: Container, token: string, op: DataPatchOp, limits: Limits): Container {
  if (Array.isArray(container)) {
    const length = container.length;
    if (op.op === "add") {
      const index = token === "-" ? length : isArrayIndex(token) ? Number(token) : -1;
      if (index < 0 || index > length) throw new PatchError("array index out of bounds");
      if (length + 1 > limits.maxArrayLength) throw new PatchError("array too long");
      const copy = container.slice();
      copy.splice(index, 0, op.value);
      return copy;
    }
    if (!isArrayIndex(token) || Number(token) >= length) throw new PatchError("array index out of bounds");
    const index = Number(token);
    if (op.op === "replace") {
      const copy = container.slice();
      copy[index] = op.value;
      return copy;
    }
    if (op.op === "remove") {
      const copy = container.slice();
      copy.splice(index, 1);
      return copy;
    }
    if (!canonicalEqual(container[index], op.value)) throw new PatchError("test failed");
    return container;
  }

  const exists = hasOwn(container, token);
  if (op.op === "add" || op.op === "replace") {
    if (op.op === "replace" && !exists) throw new PatchError("path does not exist");
    const copy: Record<string, unknown> = { ...container };
    put(copy, token, op.value);
    return copy;
  }
  if (!exists) throw new PatchError("path does not exist");
  if (op.op === "remove") {
    const copy: Record<string, unknown> = { ...container };
    delete copy[token];
    return copy;
  }
  if (!canonicalEqual(container[token], op.value)) throw new PatchError("test failed");
  return container;
}

function withChild(container: Container, token: string, child: unknown): Container {
  if (Array.isArray(container)) {
    const copy = container.slice();
    copy[Number(token)] = child;
    return copy;
  }
  const copy: Record<string, unknown> = { ...container };
  put(copy, token, child);
  return copy;
}

function update(node: unknown, tokens: readonly string[], depth: number, op: DataPatchOp, limits: Limits): unknown {
  const container = asContainer(node);
  const token = tokens[depth]!;
  if (depth === tokens.length - 1) return leafOp(container, token, op, limits);
  const next = step(container, token);
  if (next.kind !== "value") throw new PatchError(next.kind === "invalid" ? next.reason : "path does not exist");
  const updated = update(next.value, tokens, depth + 1, op, limits);
  return updated === next.value ? container : withChild(container, token, updated);
}

/** `moved` collects the ops that shifted the items after them in an array. */
export function applyDataPatch(doc: JsonValue | undefined, ops: readonly DataPatchOp[], limits: Limits, moved?: Set<DataPatchOp>): PatchResult {
  if (ops.length > limits.maxPatchOps) return { ok: false, index: 0, reason: "too many ops" };
  let working: unknown = doc;
  for (let index = 0; index < ops.length; index++) {
    const op = ops[index]!;
    const parsed = parsePointer(op.path);
    if (!parsed.ok) return { ok: false, index, reason: parsed.reason };
    if (parsed.tokens.some((t) => BLOCKED_KEYS.has(t))) return { ok: false, index, reason: "blocked key" };
    if (op.op !== "remove") {
      const problem = checkJsonValue(op.value, limits);
      if (problem) return { ok: false, index, reason: `invalid value: ${problem}` };
    }
    try {
      if (parsed.tokens.length === 0) {
        if (op.op === "remove") throw new PatchError("cannot remove the document root");
        if (op.op === "test") {
          if (!canonicalEqual(working, op.value)) throw new PatchError("test failed");
        } else {
          working = op.value;
        }
      } else {
        if (moved && (op.op === "add" || op.op === "remove")) {
          const list = parsed.tokens.slice(0, -1).reduce<unknown>((at, token) => {
            const next = at === undefined ? undefined : step(at, token);
            return next?.kind === "value" ? next.value : undefined;
          }, working);
          // Adding at the end moves nothing: what was said of that place beforehand is about what arrives there.
          if (Array.isArray(list) && (op.op === "remove" || Number(parsed.tokens[parsed.tokens.length - 1]) < list.length)) moved.add(op);
        }
        working = update(working, parsed.tokens, 0, op, limits);
      }
    } catch (error) {
      if (error instanceof PatchError) return { ok: false, index, reason: error.message };
      throw error;
    }
  }
  const finalProblem = working === undefined ? undefined : checkJsonValue(working, limits);
  if (finalProblem) return { ok: false, index: ops.length - 1, reason: `result invalid: ${finalProblem}` };
  return { ok: true, value: working as JsonValue | undefined };
}
