/**
 * Resolved frames (ADR-008, invariant S13): bindings resolved and resolved props checked,
 * deterministically and outside any renderer. Renderers only read frames.
 */
import { containsBinding, resolveProps, type BoundValue } from "../bindings/resolve.js";
import type { Diagnostic } from "../protocol/diagnostics.js";
import { diag } from "../protocol/diagnostics.js";
import type { ComponentNode, Message, Surface } from "../protocol/types.js";
import type { Registry } from "../registry/registry.js";
import { checkSchema } from "../registry/standard-schema.js";

export type NodeStatus = "ok" | "pending" | "degraded";

export interface FrameNode {
  readonly id: string;
  readonly type: string;
  /** Props with bindings replaced by host values. Never schema-transformed (R7). */
  readonly props: { readonly [key: string]: unknown };
  /** Reachable children only. */
  readonly children: readonly string[];
  readonly status: NodeStatus;
  readonly bindings: readonly BoundValue[];
  readonly diagnostics: readonly Diagnostic[];
  /** Local-state key; changes when node identity, type or stateVersion changes. */
  readonly stateKey: string;
  /** The surface node this frame node was derived from (identity used for memoisation). */
  readonly source: ComponentNode;
}

export interface Frame {
  readonly messageId: string;
  readonly surfaceId: string;
  readonly revision: number;
  readonly dataRevision: number;
  /** Version of the surface-local interaction state this frame was resolved against. */
  readonly stateVersion: number;
  /** Effective local state: declared defaults overlaid with values set by controls. */
  readonly state: { readonly [key: string]: unknown };
  readonly rootId: string;
  /** Nodes reachable from the root; staged nodes are excluded. */
  readonly nodes: { readonly [id: string]: FrameNode };
  readonly diagnostics: readonly Diagnostic[];
}

function hasBindings(node: ComponentNode): boolean {
  return containsBinding(node.props);
}

function resolveNode(node: ComponentNode, message: Message, surfaceId: string, registry: Registry | undefined, reachableChildren: readonly string[], state: { readonly [key: string]: unknown }): FrameNode {
  const context = { messageId: message.id, surfaceId, nodeId: node.id };
  const resolved = resolveProps(node.props, message.data, message.annotations, { surfaceId, nodeId: node.id }, state);
  const diagnostics: Diagnostic[] = resolved.diagnostics.map((d) => ({ ...d, messageId: message.id }));
  let status: NodeStatus = "ok";
  if (resolved.bindings.some((b) => b.state === "invalid")) status = "degraded";
  else if (resolved.bindings.some((b) => b.state === "loading")) status = "pending";

  const definition = registry?.get(node.type);
  if (status === "ok" && definition?.props && resolved.bindings.length > 0) {
    const check = checkSchema(definition.props, resolved.props);
    if (!check.ok) {
      status = "degraded";
      diagnostics.push(diag(check.async ? "props.async-schema" : "props.invalid", "error", check.async ? "Async schema" : `Resolved props failed schema: ${check.issues.join("; ")}`, context));
    }
  }
  const version = definition?.stateVersion ?? 0;
  return {
    id: node.id,
    type: node.type,
    props: resolved.props,
    children: reachableChildren,
    status,
    bindings: resolved.bindings,
    diagnostics,
    stateKey: `${message.id}/${surfaceId}/${node.id}/${node.type}@${version}`,
    source: node,
  };
}

/**
 * Computes the frame for a surface. With `previous`, nodes are reused when their source node is
 * unchanged and either data is unchanged or the node has no bindings (dirty-node recomputation).
 */
/**
 * Collects state defaults declared by controls: a node with a string `stateKey` prop and an optional
 * `defaultValue` (a literal or a data binding). Visited in sorted id order, first declaration wins.
 */
export function stateDefaults(message: Message, surface: Surface): { [key: string]: unknown } {
  const defaults: { [key: string]: unknown } = {};
  for (const id of Object.keys(surface.nodes).sort()) {
    const props = surface.nodes[id]!.props;
    const key = props["stateKey"];
    if (typeof key !== "string" || Object.prototype.hasOwnProperty.call(defaults, key)) continue;
    const resolved = resolveProps({ d: props["defaultValue"] }, message.data, message.annotations).props["d"];
    Object.defineProperty(defaults, key, { value: resolved, enumerable: true, writable: true, configurable: true });
  }
  return defaults;
}

export function computeFrame(
  message: Message,
  surface: Surface,
  registry: Registry | undefined,
  previous?: Frame,
  localState: { readonly [key: string]: unknown } = {},
  stateVersion = 0,
): Frame {
  const nodes: Record<string, FrameNode> = {};
  const diagnostics: Diagnostic[] = [];
  const state = { ...stateDefaults(message, surface), ...localState };
  const dataChanged = !previous || previous.dataRevision !== message.dataRevision || previous.stateVersion !== stateVersion;
  const stack = [surface.rootId];
  while (stack.length > 0) {
    const id = stack.pop()!;
    const node = surface.nodes[id];
    if (!node) continue;
    const children = node.children ?? [];
    const prior = previous?.nodes[id];
    const reusable = prior && prior.source === node && (!dataChanged || !hasBindings(node));
    const frameNode = reusable ? prior : resolveNode(node, message, surface.id, registry, children, state);
    Object.defineProperty(nodes, id, { value: frameNode, enumerable: true, writable: true, configurable: true });
    diagnostics.push(...frameNode.diagnostics);
    for (let i = children.length - 1; i >= 0; i--) stack.push(children[i]!);
  }
  return {
    messageId: message.id,
    surfaceId: surface.id,
    revision: surface.revision,
    dataRevision: message.dataRevision,
    stateVersion,
    state,
    rootId: surface.rootId,
    nodes,
    diagnostics,
  };
}
