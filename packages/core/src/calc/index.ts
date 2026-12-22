/**
 * Linked calculations: a figure worked out from others, in the open. A Calculation names how
 * (add, subtract, multiply, divide, min, max) and its terms; every term is host data or local
 * state (a control's value or another calculation's), never a number the model typed. Its result
 * becomes local state under its stateKey, so calculations chain into a graph and anything that
 * reads state follows them. Nothing is evaluated: the operations are a closed list, terms are
 * bounded, and a loop leaves the calculations in it blank instead of guessing.
 */
import { resolveProps } from "../bindings/resolve.js";
import { diag, type Diagnostic } from "../protocol/diagnostics.js";
import { isBinding, isPlainObject, isStateRef } from "../protocol/guards.js";
import { put } from "../json/put.js";
import type { ComponentNode, DataAnnotations, Surface } from "../protocol/types.js";

export const CALCULATION = "Calculation";
export const CALC_OPS = ["add", "subtract", "multiply", "divide", "min", "max"] as const;
export type CalcOp = (typeof CALC_OPS)[number];
export const MAX_TERMS = 8;

/** The figure, or which term stopped it and why. */
export type Worked = { readonly ok: true; readonly value: number } | { readonly ok: false; readonly term: number; readonly reason: "missing" | "not-a-number" | "zero" | "too-large" };

/** Works one step out. A switch counts as 1 when on and 0 when off, so it can include a cost or leave it out. */
export function calculate(how: CalcOp, values: readonly unknown[]): Worked {
  const n: number[] = [];
  for (const [term, v] of values.entries()) {
    const x = typeof v === "boolean" ? +v : v;
    if (x === undefined || x === null) return { ok: false, term, reason: "missing" };
    if (typeof x !== "number" || !Number.isFinite(x)) return { ok: false, term, reason: "not-a-number" };
    if (how === "divide" && term > 0 && x === 0) return { ok: false, term, reason: "zero" };
    n.push(x);
  }
  const [first = 0, ...rest] = n;
  const value =
    how === "min" ? Math.min(...n) : how === "max" ? Math.max(...n) : rest.reduce((a, b) => (how === "add" ? a + b : how === "subtract" ? a - b : how === "multiply" ? a * b : a / b), first);
  // 0.1 + 0.2 is 0.3 to anyone reading it.
  return Number.isFinite(value) ? { ok: true, value: Number(value.toPrecision(12)) } : { ok: false, term: n.length - 1, reason: "too-large" };
}

/** The terms of a Calculation node, if it is one that can be worked out. */
export function termsOf(node: ComponentNode | undefined): readonly unknown[] | undefined {
  const p = node?.props;
  const terms = p?.["terms"];
  return node?.type === CALCULATION && typeof p!["stateKey"] === "string" && (CALC_OPS as readonly unknown[]).includes(p!["how"]) && Array.isArray(terms) && terms.length <= MAX_TERMS
    ? terms.map((t) => (isPlainObject(t) ? t["value"] : undefined))
    : undefined;
}

/** Why a term may not stand in a calculation: only data and state can. */
export const isTerm = (v: unknown) => isBinding(v) || isStateRef(v);

function stateRefs(value: unknown, out: Set<string>): Set<string> {
  if (isStateRef(value)) out.add(value.state);
  else if (Array.isArray(value)) for (const v of value) stateRefs(v, out);
  else if (isPlainObject(value)) for (const v of Object.values(value)) stateRefs(v, out);
  return out;
}

/** Where a term's figure came from when it is not the app's data: a control still where the plan put it, or as the reader set it. */
export type Given = "suggested" | "chosen" | undefined;

/**
 * Adds every calculation's result to `state`, each after those it reads. Returns the ids of the
 * calculations that could not be ordered (they read each other in a loop, or share a key), and for
 * each that rests on a control, where its terms came from. `origin` says it for a control's key.
 */
export function deriveState(
  surface: Surface,
  data: unknown,
  annotations: DataAnnotations | undefined,
  state: { [key: string]: unknown },
  origin: (key: string) => Given = () => undefined,
): { readonly blank: ReadonlySet<string>; readonly given: ReadonlyMap<string, readonly Given[]>; readonly diagnostics: readonly Diagnostic[] } {
  const owner = new Map<string, string>();
  const reads = new Map<string, Set<string>>();
  const blank = new Set<string>();
  const given = new Map<string, readonly Given[]>();
  const diagnostics: Diagnostic[] = [];
  const at = (nodeId: string) => ({ surfaceId: surface.id, nodeId });
  for (const id of Object.keys(surface.nodes).sort()) {
    const node = surface.nodes[id]!;
    const terms = termsOf(node);
    if (!terms) continue;
    const key = node.props["stateKey"] as string;
    if (owner.has(key)) {
      blank.add(id);
      diagnostics.push(diag("calc.duplicate-key", "error", `Another calculation already gives "${key}"`, at(id)));
    } else {
      owner.set(key, id);
      reads.set(id, stateRefs(terms, new Set()));
    }
  }
  // Kahn's order: a calculation is worked out once all it reads are.
  const done = new Set<string>();
  for (let moved = true; moved; ) {
    moved = false;
    for (const [id, keys] of reads) {
      if (done.has(id) || [...keys].some((k) => owner.has(k) && !done.has(owner.get(k)!))) continue;
      const node = surface.nodes[id]!;
      const terms = termsOf(node)!;
      // What a calculation rests on, whatever reads it rests on too.
      const from = terms.map((t) => {
        if (!isStateRef(t)) return undefined;
        const below = owner.has(t.state) ? given.get(owner.get(t.state)!) : [origin(t.state)];
        return below?.find((g) => g === "suggested") ?? below?.find((g) => g);
      });
      if (from.some((g) => g)) given.set(id, from);
      const values = resolveProps({ t: terms }, data, annotations, {}, state).props["t"] as unknown[];
      const worked = calculate(node.props["how"] as CalcOp, values);
      put(state, node.props["stateKey"] as string, worked.ok ? worked.value : undefined);
      done.add(id);
      moved = true;
    }
  }
  for (const id of reads.keys()) {
    if (done.has(id)) continue;
    blank.add(id);
    put(state, surface.nodes[id]!.props["stateKey"] as string, undefined);
    diagnostics.push(diag("calc.cycle", "error", "This calculation depends on itself, through the ones it reads", at(id)));
  }
  return { blank, given, diagnostics };
}
