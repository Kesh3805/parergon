import { createRegistry, type Diagnostic, type Policy, type Registry, type UrlPolicy } from "@parergon/core";
import { loadDynamicParts } from "./catalog/later.js";
import { createContext, lazy, Suspense, useContext, useEffect, useMemo, useRef, type ReactNode } from "react";
import { defaultCatalog } from "./catalog/index.js";
import { PlainText } from "./plain-text.js";
import { brandStyle, type Brand } from "./brand.js";
import type { Catalog, HostAction, MarkdownRenderer, ProviderValue, Theme } from "./types.js";

const LazyMarkdown = lazy(() => import("./markdown/index.js").then((m) => ({ default: m.Markdown })));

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
  readonly onDiagnostic?: (d: Diagnostic) => void;
  /** Replace the Markdown renderer (e.g. a pre-loaded one for SSR). */
  readonly markdown?: MarkdownRenderer;
  /** A branded theme: token overrides for light and dark. See `brands` and `checkBrand`. */
  readonly brand?: Brand;
  /**
   * How blocks that land while an answer streams arrive. "auto" (default): they settle in, and
   * charts draw themselves, unless the reader prefers reduced motion. "none": they simply appear.
   */
  readonly motion?: "auto" | "none";
}

export function ParergonProvider({ children, theme = "system", registry, actions, url, onDiagnostic, markdown, brand, motion = "auto" }: ParergonProviderProps) {
  const catalog = registry ?? defaultCatalog;
  // Policy identity depends on content, not object identity, so inline props don't invalidate caches.
  const actionKey = Object.keys(actions ?? {}).sort().join("\u0000");
  const urlKey = url ? JSON.stringify(url) : "";
  const policy = useMemo<Policy>(
    () => ({ actions: actionKey === "" ? [] : actionKey.split("\u0000"), ...(urlKey ? { url: JSON.parse(urlKey) as UrlPolicy } : {}) }),
    [actionKey, urlKey],
  );
  // Hosts usually pass these inline. Nodes read the latest ones when they act, so a new function
  // each render does not re-render every component on the page.
  const latest = useRef({ actions, onDiagnostic });
  useEffect(() => {
    latest.current = { actions, onDiagnostic };
  });
  // The parts of the catalog that load on demand are asked for now, before any answer needs them.
  useEffect(() => void loadDynamicParts(), []);
  const stableActions = useMemo(() => {
    const entry = (name: string): HostAction => ({
      get handler() {
        return latest.current.actions![name]!.handler;
      },
      get schema() {
        return latest.current.actions?.[name]?.schema as NonNullable<HostAction["schema"]>;
      },
      get confirm() {
        return latest.current.actions?.[name]?.confirm as NonNullable<HostAction["confirm"]>;
      },
    });
    return Object.fromEntries(actionKey === "" ? [] : actionKey.split("\u0000").map((name) => [name, entry(name)]));
  }, [actionKey]);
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

const fallbackValue = (() => {
  let cached: (ProviderValue & { readonly registry: Registry }) | undefined;
  return () => {
    void loadDynamicParts();
    cached ??= {
      catalog: defaultCatalog,
      registry: registryFromCatalog(defaultCatalog),
      actions: {},
      policy: { actions: [] },
      theme: "system",
      onDiagnostic: undefined,
      Markdown: DefaultMarkdown,
      brandStyle: undefined,
      brandName: undefined,
      motion: "auto",
    };
    return cached;
  };
})();

/** Provider value; a provider is optional (defaults: built-in catalog, no actions, system theme). */
export function useParergon(): ProviderValue & { readonly registry: Registry } {
  return useContext(ParergonContext) ?? fallbackValue();
}
