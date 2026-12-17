/**
 * Allowlisted, non-Turing-complete transformations over bound arrays (PRD §11, gap G9).
 * Every op is total, bounded by input size, and never evaluates strings.
 * Values produced are derived from host data only; operands select, they never author values.
 */
import { BLOCKED_KEYS, hasOwn, isPlainObject, isStateRef } from "../protocol/guards.js";
import { put } from "../json/put.js";
import type { JsonPrimitive, Operand, PipeOp } from "../protocol/types.js";

export const MAX_PIPE_OPS = 8;

/** A column can be called "Fuel cost" or "Umsätze". Only what no heading holds is refused; two joiners are part of how some words are written. */
const FIELD = /^[\P{C}\u200c\u200d]{1,64}$/u;
const isField = (f: unknown): f is string => typeof f === "string" && FIELD.test(f) && !BLOCKED_KEYS.has(f);
const isPrimitive = (v: unknown): v is JsonPrimitive => v === null || ["string", "number", "boolean"].includes(typeof v);
const isOperand = (v: unknown): v is Operand => isPrimitive(v) || isStateRef(v);

/** Returns a reason when `pipe` is not a valid operator list. */
export function checkPipe(pipe: unknown): string | undefined {
  if (!Array.isArray(pipe)) return "pipe must be an array";
  if (pipe.length > MAX_PIPE_OPS) return `more than ${MAX_PIPE_OPS} operators`;
  let limited = false;
  for (const op of pipe) {
    if (!isPlainObject(op)) return "operator must be an object";
    const keys = Object.keys(op);
    if (keys.length !== 1) return "operator must have one key";
    const name = keys[0]!;
    const arg = op[name];
    switch (name) {
      case "filter": {
        if (!isPlainObject(arg) || !isField(arg["field"])) return "filter needs a valid field";
        const comparisons = Object.keys(arg).filter((k) => k !== "field");
        if (comparisons.length === 0) return "filter needs a comparison";
        for (const k of comparisons) {
          if (k === "in") {
            if (!Array.isArray(arg["in"]) || arg["in"].length > 100 || !arg["in"].every(isPrimitive)) return "filter.in must be up to 100 primitives";
          } else if (k === "eq" || k === "ne" || k === "gte" || k === "lte") {
            if (!isOperand(arg[k])) return `filter.${k} must be a primitive or a state`;
          } else return `unknown filter "${k}"`;
        }
        break;
      }
      case "sort":
        if (!isPlainObject(arg) || !isField(arg["field"])) return "sort needs a valid field";
        if (arg["dir"] !== undefined && arg["dir"] !== "asc" && arg["dir"] !== "desc") return "sort.dir is asc or desc";
        break;
      case "limit":
        if (!Number.isSafeInteger(arg) || (arg as number) < 0) return "limit must be a whole number";
        limited = true;
        break;
      case "select":
        if (!Array.isArray(arg) || arg.length === 0 || arg.length > 32 || !arg.every(isField)) return "select needs up to 32 valid fields";
        break;
      case "sum":
      case "avg":
      case "min":
      case "max":
        if (!isField(arg)) return `${name} needs a valid field`;
        break;
      case "count":
        if (arg !== true) return "count must be true";
        // `limit: 37` and then `count` is a way to write 37.
        if (limited) return "count may not follow limit";
        break;
      default:
        return `unknown operator "${name}"`;
    }
  }
  return undefined;
}

export type PipeResult = { readonly ok: true; readonly value: unknown } | { readonly ok: false; readonly reason: string };

function field(row: unknown, name: string): unknown {
  if (!isPlainObject(row) || !hasOwn(row, name)) return undefined;
  const d = Object.getOwnPropertyDescriptor(row, name);
  return d && "value" in d ? d.value : undefined;
}

const isNothing = (v: unknown): boolean => v === undefined || v === null;

function compare(a: unknown, b: unknown): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  const sa = String(a);
  const sb = String(b);
  return sa < sb ? -1 : sa > sb ? 1 : 0;
}

/**
 * Applies a validated pipe. `state` supplies values for state-reference operands.
 * An unset state operand makes its comparison match everything (an unselected filter is no filter).
 */
