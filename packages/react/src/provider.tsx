import { createRegistry, type Diagnostic, type Policy, type Registry, type UrlPolicy } from "@parergon/core";
import { loadDynamicParts } from "./catalog/later.js";
import { createContext, lazy, Suspense, useContext, useEffect, useMemo, useRef, type LazyExoticComponent, type ReactNode } from "react";
import { defaultCatalog } from "./catalog/index.js";
import { PlainText } from "./plain-text.js";
import { brandStyle, type Brand } from "./brand.js";
import type { Catalog, HostAction, MarkdownRenderer, ProviderValue, Theme } from "./types.js";

let LazyMarkdown: LazyExoticComponent<MarkdownRenderer>;
/** React keeps a failed load for good, so a new one takes its place and the next text to be drawn tries again. */
const load = () => {
  LazyMarkdown = lazy(() =>
    import("./markdown/index.js").then((m) => ({ default: m.Markdown })).catch((error: unknown) => {
      load();
      throw error;
    }),
  );
};
load();

/** Default Markdown: lazy-loaded; readable plain text while the module loads (PC-1). */
const DefaultMarkdown: MarkdownRenderer = ({ text, streaming }) => (
  <Suspense fallback={<PlainText text={text} streaming={streaming} />}>
    <LazyMarkdown text={text} streaming={streaming} />
  </Suspense>
);

const registries = new WeakMap<Catalog, Registry>();

/**
 * The core registry for a catalogue (cached per catalogue object). Pass the same one to
 * `createEngineStore({ registry })` so streaming validation and rendering agree.
 */
export function registryFromCatalog(catalog: Catalog): Registry {
  let registry = registries.get(catalog);
  if (!registry) {
    registry = createRegistry(Object.values(catalog).map((entry) => entry.definition));
    registries.set(catalog, registry);
  }
  return registry;
}

const ParergonContext = createContext<(ProviderValue & { readonly registry: Registry }) | null>(null);

export interface ParergonProviderProps {
  readonly children?: ReactNode;
  readonly theme?: Theme;
  /** Component catalog. Defaults to the built-in catalog; spread it to extend. */
  readonly registry?: Catalog;
  readonly actions?: { readonly [name: string]: HostAction };
  readonly url?: UrlPolicy;
  /** Fields of your data that hold money in cents, such as `["amount"]`, when their names do not say so. As `policy.cents`. */
  readonly cents?: readonly string[];
  readonly onDiagnostic?: (d: Diagnostic) => void;
  /** Replace the Markdown renderer (e.g. a pre-loaded one for SSR). */
  readonly markdown?: MarkdownRenderer;
  /** A branded theme: token overrides for light and dark. See `brands` and `checkBrand` in `@parergon/react/brand`. */
  readonly brand?: Brand;
  /**
   * How blocks that land while an answer streams arrive. "auto" (default): they settle in, and
   * charts draw themselves, unless the reader prefers reduced motion. "none": they simply appear.
   */
  readonly motion?: "auto" | "none";
}

export function ParergonProvider({ children, theme = "system", registry, actions, url, cents, onDiagnostic, markdown, brand, motion = "auto" }: ParergonProviderProps) {
  const catalog = registry ?? defaultCatalog;
  // Policy identity depends on content, not object identity, so inline props don't invalidate caches.
  const actionKey = Object.keys(actions ?? {}).sort().join("\u0000");
  const rest = JSON.stringify({ url, cents });
  const policy = useMemo<Policy>(() => ({ actions: actionKey === "" ? [] : actionKey.split("\u0000"), ...(JSON.parse(rest) as Policy) }), [actionKey, rest]);
  // Hosts usually pass these inline. Nodes read the latest ones when they act, so a new function
  // each render does not re-render every component on the page.
  const latest = useRef({ actions, onDiagnostic });
  useEffect(() => {
    latest.current = { actions, onDiagnostic };
  });
  // The parts of the catalog that load on demand are asked for now, before any answer needs them.
  useEffect(() => void loadDynamicParts(), []);
  // Each is looked up as it is used, so what a node holds is never an older one. One just added is not in `latest` until this render is over.
  const stableActions = useMemo(
    () => Object.defineProperties({}, Object.fromEntries((policy.actions ?? []).map((name) => [name, { enumerable: true, get: () => latest.current.actions?.[name] ?? actions?.[name] }]))) as { readonly [name: string]: HostAction },
    [policy],
  );
  const report = useMemo(() => (d: Diagnostic) => latest.current.onDiagnostic?.(d), []);
  // Brand identity depends on content, like the policy, so an inline brand object is cheap.
  const brandKey = brand ? JSON.stringify(brand) : "";
  const branded = useMemo(() => (brandKey ? (JSON.parse(brandKey) as Brand) : undefined), [brandKey]);
  const value = useMemo(
    () => ({ catalog, registry: registryFromCatalog(catalog), actions: stableActions, policy, theme, onDiagnostic: report, Markdown: markdown ?? DefaultMarkdown, brandStyle: brandStyle(branded), brandName: branded?.name, motion }),
    [catalog, stableActions, policy, theme, report, markdown, branded, motion],
  );
  return <ParergonContext.Provider value={value}>{children}</ParergonContext.Provider>;
}

let fallback: ReturnType<typeof useParergon> | undefined;
const fallbackValue = () => {
  void loadDynamicParts();
  return (fallback ??= { catalog: defaultCatalog, registry: registryFromCatalog(defaultCatalog), actions: {}, policy: { actions: [] }, theme: "system", Markdown: DefaultMarkdown, motion: "auto" } as unknown as ReturnType<typeof useParergon>);
};

/** Provider value; a provider is optional (defaults: built-in catalog, no actions, system theme). */
export function useParergon(): ProviderValue & { readonly registry: Registry } {
  return useContext(ParergonContext) ?? fallbackValue();
}
