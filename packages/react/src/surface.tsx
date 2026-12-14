import { checkSchema, diag, isActionRef, type Frame, type FrameNode } from "@parergon/core";
import { Component, useCallback, useId, useRef, useState, type ErrorInfo, type ReactNode } from "react";
import { useParergon } from "./provider.js";
import type { ActionState, CatalogEntry, ComponentRenderProps } from "./types.js";

interface BoundaryProps {
  readonly fallback: ReactNode;
  readonly onError: (error: unknown, info: ErrorInfo) => void;
  readonly resetKey: unknown;
  readonly children: ReactNode;
}

/** Per-component error boundary (P10): a failure is contained to its node and shown as text. */
class NodeBoundary extends Component<BoundaryProps, { failed: boolean; key: unknown }> {
  override state = { failed: false, key: this.props.resetKey };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  static getDerivedStateFromProps(props: BoundaryProps, state: { failed: boolean; key: unknown }) {
    return props.resetKey !== state.key ? { failed: false, key: props.resetKey } : null;
  }
  override componentDidCatch(error: unknown, info: ErrorInfo) {
    this.props.onError(error, info);
  }
  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function genericFallback(node: FrameNode): string {
  for (const key of ["title", "label", "caption", "text", "alt"]) {
    const v = node.props[key];
    if (typeof v === "string" && v.length > 0) return v;
  }
  return "";
}

function FallbackText({ text, reason }: { readonly text: string; readonly reason: "degraded" | "error" | "unknown" }) {
  return (
    <div className="prg-fallback" data-reason={reason}>
      {text || (reason === "unknown" ? "Unsupported content" : "This content could not be displayed")}
    </div>
  );
}

export interface SurfaceViewProps {
  readonly frame: Frame;
  readonly setState: (key: string, value: unknown) => void;
}

export function SurfaceView({ frame, setState }: SurfaceViewProps) {
  return (
    <div className="prg-surface" data-surface={frame.surfaceId}>
      <NodeView id={frame.rootId} frame={frame} setState={setState} />
    </div>
  );
}

type NodeProps = { readonly id: string; readonly frame: Frame; readonly setState: (key: string, value: unknown) => void };

/** Layout-neutral wrapper (display: contents) so hosts and tools can find a node's DOM by id. */
function NodeView(props: NodeProps): ReactNode {
  return (
    <div className="prg-node" data-prg-node={props.id} data-prg-type={props.frame.nodes[props.id]?.type}>
      <NodeBody {...props} />
    </div>
  );
}

function NodeBody({ id, frame, setState }: NodeProps): ReactNode {
  const { catalog, onDiagnostic } = useParergon();
  const node = frame.nodes[id];
  const reactId = useId();
  const actions = useNodeActions(node, frame.messageId);
  if (!node) return null;
  const entry = catalog[node.type] as CatalogEntry | undefined;
  const fallbackText = entry?.fallbackText ? safeFallback(entry, node) : genericFallback(node);

  if (!entry) return <FallbackText text={fallbackText} reason="unknown" />;
  if (node.status === "degraded") return <FallbackText text={fallbackText} reason="degraded" />;

  const children = node.children.map((childId) => <NodeView key={frame.nodes[childId]?.stateKey ?? childId} id={childId} frame={frame} setState={setState} />);
  if (node.status === "pending") {
    return (
      <div className="prg-pending" aria-busy="true" data-type={node.type}>
        <span className="prg-pending-label">{fallbackText || "Loading"}</span>
        {children}
      </div>
    );
  }

  const Impl = entry.component;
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
      resetKey={node}
      fallback={<FallbackText text={fallbackText} reason="error" />}
      onError={(error) =>
        onDiagnostic?.(diag("render.error", "error", `Component "${node.type}" failed to render: ${error instanceof Error ? error.name : "error"}`, { messageId: frame.messageId, surfaceId: frame.surfaceId, nodeId: node.id }))
      }
    >
      <Impl {...renderProps} />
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

/**
 * Host action controller (P08): pending/result/error states, optional host-supplied confirmation,
 * payload schema validation at dispatch, and an in-flight guard against double submission.
 */
function useNodeActions(node: FrameNode | undefined, messageId: string) {
  const { actions, onDiagnostic } = useParergon();
  const [states, setStates] = useState<{ readonly [prop: string]: ActionState }>({});
  const inFlight = useRef(new Set<string>());
  const counter = useRef(0);

  const update = useCallback((prop: string, state: ActionState) => setStates((s) => ({ ...s, [prop]: state })), []);

  return useCallback(
    (prop: string) => {
      const state = states[prop] ?? { status: "idle" as const };
      const ref = node?.props[prop];
      const host = isActionRef(ref) ? actions[ref.action] : undefined;
      const payload = isActionRef(ref) ? ref.payload : undefined;
      const confirmText = host?.confirm === undefined ? undefined : typeof host.confirm === "string" ? host.confirm : host.confirm(payload);
      const context = { messageId, ...(node ? { nodeId: node.id } : {}) };

      const dispatch = () => {
        if (!host || !node || !isActionRef(ref)) return;
        if (inFlight.current.has(prop)) return;
        if (host.schema) {
          const check = checkSchema(host.schema, payload);
          if (!check.ok) {
            onDiagnostic?.(diag("action.rejected", "error", `Action "${ref.action}" payload rejected`, context));
            update(prop, { status: "error", error: "This action could not be sent." });
            return;
          }
        }
        inFlight.current.add(prop);
        const actionId = `${node.stateKey}#${++counter.current}`;
        update(prop, { status: "pending" });
        Promise.resolve()
          .then(() => host.handler(payload, { actionId, messageId }))
          .then(
            (result) => update(prop, { status: "success", result }),
            (error: unknown) => {
              onDiagnostic?.(diag("action.failed", "error", `Action "${ref.action}" failed`, context));
              update(prop, { status: "error", error: error instanceof Error ? error.message : "Action failed" });
            },
          )
          .finally(() => inFlight.current.delete(prop));
      };

      return {
        state: host ? state : { status: "error" as const, error: "This action is not available." },
        run: () => {
          if (!host || state.status === "pending") return;
          if (confirmText !== undefined) update(prop, { status: "confirming" });
          else dispatch();
        },
        confirm: dispatch,
        cancel: () => update(prop, { status: "idle" }),
        ...(confirmText !== undefined ? { confirmText } : {}),
      };
    },
    [states, node, actions, messageId, onDiagnostic, update],
  );
}