export function applyPipe(input: unknown, pipe: readonly PipeOp[], state: { readonly [key: string]: unknown } = {}): PipeResult {
  const problem = checkPipe(pipe);
  if (problem) return { ok: false, reason: problem };
  let current: unknown = input;
  const operand = (o: Operand | undefined): { set: boolean; value: unknown } => {
    if (o === undefined) return { set: false, value: undefined };
    if (isStateRef(o)) return hasOwn(state, o.state) && state[o.state] !== undefined ? { set: true, value: state[o.state] } : { set: false, value: undefined };
    return { set: true, value: o };
  };
  for (const op of pipe) {
    if (!Array.isArray(current)) return { ok: false, reason: "operator applied to a non-array" };
    const rows: readonly unknown[] = current;
    if ("filter" in op) {
      const f = op.filter;
      const eq = operand(f.eq);
      const ne = operand(f.ne);
      const gte = operand(f.gte);
      const lte = operand(f.lte);
      current = rows.filter((row) => {
        // Not there and null are both no value, so `ne: null` leaves the rows that have one.
        const v = field(row, f.field) ?? null;
        if (eq.set && v !== eq.value) return false;
        if (ne.set && v === ne.value) return false;
        // A value that is not there is neither more nor less than anything.
        if ((gte.set || lte.set) && isNothing(v)) return false;
        if (gte.set && compare(v, gte.value) < 0) return false;
        if (lte.set && compare(v, lte.value) > 0) return false;
        if (f.in && !f.in.includes(v as JsonPrimitive)) return false;
        return true;
      });
    } else if ("sort" in op) {
      const { field: name, dir } = op.sort;
      const sign = dir === "desc" ? -1 : 1;
      // Stable sort with index tiebreak: deterministic across engines.
      current = rows
        .map((row, index) => ({ row, index }))
        .sort((a, b) => {
          const [x, y] = [field(a.row, name), field(b.row, name)];
          // Rows without a value come last, whichever way the rest is sorted.
          return Number(isNothing(x)) - Number(isNothing(y)) || (isNothing(x) ? 0 : sign * compare(x, y)) || a.index - b.index;
        })
        .map((e) => e.row);
    } else if ("limit" in op) {
      current = rows.slice(0, op.limit);
    } else if ("select" in op) {
      current = rows.map((row) => {
        const out: Record<string, unknown> = {};
        for (const name of op.select) {
          const v = field(row, name);
          if (v !== undefined) put(out, name, v);
        }
        return out;
      });
    } else if ("count" in op) {
      current = rows.length;
    } else {
      const name = "sum" in op ? op.sum : "avg" in op ? op.avg : "min" in op ? op.min : op.max;
      const numbers = rows.map((r) => field(r, name)).filter((v): v is number => typeof v === "number" && Number.isFinite(v));
      // Nothing matched: there is no total, and showing 0 would state one (PRD §8, as in SQL).
      if (numbers.length === 0) current = null;
      else if ("sum" in op) current = numbers.reduce((a, b) => a + b, 0);
      else if ("avg" in op) current = numbers.reduce((a, b) => a + b, 0) / numbers.length;
      else current = numbers.reduce((a, b) => ("min" in op ? Math.min(a, b) : Math.max(a, b)));
    }
  }
  return { ok: true, value: current };
}

/** Stands where a withheld value was, so that its use can be found without reading it. */
export const WITHHELD = {};

/**
 * True when a total over `rows` would depend on a withheld value. It looks at which fields the pipe
 * uses, never at the value: a total that came and went with the value would give the value away.
 */
export function usesWithheld(rows: readonly unknown[], pipe: readonly PipeOp[], state: { readonly [key: string]: unknown }): boolean {
  const names = pipe.flatMap((op) => ("filter" in op ? op.filter.field : "sort" in op ? op.sort.field : []));
  if (rows.some((row) => row === WITHHELD || names.some((name) => field(row, name) === WITHHELD))) return true;
  const total = String(Object.values(pipe[pipe.length - 1] ?? {})[0]);
  const counted = applyPipe(rows, pipe.slice(0, -1), state);
  return counted.ok && Array.isArray(counted.value) && counted.value.some((row) => field(row, total) === WITHHELD);
}
