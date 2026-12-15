import type { ActionRef, ComponentDefinition, Diagnostic, FrameNode, Policy, StandardSchemaV1 } from "@parergon/core";
import type { ComponentType, ReactNode, CSSProperties } from "react";

export type ActionStatus = "idle" | "confirming" | "pending" | "success" | "error";

export interface ActionState {
  readonly status: ActionStatus;
  readonly result?: unknown;
  readonly error?: string;
}

/** Everything a catalog implementation receives. Implementations never see raw specs or bindings. */
export interface ComponentRenderProps<P = Record<string, unknown>> {
  readonly node: FrameNode;
  /** Resolved props (bindings replaced by host values). */
  readonly props: P;
  /** Rendered reachable children, in order. */
  readonly children: readonly ReactNode[];
  /** Surface-local interaction state. */
  readonly state: {
    readonly get: (key: string) => unknown;
    readonly set: (key: string, value: unknown) => void;
  };
  /** Dispatch a host-registered action referenced by an ActionRef prop. */
  readonly action: (prop: string) => { readonly state: ActionState; readonly run: () => void; readonly cancel: () => void; readonly confirm: () => void; readonly confirmText?: string };
  /** The id prefix for accessible relationships (labels, descriptions). */
  readonly idPrefix: string;
}

export interface CatalogEntry<P = Record<string, unknown>> {
  readonly definition: ComponentDefinition;
  readonly component: ComponentType<ComponentRenderProps<P>>;
  /** Plain-text alternative used when the component degrades or throws (P10). */
  readonly fallbackText?: (props: P) => string;
}

export type Catalog = { readonly [type: string]: CatalogEntry<never> };

export interface HostAction {
  /** Executes the action. The host must still authorize server-side (PRD §11). */
  readonly handler: (payload: { readonly [key: string]: unknown } | undefined, context: { readonly actionId: string; readonly messageId: string }) => unknown;
  /** Payload schema, validated at dispatch (sync). */
  readonly schema?: StandardSchemaV1;
  /** If set, the user must confirm before dispatch. */
  readonly confirm?: string | ((payload: { readonly [key: string]: unknown } | undefined) => string);
}

export type Theme = "light" | "dark" | "system";

export type MarkdownRenderer = ComponentType<{ readonly text: string; readonly streaming: boolean }>;

export interface ProviderValue {
  readonly catalog: Catalog;
  /** Inline custom properties from the provider's brand, applied to each message root. */
  readonly brandStyle: CSSProperties | undefined;
  readonly brandName: string | undefined;
  readonly actions: { readonly [name: string]: HostAction };
  readonly policy: Policy;
  readonly theme: Theme;
  readonly onDiagnostic: ((d: Diagnostic) => void) | undefined;
  readonly Markdown: MarkdownRenderer;
}

export type { ActionRef };
