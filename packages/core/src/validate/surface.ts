/**
 * Surface validation (invariant S7): graph, component, binding, URL, action and budget rules.
 * Pure and deterministic: node ids are visited in sorted order so diagnostics are stable.
 */
import { checkPipe } from "../bindings/pipe.js";
import { parsePointer } from "../bindings/pointer.js";
import { containsBinding } from "../bindings/resolve.js";
import { diag, type Diagnostic, type DiagnosticCode } from "../protocol/diagnostics.js";
import { checkJsonValue, hasOwn, isActionRef, isBinding, isPlainObject, isStateRef, isValidId } from "../protocol/guards.js";
import { put } from "../json/put.js";
import type { Limits, Policy } from "../protocol/limits.js";
import type { ComponentNode, Surface } from "../protocol/types.js";
import { isBindableProp, type Registry } from "../registry/registry.js";
import { checkSchema } from "../registry/standard-schema.js";
import { checkUrl } from "./url.js";
import { CALC_OPS, CALCULATION, isTerm, MAX_TERMS } from "../calc/index.js";

export interface ValidationContext {
  readonly limits: Limits;
  readonly registry?: Registry | undefined;
  readonly policy?: Policy | undefined;
  /** Stream open: unreachable nodes are staged rather than reported for removal (ADR-005). */
  readonly allowStaged: boolean;
  readonly messageId?: string | undefined;
}

export interface SurfaceValidation {
  readonly ok: boolean;
  readonly diagnostics: readonly Diagnostic[];
  /** Node ids reachable from the root. */
  readonly reachable: ReadonlySet<string>;
  /** Unreachable node ids, sorted. Staged while streaming, removed otherwise. */
  readonly orphans: readonly string[];
}

const TYPE_PATTERN = /^[A-Z][A-Za-z0-9]*$/;

interface Found {
  readonly kind: "binding" | "state";
  readonly ref: string;
  readonly pipe?: unknown;
}

function collectBindings(value: unknown, out: Found[]): void {
  if (isStateRef(value)) {
    out.push({ kind: "state", ref: value.state });
    return;
  }
  if (isBinding(value)) {
    out.push(value.pipe === undefined ? { kind: "binding", ref: value.path } : { kind: "binding", ref: value.path, pipe: value.pipe });
    return;
  }
  if (Array.isArray(value)) for (const item of value) collectBindings(item, out);
  else if (isPlainObject(value)) for (const key of Object.keys(value)) collectBindings(value[key], out);
}

