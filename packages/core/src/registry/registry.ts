import type { StandardSchemaV1 } from "./standard-schema.js";

/**
 * A component definition is the renderer-neutral contract (PRD P03, §7). Renderers attach
 * implementations separately, keyed by `type`.
 */
export interface ComponentDefinition {
  readonly type: string;
  /** Bump when local interaction state becomes incompatible; state keyed by type@stateVersion resets. */
  readonly stateVersion?: number;
  readonly role?: "text" | "layout" | "data" | "interactive" | "media" | "planning";
  readonly description?: string;
  /** Prop schema, validated pass/fail and synchronously. */
  readonly props?: StandardSchemaV1;
  /** "none" (leaf), "any", or the list of permitted child types. Default "none". */
  readonly children?: "none" | "any" | readonly string[];
  /** Top-level props that may contain bindings; "*" for any. Default: none. */
  readonly bindable?: readonly string[] | "*";
  /** Props that, when present, must be bindings, never literals (data grounding, threat model T4). */
  readonly requiresBinding?: readonly string[];
  /** Props that are objects of bindings: every value in them must be one, never a literal. */
  readonly requiresBindings?: readonly string[];
  /** Props holding URLs, checked against the URL policy. */
  readonly urlProps?: readonly string[];
  /** Allow a URL prop to be bound to host data (only effective with a host origin allowlist). */
  readonly allowBoundUrl?: boolean;
  /** Props holding ActionRefs. */
  readonly actionProps?: readonly string[];
  /** Accessibility contract: which prop provides the accessible name, and whether a text alternative is mandatory. */
  readonly a11y?: { readonly nameProp?: string; readonly requiresTextAlternative?: boolean };
}

export interface Registry {
  readonly get: (type: string) => ComponentDefinition | undefined;
  readonly has: (type: string) => boolean;
  readonly types: readonly string[];
}

const TYPE_PATTERN = /^[A-Z][A-Za-z0-9]*$/;

export class RegistryError extends Error {
  override name = "RegistryError";
}

export function createRegistry(definitions: readonly ComponentDefinition[]): Registry {
  const map = new Map<string, ComponentDefinition>();
  for (const definition of definitions) {
    if (!TYPE_PATTERN.test(definition.type)) throw new RegistryError(`Invalid component type name: ${definition.type}`);
    if (map.has(definition.type)) throw new RegistryError(`Duplicate component type: ${definition.type}`);
    const requires = [...(definition.requiresBinding ?? []), ...(definition.requiresBindings ?? [])];
    const bindable = definition.bindable ?? [];
    for (const prop of requires) {
      if (bindable !== "*" && !bindable.includes(prop)) {
        throw new RegistryError(`${definition.type}: requiresBinding prop "${prop}" must also be bindable`);
      }
    }
    map.set(definition.type, Object.freeze({ ...definition }));
  }
  const types = Object.freeze([...map.keys()].sort());
  return Object.freeze({
    get: (type: string) => map.get(type),
    has: (type: string) => map.has(type),
    types,
  });
}

export function isBindableProp(definition: ComponentDefinition, prop: string): boolean {
  const bindable = definition.bindable;
  return bindable === "*" || (bindable !== undefined && bindable.includes(prop));
}
