import type { InputSignal, Signal, Type } from "@angular/core";
import { createRegistry, type ComponentDefinition, type Frame, type FrameNode, type Registry } from "@parergon/core";
import { formatNumber, standardDefinitions, type StandardProps, type StandardType } from "@parergon/core/catalog";
import type { ActionHandle } from "./actions.js";

/** What a component of a catalog is given. It never sees the raw answer or a pointer, only what they came to. */
export interface PrgPart<P = Readonly<Record<string, unknown>>> {
  readonly node: FrameNode;
  /** Props with every binding replaced by the app's value. */
  readonly props: P;
  /** The ids of its children, in order. `<prg-children [part]="part()" />` draws them. */
  readonly children: readonly string[];
  /** The surface's local state: what controls write, and bindings to `{ "state": … }` read. */
  readonly state: {
    readonly get: (key: string) => unknown;
    readonly set: (key: string, value: unknown) => void;
  };
  /** Runs an action the app registered, named by a prop such as `onPress`. */
  readonly action: (prop: string) => ActionHandle;
  /** Starts every element id this component needs, so that one answer can be on a page twice. */
  readonly idPrefix: string;
  /** Whether the answer is still arriving. */
  readonly streaming: boolean;
  /** The surface the component is in, as it is now. */
  readonly frame: Signal<Frame>;
}

/** A component of a catalog takes one input, `part`. */
export interface PrgPartComponent<P> {
  readonly part: InputSignal<PrgPart<P>>;
}

export interface CatalogEntry {
  /** What the model may write, and how it is checked. */
  readonly definition: ComponentDefinition;
  /** Draws it. Left out only by the built-in types, which `<parergon-message>` draws itself. */
  readonly component?: Type<unknown>;
  /** Words that stand in when it cannot be drawn. Left out: its title, label, caption or text. */
  readonly fallbackText?: (props: Readonly<Record<string, unknown>>) => string;
}
export type Catalog = { readonly [type: string]: CatalogEntry };

/**
 * Types a component of your own for a catalog:
 * `{ ...defaultCatalog, Seats: defineComponent<{ value: number }>({ definition, component: Seats }) }`.
 */
export function defineComponent<P>(entry: { readonly definition: ComponentDefinition; readonly component: Type<PrgPartComponent<P>>; readonly fallbackText?: (props: P) => string }): CatalogEntry {
  return entry as unknown as CatalogEntry;
}

/** Your own components for the types Parergon already knows, each given that type's props. */
export type OwnComponents = { readonly [T in StandardType]?: Type<PrgPartComponent<StandardProps<T>>> };

/**
 * A catalog that draws some of its types with your components: `replaceComponents(defaultCatalog, { Kpi: Metric })`.
 * What each type means does not change: the same props are checked, the same figures must come from your
 * data, and automatic layout and what a model is told stay as they were.
 */
export function replaceComponents(catalog: Catalog, components: OwnComponents): Catalog {
  const next: { [type: string]: CatalogEntry } = { ...catalog };
  for (const [type, component] of Object.entries(components)) {
    const entry = catalog[type];
    if (!entry) throw new Error(`replaceComponents: this catalog has no "${type}". Add one with defineComponent.`);
    if (component) next[type] = { ...entry, component };
  }
  return next;
}

type Words = { readonly [key: string]: string | undefined };
const fallbacks: { readonly [type: string]: CatalogEntry["fallbackText"] } = {
  Kpi: ({ label, value, unit }) => (typeof value === "number" ? `${label ?? ""}: ${formatNumber(value, unit as string | undefined)}`.replace(/^: /, "") : ((label as string | undefined) ?? "")),
  Callout: (p) => [(p as Words)["title"], (p as Words)["text"]].filter(Boolean).join(": "),
  Tabs: (p) => (p["labels"] as string[]).join(", "),
  CodeBlock: (p) => p["code"] as string,
  Image: (p) => p["alt"] as string,
};

/** The built-in catalog: the same 39 types as React's. Spread it to add your own. */
export const defaultCatalog: Catalog = Object.freeze(
  Object.fromEntries(Object.values(standardDefinitions).map((definition: ComponentDefinition) => [definition.type, { definition, ...(fallbacks[definition.type] ? { fallbackText: fallbacks[definition.type] } : {}) }])),
) as Catalog;

const registries = new WeakMap<Catalog, Registry>();
/**
 * The definitions of a catalog as core checks them, one per catalog object. Give the same one to
 * `createEngineStore({ registry })`, so that what a stream may bring and what is drawn agree.
 */
export function registryFromCatalog(catalog: Catalog): Registry {
  let registry = registries.get(catalog);
  if (!registry) registries.set(catalog, (registry = createRegistry(Object.values(catalog).map((entry) => entry.definition))));
  return registry;
}
/** The built-in catalog's registry, for a store. */
export const standardRegistry: Registry = registryFromCatalog(defaultCatalog);

const NAMES = ["title", "label", "caption", "text", "alt"];
/** Words for a component that cannot be drawn. One whose own words fail has its name. */
export function fallbackText(entry: CatalogEntry | undefined, node: FrameNode): string {
  try {
    if (entry?.fallbackText) return entry.fallbackText(node.props) || "";
  } catch {
    // Its props did not hold what it needs.
  }
  return NAMES.map((key) => node.props[key]).find((v): v is string => typeof v === "string" && v !== "") ?? "";
}