/** Validates one node's own shape and props (not its position in the graph). */
export function validateNode(node: ComponentNode, key: string, surfaceId: string, ctx: ValidationContext): Diagnostic[] {
  const out: Diagnostic[] = [];
  const at = { messageId: ctx.messageId, surfaceId, nodeId: key };
  const where = Object.fromEntries(Object.entries(at).filter(([, v]) => v !== undefined)) as { surfaceId: string; nodeId: string; messageId?: string };
  const bad = (code: DiagnosticCode, message: string, prop?: string) => void out.push(diag(code, "error", message, prop === undefined ? where : { ...where, prop }));

  if (!isValidId(node.id, ctx.limits)) {
    bad("node.invalid", "Invalid node id");
    return out;
  }
  if (node.id !== key) bad("node.id-mismatch", "Node id does not match its key");
  if (typeof node.type !== "string" || !TYPE_PATTERN.test(node.type)) {
    bad("node.invalid", "Invalid component type name");
    return out;
  }
  if (!isPlainObject(node.props)) {
    bad("node.invalid", "props must be a plain object");
    return out;
  }
  const propProblem = checkJsonValue(node.props, ctx.limits, ctx.limits.maxPropDepth);
  if (propProblem) {
    const code = propProblem === "too deep" ? "props.too-deep" : propProblem === "string too long" ? "props.string-too-long" : "props.invalid";
    bad(code, `Invalid props: ${propProblem}`);
    return out;
  }

  const definition = ctx.registry?.get(node.type);
  if (ctx.registry && !definition) {
    bad("component.unknown", `Unknown component type "${node.type}"`);
    return out;
  }

  // Bindings: syntax always; placement only when a definition exists.
  for (const prop of Object.keys(node.props).sort()) {
    const value = node.props[prop];
    const pointers: Found[] = [];
    collectBindings(value, pointers);
    for (const found of pointers) {
      if (found.kind === "state") {
        if (!isValidId(found.ref, ctx.limits)) bad("binding.invalid-pointer", "Invalid state key", prop);
        continue;
      }
      const parsed = parsePointer(found.ref);
      if (!parsed.ok) bad("binding.invalid-pointer", `Invalid JSON Pointer: ${parsed.reason}`, prop);
      if (found.pipe !== undefined) {
        const problem = checkPipe(found.pipe);
        if (problem) bad("binding.invalid-pointer", `Invalid pipe: ${problem}`, prop);
      }
    }
    if ((prop === "stateKey" || prop === "selectKey") && !isValidId(value, ctx.limits)) {
      bad("props.invalid", `${prop} must be a valid id`, prop);
    }
    if (definition && pointers.length > 0 && !isBindableProp(definition, prop) && !(definition.actionProps ?? []).includes(prop)) {
      bad("binding.not-permitted", `Prop "${prop}" may not be bound. ${node.type} can bind: ${String(definition.bindable ?? "").replaceAll(",", ", ") || "nothing"}`, prop);
    }
  }

  if (node.type === CALCULATION) {
    // Every figure in it comes from the host's data or from the reader: the model writes the sum, never a number in it.
    const terms = node.props["terms"];
    const list = Array.isArray(terms) ? terms : [];
    if (!(CALC_OPS as readonly unknown[]).includes(node.props["how"])) bad("props.invalid", `how must be one of ${CALC_OPS.join(", ")}`, "how");
    else if (list.length < 2 || list.length > MAX_TERMS) bad("props.invalid", `A calculation takes 2 to ${MAX_TERMS} terms`, "terms");
    else if (!list.every((t) => isPlainObject(t) && isTerm(t["value"]))) bad("binding.required", "Every term must be bound to data or to state", "terms");
    else if (["add", "subtract", "min", "max"].includes(node.props["how"] as string) && new Set(list.map((t) => (t as Record<string, unknown>)["unit"] ?? node.props["unit"])).size > 1) {
      bad("props.invalid", "Terms that are added, taken away or compared must share a unit", "terms");
    }
  }

  if (rescales(node.props, ctx.policy?.cents)) bad("props.invalid", '"/100" divides by a hundred: its field must be named as cents, or be in policy.cents');

  if (!definition) return out;

  for (const prop of definition.requiresBinding ?? []) {
    if (hasOwn(node.props, prop) && !isBinding(node.props[prop])) {
      bad("binding.required", `Prop "${prop}" must be bound to host data`, prop);
    }
  }

  for (const prop of definition.requiresBindings ?? []) {
    const values = node.props[prop];
    if (values !== undefined && (!isPlainObject(values) || isBinding(values) || !Object.values(values).every(isBinding))) {
      bad("binding.required", `Every value in "${prop}" must be bound to host data`, prop);
    }
  }

  for (const prop of definition.urlProps ?? []) {
    if (!hasOwn(node.props, prop)) continue;
    const value = node.props[prop];
    if (value === undefined || value === null) continue;
    if (isBinding(value)) {
      const originsConfigured = (ctx.policy?.url?.origins?.length ?? 0) > 0;
      if (!definition.allowBoundUrl || !originsConfigured) {
        bad("url.bound-not-permitted", `URL prop "${prop}" may not be bound to data`, prop);
      }
      continue;
    }
    if (typeof value !== "string") {
      bad("url.unsafe", `URL prop "${prop}" must be a string`, prop);
      continue;
    }
    const check = checkUrl(value, ctx.policy?.url, ctx.limits);
    if (!check.ok) bad("url.unsafe", `Unsafe URL in "${prop}": ${check.reason}`, prop);
  }

  const registeredActions = ctx.policy?.actions ?? [];
  for (const prop of definition.actionProps ?? []) {
    if (!hasOwn(node.props, prop) || node.props[prop] === undefined) continue;
    const value = node.props[prop];
    if (!isActionRef(value)) {
      bad("action.invalid", `Prop "${prop}" must be an action reference`, prop);
      continue;
    }
    if (!registeredActions.includes(value.action)) {
      bad("action.unknown", `Action "${value.action}" is not in policy.actions`, prop);
    }
  }

  // Literal-only nodes are schema-checked at commit (ADR-008); bound nodes at frame resolution.
  if (definition.props && !Object.values(node.props).some(containsBinding)) {
    const result = checkSchema(definition.props, node.props);
    if (!result.ok) {
      out.push(
        result.async
          ? diag("props.async-schema", "error", "Component prop schemas must validate synchronously", where)
          : diag("props.invalid", "error", `Props failed schema: ${result.issues.join("; ")}`, where),
      );
    }
  }
  return out;
}

