/** What drawing one node needs, whoever draws it: our own components or an app's (`headless.tsx`). */
import { diag, type Frame, type FrameNode } from "@parergon/core";
import { Component, type ErrorInfo, type ReactNode } from "react";
import type { CatalogEntry } from "./types.js";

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

export type NodeProps = { readonly id: string; readonly frame: Frame; readonly setState: (key: string, value: unknown) => void };

/** What is already known about the two frames last compared: each level asks about everything below it. */
let compared: { a: Frame; b: Frame; same: Map<string, boolean> } | undefined;

/**
 * True when nothing under a node changed. The engine keeps a node's reference while what it shows
 * is unchanged, so one streamed update re-renders only the changed node and its ancestors.
 */
export function sameSubtree(prev: NodeProps, next: NodeProps): boolean {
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

/** The words that stand in for a node that cannot be drawn. */
export function fallbackOf(entry: CatalogEntry | undefined, node: FrameNode): string {
  try {
    return entry?.fallbackText?.(node.props as Record<string, unknown>) ?? genericFallback(node);
  } catch {
    return genericFallback(node);
  }
}
