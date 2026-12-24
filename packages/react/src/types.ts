import type { ActionRef, ComponentDefinition, Diagnostic, FrameNode, Policy, StandardSchemaV1 } from "@parergon/core";
import type { StandardProps, StandardType } from "@parergon/core/catalog";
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
  readonly action: (prop: string) => { readonly state: ActionState; readonly run: () => void; readonly cancel: () => void; readonly confirm: () => void; readonly confirmText?: string; /** The payload, when the words of the question were fixed before it was known. */ readonly sends?: { readonly [key: string]: unknown } | undefined };
  /** The id prefix for accessible relationships (labels, descriptions). */
  readonly idPrefix: string;
}

export interface CatalogEntry<P = Record<string, unknown>> {
  readonly definition: ComponentDefinition;
  readonly component: ComponentType<ComponentRenderProps<P>>;
  /** Plain-text alternative used when the component degrades or throws (P10). Left out, its title, label, caption or text stands in. */
  readonly fallbackText?: (props: P) => string;
}

/**
 * Types a component of your own for a catalog:
 * `{ ...defaultCatalog, Gauge: defineComponent<{ value: number }>({ definition, component }) }`.
 */
export function defineComponent<P>(entry: CatalogEntry<P>): CatalogEntry<never> {
  return entry as unknown as CatalogEntry<never>;
}

export type Catalog = { readonly [type: string]: CatalogEntry<never> };

/** Your own components for the types Parergon already knows, each given that type's props. */
export type OwnComponents = { readonly [T in StandardType]?: ComponentType<ComponentRenderProps<StandardProps<T>>> };

/**
 * A catalog that draws some of its types with your components:
 * `replaceComponents(defaultCatalog, { Kpi: ({ props }) => <Metric {...props} /> })`.
 * What each type means does not change: the same props are checked, the same figures must come from
 * your data, and automatic layout and what a model is told stay as they were.
 */
export function replaceComponents(catalog: Catalog, components: OwnComponents): Catalog {
  const next: { [type: string]: CatalogEntry<never> } = { ...catalog };
  for (const [type, component] of Object.entries(components)) {
    const entry = catalog[type];
    if (!entry) throw new Error(`replaceComponents: this catalog has no "${type}". Add one with defineComponent.`);
    if (component) next[type] = { ...entry, component: component as never };
  }
  return next;
}

export interface HostAction {
  /**
   * Executes the action. The host must still authorize server-side (PRD §11). Throw an Error to show
   * its message; return `{ message }` to show that instead of "Done". `actionId` is unique per attempt.
   */
  readonly handler: (payload: { readonly [key: string]: unknown } | undefined, context: { readonly actionId: string; readonly messageId: string }) => unknown;
  /** Payload schema, validated at dispatch (sync). */
  readonly schema?: StandardSchemaV1;
  /**
   * If set, the user must confirm before dispatch. Exactly what was confirmed is sent: if the payload
   * changes while the question is open, it closes. Throw an Error to refuse with a message instead.
   */
  readonly confirm?: string | ((payload: { readonly [key: string]: unknown } | undefined) => string);
}

export type Theme = "light" | "dark" | "system";

export type MarkdownRenderer = ComponentType<{ readonly text: string; readonly streaming: boolean }>;

export interface ProviderValue {
  readonly catalog: Catalog;
  /** Inline custom properties from the provider's brand, applied to each message root. */
  readonly brandStyle: CSSProperties | undefined;
  readonly brandName: string | undefined;
  readonly motion: "auto" | "none";
  readonly actions: { readonly [name: string]: HostAction };
  readonly policy: Policy;
  readonly theme: Theme;
  readonly onDiagnostic: ((d: Diagnostic) => void) | undefined;
  readonly Markdown: MarkdownRenderer;
}

export type { ActionRef };
