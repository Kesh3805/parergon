/**
 * Resolved frames (ADR-008, invariant S13): bindings resolved and resolved props checked,
 * deterministically and outside any renderer. Renderers only read frames.
 */
import { lookUp, resolveProps, type BoundValue } from "../bindings/resolve.js";
import type { Diagnostic } from "../protocol/diagnostics.js";
import { diag } from "../protocol/diagnostics.js";
import { structuralEqual } from "../json/equal.js";
import { hasOwn, isBinding } from "../protocol/guards.js";
import { put } from "../json/put.js";
import { DEFAULT_LIMITS, type Limits, type Policy } from "../protocol/limits.js";
import type { ComponentNode, Message, Surface } from "../protocol/types.js";
import type { Registry } from "../registry/registry.js";
import { checkSchema } from "../registry/standard-schema.js";
import { checkUrl } from "../validate/url.js";
import { deriveState, type Given } from "../calc/index.js";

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
  /** For a calculation that rests on controls: whether each term is still as the plan suggested, or was chosen by the reader. */
  readonly given?: readonly Given[];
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

/** What a frame was resolved with, besides the surface and message themselves. */
export interface FrameContext {
  readonly registry?: Registry | undefined;
  readonly policy?: Policy | undefined;
  readonly limits?: Limits | undefined;
  /** Values set by controls. Pass the same object while nothing changed. */
  readonly state?: { readonly [key: string]: unknown } | undefined;
  readonly stateVersion?: number | undefined;
}

interface FrameInputs {
  readonly surface: Surface;
  readonly data: unknown;
  readonly annotations: unknown;
  readonly context: FrameContext;
}

/** Kept beside frames, not on them: revision counters repeat across snapshots, identities do not. */
const inputs = new WeakMap<Frame, FrameInputs>();

/** True when recomputing would give the same frame. Compares what went in, not revision counters. */
export function isFrameCurrent(frame: Frame, message: Message, surface: Surface, context: FrameContext): boolean {
  const from = inputs.get(frame);
  return (
    !!from &&
    frame.messageId === message.id &&
    frame.dataRevision === message.dataRevision &&
    from.surface === surface &&
    from.data === message.data &&
    from.annotations === message.annotations &&
    from.context.registry === context.registry &&
    from.context.policy === context.policy &&
    from.context.state === context.state &&
    frame.stateVersion === (context.stateVersion ?? 0)
  );
}

