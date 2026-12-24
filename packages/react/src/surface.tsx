import type { Frame } from "@parergon/core";
import { memo, useContext, useId, useRef, type ReactNode } from "react";
import { useNodeActions } from "./actions.js";
import { UnitContext, useArrival } from "./arrival.js";
import { fallbackOf, NodeBoundary, renderError, sameSubtree, type NodeProps } from "./node.js";
import { useParergon } from "./provider.js";
import { SOURCE_INSIDE, SourceLinesContext, useSourceLines } from "./sources.js";
import type { CatalogEntry, ComponentRenderProps } from "./types.js";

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
  const host = useParergon();
  const { catalog, onDiagnostic } = host;
  const node = frame.nodes[id];
  const reactId = useId();
  const actions = useNodeActions(node, frame.messageId, host);
  const line = useContext(SourceLinesContext)?.get(id);
  if (!node) return null;
  const entry = catalog[node.type] as CatalogEntry | undefined;
  const fallbackText = fallbackOf(entry, node);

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
