/**
 * Binding resolution with explicit value states (ADR-009).
 * 0, false and "" are always `present`. null is `null`. Absent is `missing`.
 */
import { diag, type Diagnostic } from "../protocol/diagnostics.js";
import { hasOwn, isBinding, isPlainObject, isStateRef } from "../protocol/guards.js";
import { put } from "../json/put.js";
import { applyPipe, usesWithheld, WITHHELD } from "./pipe.js";
import type { DataAnnotations } from "../protocol/types.js";
import { parsePointer, step } from "./pointer.js";

export type ValueState = "present" | "null" | "missing" | "loading" | "suppressed" | "invalid";

export type Resolution =
  | { readonly state: "present"; readonly value: unknown }
  | { readonly state: "null" }
  | { readonly state: "missing" }
  | { readonly state: "loading" }
  | { readonly state: "suppressed" }
  | { readonly state: "invalid"; readonly reason: string };

/** Longest annotated prefix of `pointer` (the pointer itself or an ancestor), if any. */
export function annotationFor(pointer: string, annotations: DataAnnotations | undefined): "loading" | "suppressed" | undefined {
  let best: string | undefined;
  // "" stands for everything, and every pointer starts with "/".
  for (const key of Object.keys(annotations ?? {})) if (`${pointer}/`.startsWith(`${key}/`) && key.length >= (best ?? "").length) best = key;
  return best === undefined ? undefined : annotations![best];
}

/** Copies `value` without what `tokens` points at. An array keeps its length: the item becomes null. With `mark`, that stands in its place. */
function without(value: unknown, tokens: readonly string[], mark?: unknown): unknown {
  const [token, ...rest] = tokens;
  if (token === undefined || step(value, token).kind !== "value") return value;
  const replace = (old: unknown): unknown => (rest.length === 0 ? (mark ?? null) : without(old, rest, mark));
  if (Array.isArray(value)) {
    const copy: unknown[] = value.slice();
    copy[Number(token)] = replace(copy[Number(token)]);
    return copy;
  }
  const copy: Record<string, unknown> = { ...(value as Record<string, unknown>) };
  if (rest.length === 0 && mark === undefined) delete copy[token];
  else put(copy, token, replace(copy[token]));
  return copy;
}

/** What is withheld inside a container, as pointers relative to it; with `loading`, what is still on its way too. */
const withheldIn = (pointer: string, annotations: DataAnnotations = {}, loading?: boolean) => Object.keys(annotations).flatMap((key) => ((loading || annotations[key] === "suppressed") && key.startsWith(pointer + "/") ? [key.slice(pointer.length)] : []));

/**
 * Suppression is a policy decision, so it must also hold when a binding targets an ancestor of the
 * suppressed value (a table bound to every row, say): the value is taken out of the container.
 */
function redact(value: unknown, pointer: string, annotations: DataAnnotations | undefined, mark?: unknown): unknown {
  return withheldIn(pointer, annotations).reduce((out, key) => {
    const below = parsePointer(key);
    return below.ok ? without(out, below.tokens, mark) : out;
  }, value);
}

/** Resolves a pointer. Suppressed values inside a resolved container are removed from it. */
export function resolvePointer(root: unknown, pointer: string, annotations?: DataAnnotations): Resolution {
  const resolution = lookUp(root, pointer, annotations);
  return resolution.state === "present" ? { state: "present", value: redact(resolution.value, pointer, annotations) } : resolution;
}

const stateFor = (value: unknown): Resolution => (value === undefined ? { state: "missing" } : value === null ? { state: "null" } : { state: "present", value });

/** What is at a pointer, with nothing taken out of it. For the engine: what is shown goes through `resolvePointer`. @internal */
export function lookUp(root: unknown, pointer: string, annotations?: DataAnnotations): Resolution {
  const parsed = parsePointer(pointer);
  if (!parsed.ok) return { state: "invalid", reason: parsed.reason };
  const annotated = annotationFor(pointer, annotations);
  if (annotated) return { state: annotated };

  let current: unknown = root;
  for (const token of parsed.tokens) {
    const result = step(current, token);
    if (result.kind === "invalid") return { state: "invalid", reason: result.reason };
    if (result.kind === "missing") return { state: "missing" };
    current = result.value;
  }
  return stateFor(current);
}