const CENTS = /(^|[^a-z])cents$|[a-z]Cents$/;
/** Props that name the field, or fields, drawn in the unit beside them. */
const FIELD = /^(key|value|y|goal|low|high|left|right|actual|expected|amountKey|(price)?(before|after))$/i;
/** Bound props that are not a figure in that unit: rows, or a count. */
const LIST = /^(data|rows|items|parts|options|defaultSelected|now)$/;

/**
 * True when a unit would divide a figure that nothing says is in cents. The plan writes the unit, so
 * on its word alone $1,482,000 could be drawn as $14,820. Nor may one be divided twice.
 */
function rescales(o: unknown, cents: readonly string[] = []): boolean {
  if (Array.isArray(o)) return o.some((v) => rescales(v, cents));
  if (!isPlainObject(o) || isBinding(o)) return false;
  const inCents = (v: unknown): boolean => {
    if (Array.isArray(v)) return v.every(inCents);
    const added = isBinding(v) ? Object.values(v.pipe?.at(-1) ?? {})[0] : v;
    const name = isBinding(v) && typeof added !== "string" ? v.path.split("/").pop() : added;
    return typeof name === "string" && (CENTS.test(name) || cents.includes(name));
  };
  const wrong = (unit: unknown, figures: readonly unknown[]) =>
    typeof unit === "string" && unit.endsWith("/100") && (unit.endsWith("/100/100") || !figures.length || !(/^(multiply|divide)$/.test(o["how"] as string) ? figures.some(inCents) : figures.every(inCents)));
  const { terms, units } = o;
  const of = o["values"] ?? o["factors"];
  return (
    wrong(o["unit"], Array.isArray(terms) ? terms.map((t) => (t as Record<string, unknown> | null)?.["value"]) : Object.entries(o).flatMap(([k, v]) => ((isBinding(v) ? LIST.test(k) || (k === "second" && o["how"] === "per") : !(k === "by" ? !o["value"] : FIELD.test(k))) ? [] : [v]))) ||
    wrong(o["changeUnit"], [o["change"]]) ||
    (isPlainObject(units) && Object.entries(units).some(([k, unit]) => wrong(unit, [isPlainObject(of) ? of[k] : undefined]))) ||
    Object.values(o).some((v) => rescales(v, cents))
  );
}

/**
 * Validates a whole surface. `changed` limits per-node checks to those ids (graph checks always run in full).
 */
