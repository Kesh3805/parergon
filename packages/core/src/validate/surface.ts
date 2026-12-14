/**
 * Surface validation (invariant S7): graph, component, binding, URL, action and budget rules.
 * Pure and deterministic: node ids are visited in sorted order so diagnostics are stable.
 */
import { checkPipe } from "../bindings/pipe.js";
import { parsePointer } from "../bindings/pointer.js";
import { containsBinding } from "../bindings/resolve.js";
import { diag, type Diagnostic } from "../protocol/diagnostics.js";
import { checkJsonValue, hasOwn, isActionRef, isBinding, isPlainObject, isStateRef, isValidId } from "../protocol/guards.js";
import type { Limits, Policy } from "../protocol/limits.js";
import type { ComponentNode, Surface } from "../protocol/types.js";
import { isBindableProp, type Registry } from "../registry/registry.js";
import { checkSchema } from "../registry/standard-schema.js";
import { checkUrl } from "./url.js";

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

  if (!isValidId(node.id, ctx.limits)) {
    out.push(diag("node.invalid", "error", "Invalid node id", where));
    return out;
  }
  if (node.id !== key) out.push(diag("node.id-mismatch", "error", "Node id does not match its key", where));
  if (typeof node.type !== "string" || !TYPE_PATTERN.test(node.type)) {
    out.push(diag("node.invalid", "error", "Invalid component type name", where));
    return out;
  }
  if (!isPlainObject(node.props)) {
    out.push(diag("node.invalid", "error", "props must be a plain object", where));
    return out;
  }
  const propProblem = checkJsonValue(node.props, ctx.limits, ctx.limits.maxPropDepth);
  if (propProblem) {
    const code = propProblem === "too deep" ? "props.too-deep" : propProblem === "string too long" ? "props.string-too-long" : "props.invalid";
    out.push(diag(code, "error", `Invalid props: ${propProblem}`, where));
    return out;
  }

  const definition = ctx.registry?.get(node.type);
  if (ctx.registry && !definition) {
    out.push(diag("component.unknown", "error", `Unknown component type "${node.type}"`, where));
    return out;
  }

  // Bindings: syntax always; placement only when a definition exists.
  for (const prop of Object.keys(node.props).sort()) {
    const value = node.props[prop];
    const pointers: Found[] = [];
    collectBindings(value, pointers);
    for (const found of pointers) {
      if (found.kind === "state") {
        if (!isValidId(found.ref, ctx.limits)) out.push(diag("binding.invalid-pointer", "error", "Invalid state key", { ...where, prop }));
        continue;
      }
      const parsed = parsePointer(found.ref);
      if (!parsed.ok) out.push(diag("binding.invalid-pointer", "error", `Invalid JSON Pointer: ${parsed.reason}`, { ...where, prop }));
      if (found.pipe !== undefined) {
        const problem = checkPipe(found.pipe);
        if (problem) out.push(diag("binding.invalid-pointer", "error", `Invalid pipe: ${problem}`, { ...where, prop }));
      }
    }
    if (prop === "stateKey" && !isValidId(value, ctx.limits)) {
      out.push(diag("props.invalid", "error", "stateKey must be a valid id", { ...where, prop }));
    }
    if (definition && pointers.length > 0 && !isBindableProp(definition, prop) && !(definition.actionProps ?? []).includes(prop)) {
      out.push(diag("binding.not-permitted", "error", `Prop "${prop}" may not be bound`, { ...where, prop }));
    }
  }

  if (!definition) return out;

  for (const prop of definition.requiresBinding ?? []) {
    if (hasOwn(node.props, prop) && !isBinding(node.props[prop])) {
      out.push(diag("binding.required", "error", `Prop "${prop}" must be bound to host data`, { ...where, prop }));
    }
  }

  for (const prop of definition.urlProps ?? []) {
    if (!hasOwn(node.props, prop)) continue;
    const value = node.props[prop];
    if (value === undefined || value === null) continue;
    if (isBinding(value)) {
      const originsConfigured = (ctx.policy?.url?.origins?.length ?? 0) > 0;
      if (!definition.allowBoundUrl || !originsConfigured) {
        out.push(diag("url.bound-not-permitted", "error", `URL prop "${prop}" may not be bound to data`, { ...where, prop }));
      }
      continue;
    }
    if (typeof value !== "string") {
      out.push(diag("url.unsafe", "error", `URL prop "${prop}" must be a string`, { ...where, prop }));
      continue;
    }
    const check = checkUrl(value, ctx.policy?.url, ctx.limits);
    if (!check.ok) out.push(diag("url.unsafe", "error", `Unsafe URL in "${prop}": ${check.reason}`, { ...where, prop }));
  }

  const registeredActions = ctx.policy?.actions ?? [];
  for (const prop of definition.actionProps ?? []) {
    if (!hasOwn(node.props, prop) || node.props[prop] === undefined) continue;
    const value = node.props[prop];
    if (!isActionRef(value)) {
      out.push(diag("action.invalid", "error", `Prop "${prop}" must be an action reference`, { ...where, prop }));
      continue;
    }
    if (!registeredActions.includes(value.action)) {
      out.push(diag("action.unknown", "error", `Action "${value.action}" is not registered by the host`, { ...where, prop }));
    }
  }

  // Literal-only nodes are schema-checked at commit (ADR-008); bound nodes at frame resolution.
  if (definition.props && !containsBinding(node.props)) {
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

/**
 * Validates a whole surface. `changed` limits per-node checks to those ids (graph checks always run in full).
 */
export function validateSurface(surface: Surface, ctx: ValidationContext, changed?: ReadonlySet<string>): SurfaceValidation {
  const diagnostics: Diagnostic[] = [];
  const base = ctx.messageId ? { messageId: ctx.messageId, surfaceId: surface.id } : { surfaceId: surface.id };
  const fail = (): SurfaceValidation => ({ ok: false, diagnostics, reachable: new Set(), orphans: [] });

  if (!isValidId(surface.id, ctx.limits)) {
    diagnostics.push(diag("surface.invalid", "error", "Invalid surface id", base));
    return fail();
  }
  if (!Number.isSafeInteger(surface.revision) || surface.revision < 0) {
    diagnostics.push(diag("surface.invalid", "error", "Invalid surface revision", base));
    return fail();
  }
  if (!isPlainObject(surface.nodes)) {
    diagnostics.push(diag("surface.invalid", "error", "nodes must be a plain object", base));
    return fail();
  }
  const ids = Object.keys(surface.nodes).sort();
  if (ids.length > ctx.limits.maxNodes) {
    diagnostics.push(diag("surface.too-many-nodes", "error", `Surface has ${ids.length} nodes (limit ${ctx.limits.maxNodes})`, base));
    return fail();
  }

  // Per-node checks.
  const nodes = surface.nodes as Record<string, ComponentNode>;
  for (const id of ids) {
    const node = nodes[id];
    if (!isPlainObject(node)) {
      diagnostics.push(diag("node.invalid", "error", "Node must be an object", { ...base, nodeId: id }));
      continue;
    }
    if (node.children !== undefined && (!Array.isArray(node.children) || !node.children.every((c) => typeof c === "string"))) {
      diagnostics.push(diag("node.invalid", "error", "children must be an array of ids", { ...base, nodeId: id }));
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
      diagnostics.push(diag("surface.too-many-children", "error", `Node has ${children.length} children (limit ${ctx.limits.maxChildren})`, { ...base, nodeId: id }));
      continue;
    }
    const definition = ctx.registry?.get(node.type);
    const permitted = definition?.children ?? (ctx.registry ? "none" : "any");
    if (permitted === "none" && children.length > 0) {
      diagnostics.push(diag("component.child-not-permitted", "error", `"${node.type}" does not accept children`, { ...base, nodeId: id }));
    }
    for (const child of children) {
      if (!hasOwn(nodes, child)) {
        diagnostics.push(diag("surface.dangling-child", "error", `Child "${child}" does not exist`, { ...base, nodeId: id }));
        continue;
      }
      if (child === id) {
        diagnostics.push(diag("surface.cycle", "error", "Node lists itself as a child", { ...base, nodeId: id }));
        continue;
      }
      const existing = parent.get(child);
      if (existing !== undefined) {
        diagnostics.push(diag("surface.multiple-parents", "error", `Node "${child}" has more than one parent`, { ...base, nodeId: child }));
        continue;
      }
      parent.set(child, id);
      if (Array.isArray(permitted)) {
        const childType = nodes[child]!.type;
        if (!permitted.includes(childType)) {
          diagnostics.push(diag("component.child-not-permitted", "error", `"${node.type}" does not accept "${childType}" children`, { ...base, nodeId: child }));
        }
      }
    }
  }
  if (!hasOwn(nodes, surface.rootId)) {
    diagnostics.push(diag("surface.root-missing", "error", "Root node does not exist", { ...base, nodeId: surface.rootId }));
  } else if (parent.has(surface.rootId)) {
    diagnostics.push(diag("surface.cycle", "error", "Root node has a parent", { ...base, nodeId: surface.rootId }));
  }
  if (diagnostics.some((d) => d.severity === "error")) return fail();

  // Depth-first walk from the root (unique parents ⇒ a tree unless a cycle exists).
  const visit = (start: string, seen: Set<string>): boolean => {
    const stack: Array<[string, number]> = [[start, 1]];
    while (stack.length > 0) {
      const [id, depth] = stack.pop()!;
      if (seen.has(id)) {
        diagnostics.push(diag("surface.cycle", "error", "Cycle detected", { ...base, nodeId: id }));
        return false;
      }
      seen.add(id);
      if (depth > ctx.limits.maxDepth) {
        diagnostics.push(diag("surface.too-deep", "error", `Surface deeper than ${ctx.limits.maxDepth}`, { ...base, nodeId: id }));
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
      diagnostics.push(diag("surface.cycle", "error", "Cycle among detached nodes", { ...base, nodeId: id }));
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
    if (!drop.has(id)) Object.defineProperty(nodes, id, { value: surface.nodes[id], enumerable: true, writable: true, configurable: true });
  }
  return { ...surface, nodes };
}