export interface BoundValue {
  /** Location of the binding inside props, as a JSON Pointer relative to props. */
  readonly propPointer: string;
  readonly dataPointer: string;
  readonly state: ValueState;
  /** Where values were taken out of it or are still loading, relative to `dataPointer`: a figure worked out from the rest would be wrong. */
  readonly withheld?: readonly string[];
}

export interface ResolvedProps {
  readonly props: { readonly [key: string]: unknown };
  readonly bindings: readonly BoundValue[];
  readonly diagnostics: readonly Diagnostic[];
}

const escapeToken = (t: string): string => t.replace(/~/g, "~0").replace(/\//g, "~1");

const valueFor = (resolution: Resolution): unknown => (resolution.state === "present" ? resolution.value : resolution.state === "null" ? null : undefined);

/**
 * Replaces every Binding inside props with its resolved value. Non-present states become
 * `undefined` (or `null` for null) and are reported in `bindings` so renderers can show
 * loading/suppressed/missing distinctly. Diagnostics never include values.
 */
export function resolveProps(
  props: { readonly [key: string]: unknown },
  data: unknown,
  annotations?: DataAnnotations,
  context: { readonly nodeId?: string; readonly surfaceId?: string } = {},
  state: { readonly [key: string]: unknown } = {},
): ResolvedProps {
  const bindings: BoundValue[] = [];
  const diagnostics: Diagnostic[] = [];

  const visit = (value: unknown, pointer: string): unknown => {
    if (isStateRef(value)) {
      const set = hasOwn(state, value.state) && state[value.state] !== undefined;
      bindings.push({ propPointer: pointer, dataPointer: `state:${value.state}`, state: set ? (state[value.state] === null ? "null" : "present") : "missing" });
      return set ? state[value.state] : undefined;
    }
    if (isBinding(value)) {
      let resolution = resolvePointer(data, value.path, annotations);
      if (value.pipe && resolution.state === "present") {
        const piped = applyPipe(resolution.value, value.pipe, state);
        const raw = lookUp(data, value.path);
        // A total that rests on a suppressed value is neither shown (it leaks the value) nor
        // recomputed without it (it would be wrong): the result is suppressed too.
        const hidden = raw.state === "present" && raw.value !== resolution.value && piped.ok && !Array.isArray(piped.value);
        if (hidden && usesWithheld(redact(raw.value, value.path, annotations, WITHHELD) as unknown[], value.pipe, state)) resolution = { state: "suppressed" };
        else resolution = !piped.ok
          ? { state: "invalid", reason: piped.reason }
          : stateFor(piped.value);
      }
      bindings.push({ propPointer: pointer, dataPointer: value.path, state: resolution.state, ...(annotations && { withheld: withheldIn(value.path, annotations, true) }) });
      if (resolution.state === "invalid") {
        diagnostics.push(diag("value.invalid", "error", `Binding could not be resolved: ${resolution.reason}`, { ...context, pointer: value.path, prop: pointer }));
      } else if (resolution.state === "missing") {
        diagnostics.push(diag("value.missing", "warning", "Bound value is missing", { ...context, pointer: value.path, prop: pointer }));
      }
      return valueFor(resolution);
    }
    if (Array.isArray(value)) return value.map((item, i) => visit(item, `${pointer}/${i}`));
    if (isPlainObject(value)) {
      const out: Record<string, unknown> = {};
      for (const key of Object.keys(value)) {
        put(out, key, visit(value[key], `${pointer}/${escapeToken(key)}`));
      }
      return out;
    }
    return value;
  };

  // Prop by prop: an object of props that happens to look like a binding is still an object of props.
  const resolved: { [key: string]: unknown } = {};
  for (const key of Object.keys(props)) put(resolved, key, visit(props[key], `/${escapeToken(key)}`));
  return { props: resolved, bindings, diagnostics };
}

/** True if any Binding or StateRef appears anywhere inside `value`. */
export function containsBinding(value: unknown): boolean {
  if (isBinding(value) || isStateRef(value)) return true;
  if (Array.isArray(value)) return value.some(containsBinding);
  if (isPlainObject(value)) return Object.values(value).some(containsBinding);
  return false;
}