function resolveNode(node: ComponentNode, message: Message, surfaceId: string, { registry, policy, limits = DEFAULT_LIMITS }: FrameContext, reachableChildren: readonly string[], state: { readonly [key: string]: unknown }): FrameNode {
  const context = { messageId: message.id, surfaceId, nodeId: node.id };
  const resolved = resolveProps(node.props, message.data, message.annotations, { surfaceId, nodeId: node.id }, state);
  const diagnostics: Diagnostic[] = resolved.diagnostics.map((d) => ({ ...d, messageId: message.id }));
  let status: NodeStatus = "ok";
  if (resolved.bindings.some((b) => b.state === "invalid")) status = "degraded";
  else if (resolved.bindings.some((b) => b.state === "loading")) status = "pending";

  const definition = registry?.get(node.type);
  // Issue texts come from the schema library and may quote values, so only the props are named.
  if (status === "ok" && definition?.props && resolved.bindings.length > 0) {
    const check = checkSchema(definition.props, resolved.props);
    if (!check.ok) {
      status = "degraded";
      diagnostics.push(diag(check.async ? "props.async-schema" : "props.invalid", "error", check.async ? "Async schema" : `Missing or of the wrong type: ${check.props.join(", ")}`, context));
    }
  }
  // A bound URL is only known now, so this is where the URL policy applies to it (threat model T2).
  for (const prop of definition?.urlProps ?? []) {
    const url = resolved.props[prop];
    if (status !== "ok" || !isBinding(node.props[prop]) || url === undefined || url === null) continue;
    const check = typeof url === "string" ? checkUrl(url, policy?.url, limits) : { ok: false };
    if (!check.ok) {
      status = "degraded";
      diagnostics.push(diag("url.unsafe", "error", `Bound URL in "${prop}" is not allowed`, { ...context, prop }));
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
 * Collects state defaults: a control's `stateKey` with its optional `defaultValue`, and a shared
 * selection's `selectKey` with its optional `defaultSelected` (each a literal or a data binding).
 * Visited in sorted id order; the first declaration with a value wins.
 * `typed` is told the keys whose value is the plan's own, and not the app's data.
 */
export function stateDefaults(message: Message, surface: Surface, typed?: Set<string>): { [key: string]: unknown } {
  // No inherited names, or a key called "toString" would seem to be taken.
  const defaults: { [key: string]: unknown } = Object.create(null) as { [key: string]: unknown };
  for (const id of Object.keys(surface.nodes).sort()) {
    const props = surface.nodes[id]!.props;
    for (const [keyProp, valueProp] of [["stateKey", "defaultValue"], ["selectKey", "defaultSelected"]] as const) {
      const key = props[keyProp];
      if (typeof key !== "string" || defaults[key] !== undefined) continue;
      // One that gives no value does not claim the key: a later one may start it.
      put(defaults, key, resolveProps({ d: props[valueProp] }, message.data, message.annotations).props["d"]);
      if (!isBinding(props[valueProp])) typed?.add(key);
    }
  }
  return defaults;
}

/**
 * Computes the frame for a surface. With `previous`, a node keeps its identity while it would show
 * the same thing: an equal source node whose bindings resolve to equal values. `state` is kept the
 * same way. A renderer can therefore skip a node by comparing references.
 */
export function computeFrame(message: Message, surface: Surface, context: FrameContext = {}, previous?: Frame): Frame {
  const nodes: Record<string, FrameNode> = {};
  const diagnostics: Diagnostic[] = [];
  const stateVersion = context.stateVersion ?? 0;
  const prior = previous?.messageId === message.id && previous.surfaceId === surface.id ? previous : undefined;
  const from = prior && inputs.get(prior);
  const typed = new Set<string>();
  const nextState = { ...stateDefaults(message, surface, typed), ...context.state };
  // Calculations are worked out here, once, before anything reads them: a change moves them all together.
  const derived = deriveState(surface, message.data, message.annotations, nextState, (key) => (hasOwn(context.state ?? {}, key) ? "chosen" : typed.has(key) ? "suggested" : undefined));
  const state = prior && structuralEqual(prior.state, nextState) ? prior.state : nextState;
  const sameRules = !!from && from.context.registry === context.registry && from.context.policy === context.policy;
  const sameRest = !!from && from.annotations === message.annotations && prior!.state === state;
  const stack = [surface.rootId];
  while (stack.length > 0) {
    const id = stack.pop()!;
    const node = surface.nodes[id];
    if (!node) continue;
    const children = node.children ?? [];
    const before = prior?.nodes[id];
    const unchanged = before && structuralEqual(before.source, node) ? before : undefined;
    let frameNode = unchanged;
    // Compared without taking withheld values out, which costs more than it would save.
    if (!unchanged || !sameRules || (sameRest ? unchanged.bindings.some((b) => !b.dataPointer.startsWith("state:") && !structuralEqual(lookUp(from!.data, b.dataPointer), lookUp(message.data, b.dataPointer))) : unchanged.bindings.length > 0)) {
      const resolvedNode = resolveNode(node, message, surface.id, context, children, state);
      const given = derived.given.get(id);
      const next: FrameNode = derived.blank.has(id)
        ? { ...resolvedNode, status: "degraded", diagnostics: [...resolvedNode.diagnostics, ...derived.diagnostics.filter((d) => d.nodeId === id).map((d) => ({ ...d, messageId: message.id }))] }
        : given
          ? { ...resolvedNode, given }
          : resolvedNode;
      const shows = (n: FrameNode): unknown => [n.status, n.stateKey, n.bindings, n.props, n.diagnostics, n.given];
      if (!unchanged || !structuralEqual(shows(unchanged), shows(next))) frameNode = next;
    }
    put(nodes, id, frameNode);
    diagnostics.push(...frameNode!.diagnostics);
    for (let i = children.length - 1; i >= 0; i--) stack.push(children[i]!);
  }
  const frame: Frame = {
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
  inputs.set(frame, { surface, data: message.data, annotations: message.annotations, context });
  return frame;
}
