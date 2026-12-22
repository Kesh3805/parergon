import { diag, type Frame, type FrameNode } from "@parergon/core";
import { Component, memo, useContext, useId, useRef, type ErrorInfo, type ReactNode } from "react";
import { useNodeActions } from "./actions.js";
import { UnitContext, useArrival } from "./arrival.js";
import { useParergon } from "./provider.js";
import { SOURCE_INSIDE, SourceLinesContext, useSourceLines } from "./sources.js";
import type { CatalogEntry, ComponentRenderProps } from "./types.js";

interface BoundaryProps {
  readonly fallback: ReactNode;
  readonly onError: (error: unknown, info: ErrorInfo) => void;
  /** The failed component is tried again when any of these changes. */
  readonly resetKeys: readonly unknown[];
  readonly children: ReactNode;
}

export const renderError = (type: string, error: unknown, at?: Parameters<typeof diag>[3]) => diag("render.error", "error", `Component "${type}" failed to render: ${error instanceof Error ? error.name : "error"}`, at);

/** Per-component error boundary (P10): a failure is contained to its node and shown as text. */
export class NodeBoundary extends Component<BoundaryProps, { failed: boolean; keys: readonly unknown[] }> {
  override state = { failed: false, keys: this.props.resetKeys };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  static getDerivedStateFromProps(props: BoundaryProps, state: { failed: boolean; keys: readonly unknown[] }) {
    return props.resetKeys.some((k, i) => k !== state.keys[i]) ? { failed: false, keys: props.resetKeys } : null;
  }
  override componentDidCatch(error: unknown, info: ErrorInfo) {
    this.props.onError(error, info);
  }
  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function genericFallback(node: FrameNode): string {
  return ["title", "label", "caption", "text", "alt"].map((key) => node.props[key]).find((v): v is string => typeof v === "string" && v !== "") ?? "";
}

function FallbackText({ text, reason }: { readonly text: string; readonly reason: "degraded" | "error" | "unknown" }) {
  return (
    <div className="prg-fallback" data-reason={reason}>
      {text ? <span className="prg-fallback-text">{text}</span> : null}
      <span>{reason === "unknown" ? "This kind of content is not supported here." : "This could not be shown."}</span>
    </div>
  );
}

export interface SurfaceViewProps {
  readonly frame: Frame;
  readonly setState: (key: string, value: unknown) => void;
}

export function SurfaceView({ frame, setState }: SurfaceViewProps) {
  const { registry } = useParergon();
  const lines = useSourceLines(frame, registry);
  return (
    <div className="prg-surface" data-surface={frame.surfaceId}>
      <SourceLinesContext.Provider value={lines}>
        <NodeView id={frame.rootId} frame={frame} setState={setState} />
      </SourceLinesContext.Provider>
    </div>
  );
}

type NodeProps = { readonly id: string; readonly frame: Frame; readonly setState: (key: string, value: unknown) => void };

/** What is already known about the two frames last compared: each level asks about everything below it. */
let compared: { a: Frame; b: Frame; same: Map<string, boolean> } | undefined;

/**
 * True when nothing under a node changed. The engine keeps a node's reference while what it shows
 * is unchanged, so one streamed update re-renders only the changed node and its ancestors.
 */
function sameSubtree(prev: NodeProps, next: NodeProps): boolean {
  if (prev.id !== next.id || prev.setState !== next.setState) return false;
  const a = prev.frame;
  const b = next.frame;
  if (a === b) return true;
  if (a.messageId !== b.messageId || a.surfaceId !== b.surfaceId || a.state !== b.state) return false;
  if (compared?.a !== a || compared.b !== b) compared = { a, b, same: new Map() };
  const { same } = compared;
  const visit = (id: string): boolean => {
    const known = same.get(id) ?? (a.nodes[id] === b.nodes[id] && (a.nodes[id]?.children ?? []).every(visit));
    same.set(id, known);
    return known;
  };
  return visit(next.id);
}

/** Layout-neutral wrapper (display: contents) so hosts and tools can find a node's DOM by id. */
const NodeView = memo(function NodeView(props: NodeProps): ReactNode {
  const node = props.frame.nodes[props.id];
  const ref = useRef<HTMLDivElement>(null);
  const unit = useArrival(ref, node?.type, node?.status === "pending");
  return (
    <div ref={ref} className="prg-node" data-prg-node={props.id} data-prg-type={node?.type}>
      <UnitContext.Provider value={unit}>
        <NodeBody {...props} />
      </UnitContext.Provider>
    </div>
  );
}, sameSubtree);

function NodeBody({ id, frame, setState }: NodeProps): ReactNode {
  const { catalog, onDiagnostic } = useParergon();
  const node = frame.nodes[id];
  const reactId = useId();
  const actions = useNodeActions(node, frame.messageId);
  const line = useContext(SourceLinesContext)?.get(id);
  if (!node) return null;
  const entry = catalog[node.type] as CatalogEntry | undefined;
  const fallbackText = entry?.fallbackText ? safeFallback(entry, node) : genericFallback(node);

  if (!entry || node.status === "degraded") return <FallbackText text={fallbackText} reason={entry ? "degraded" : "unknown"} />;

  const children: ReactNode[] = node.children.map((childId) => <NodeView key={frame.nodes[childId]?.stateKey ?? childId} id={childId} frame={frame} setState={setState} />);
  if (node.status === "pending") {
    return (
      <div className="prg-pending" aria-busy="true" data-type={node.type}>
        <span className="prg-pending-label">{fallbackText || "Loading"}</span>
        {children}
      </div>
    );
  }

  const Impl = entry.component;
  const source = line ? <p key="prg-from" className="prg-from">{line}</p> : null;
  const inside = SOURCE_INSIDE.has(node.type);
  if (inside && source) children.push(source);
  const renderProps: ComponentRenderProps = {
    node,
    props: node.props as Record<string, unknown>,
    children,
    state: { get: (key) => frame.state[key], set: setState },
    action: actions,
    idPrefix: `prg${reactId.replace(/[^A-Za-z0-9_-]/g, "")}-${node.id}`,
  };
  return (
    <NodeBoundary
      resetKeys={[node, frame.state, Impl]}
      fallback={<FallbackText text={fallbackText} reason="error" />}
      onError={(error) =>
        onDiagnostic?.(renderError(node.type, error, { messageId: frame.messageId, surfaceId: frame.surfaceId, nodeId: node.id }))
      }
    >
      <Impl {...renderProps} />
      {inside ? null : source}
    </NodeBoundary>
  );
}

function safeFallback(entry: CatalogEntry, node: FrameNode): string {
  try {
    return entry.fallbackText!(node.props as Record<string, unknown>);
  } catch {
    return genericFallback(node);
  }
}