export function validateSurface(surface: Surface, ctx: ValidationContext, changed?: ReadonlySet<string>): SurfaceValidation {
  const diagnostics: Diagnostic[] = [];
  const base = ctx.messageId ? { messageId: ctx.messageId, surfaceId: surface.id } : { surfaceId: surface.id };
  const bad = (code: DiagnosticCode, message: string, nodeId?: string) => void diagnostics.push(diag(code, "error", message, nodeId === undefined ? base : { ...base, nodeId }));
  const fail = (): SurfaceValidation => ({ ok: false, diagnostics, reachable: new Set(), orphans: [] });

  if (!isValidId(surface.id, ctx.limits)) {
    bad("surface.invalid", "Invalid surface id");
    return fail();
  }
  if (!Number.isSafeInteger(surface.revision) || surface.revision < 0) {
    bad("surface.invalid", "Invalid surface revision");
    return fail();
  }
  if (!isPlainObject(surface.nodes)) {
    bad("surface.invalid", "nodes must be a plain object");
    return fail();
  }
  const ids = Object.keys(surface.nodes).sort();
  if (ids.length > ctx.limits.maxNodes) {
    bad("surface.too-many-nodes", `Surface has ${ids.length} nodes (limit ${ctx.limits.maxNodes})`);
    return fail();
  }

  // Per-node checks.
  const nodes = surface.nodes as Record<string, ComponentNode>;
  for (const id of ids) {
    const node = nodes[id];
    if (!isPlainObject(node)) {
      bad("node.invalid", "Node must be an object", id);
      continue;
    }
    if (node.children !== undefined && (!Array.isArray(node.children) || !node.children.every((c) => typeof c === "string"))) {
      bad("node.invalid", "children must be an array of ids", id);
      continue;
    }
    if (!changed || changed.has(id)) diagnostics.push(...validateNode(node, id, surface.id, ctx));
  }
  if (diagnostics.some((d) => d.severity === "error")) return fail();

  // Graph checks: dangling refs, single parent, child permissions.
  const parent = new Map<string, string>();
  for (const id of ids) {
    const node = nodes[id]!;
    const children = node.children ?? [];
    if (children.length > ctx.limits.maxChildren) {
      bad("surface.too-many-children", `Node has ${children.length} children (limit ${ctx.limits.maxChildren})`, id);
      continue;
    }
    const definition = ctx.registry?.get(node.type);
    const permitted = definition?.children ?? (ctx.registry ? "none" : "any");
    if (permitted === "none" && children.length > 0) {
      bad("component.child-not-permitted", `"${node.type}" does not accept children`, id);
    }
    for (const child of children) {
      if (!hasOwn(nodes, child)) {
        bad("surface.dangling-child", `Child "${child}" does not exist`, id);
        continue;
      }
      if (child === id) {
        bad("surface.cycle", "Node lists itself as a child", id);
        continue;
      }
      const existing = parent.get(child);
      if (existing !== undefined) {
        bad("surface.multiple-parents", `Node "${child}" has more than one parent`, child);
        continue;
      }
      parent.set(child, id);
      if (Array.isArray(permitted)) {
        const childType = nodes[child]!.type;
        if (!permitted.includes(childType)) {
          bad("component.child-not-permitted", `"${node.type}" does not accept "${childType}" children`, child);
        }
      }
    }
  }
  if (!hasOwn(nodes, surface.rootId)) {
    bad("surface.root-missing", "Root node does not exist", surface.rootId);
  } else if (parent.has(surface.rootId)) {
    bad("surface.cycle", "Root node has a parent", surface.rootId);
  }
  if (diagnostics.some((d) => d.severity === "error")) return fail();

  // Depth-first walk from the root (unique parents ⇒ a tree unless a cycle exists).
  const visit = (start: string, seen: Set<string>): boolean => {
    const stack: Array<[string, number]> = [[start, 1]];
    while (stack.length > 0) {
      const [id, depth] = stack.pop()!;
      if (seen.has(id)) {
        bad("surface.cycle", "Cycle detected", id);
        return false;
      }
      seen.add(id);
      if (depth > ctx.limits.maxDepth) {
        bad("surface.too-deep", `Surface deeper than ${ctx.limits.maxDepth}`, id);
        return false;
      }
      const children = nodes[id]!.children ?? [];
      for (let i = children.length - 1; i >= 0; i--) stack.push([children[i]!, depth + 1]);
    }
    return true;
  };

  const reachable = new Set<string>();
  if (!visit(surface.rootId, reachable)) return fail();

  // Detached subtrees: walk from parentless nodes; anything left unvisited is on a cycle.
  const detached = new Set<string>();
  for (const id of ids) {
    if (!reachable.has(id) && !parent.has(id) && !visit(id, detached)) return fail();
  }
  const orphans = ids.filter((id) => !reachable.has(id));
  for (const id of orphans) {
    if (!detached.has(id)) {
      bad("surface.cycle", "Cycle among detached nodes", id);
      return fail();
    }
  }
  if (orphans.length > 0 && ctx.allowStaged) {
    diagnostics.push(diag("surface.orphan-staged", "info", `${orphans.length} detached node(s) staged until attached or message end`, base));
  }
  return { ok: true, diagnostics, reachable, orphans };
}

/** Returns a copy of the surface without the given node ids. */
export function withoutNodes(surface: Surface, remove: readonly string[]): Surface {
  if (remove.length === 0) return surface;
  const drop = new Set(remove);
  const nodes: Record<string, ComponentNode> = {};
  for (const id of Object.keys(surface.nodes)) {
    if (!drop.has(id)) put(nodes, id, surface.nodes[id]);
  }
  return { ...surface, nodes };
}
