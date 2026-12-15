import { createRegistry, type Diagnostic, type Policy, type Registry, type UrlPolicy } from "@parergon/core";
import { createContext, lazy, Suspense, useContext, useMemo, type ReactNode } from "react";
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
}

export function ParergonProvider({ children, theme = "system", registry, actions, url, onDiagnostic, markdown, brand }: ParergonProviderProps) {
  const catalog = registry ?? defaultCatalog;
  // Policy identity depends on content, not object identity, so inline props don't invalidate caches.
  const actionKey = Object.keys(actions ?? {}).sort().join("\u0000");
  const urlKey = url ? JSON.stringify(url) : "";
  const policy = useMemo<Policy>(
    () => ({ actions: actionKey === "" ? [] : actionKey.split("\u0000"), ...(urlKey ? { url: JSON.parse(urlKey) as UrlPolicy } : {}) }),
    [actionKey, urlKey],
  );
  // Brand identity depends on content, like the policy, so an inline brand object is cheap.
  const brandKey = brand ? JSON.stringify(brand) : "";
  const branded = useMemo(() => (brandKey ? (JSON.parse(brandKey) as Brand) : undefined), [brandKey]);
  const value = useMemo(
    () => ({ catalog, registry: registryFromCatalog(catalog), actions: actions ?? {}, policy, theme, onDiagnostic, Markdown: markdown ?? DefaultMarkdown, brandStyle: brandStyle(branded), brandName: branded?.name }),
    [catalog, actions, policy, theme, onDiagnostic, markdown, branded],
  );
  return <ParergonContext.Provider value={value}>{children}</ParergonContext.Provider>;
}

const fallbackValue = (() => {
  let cached: (ProviderValue & { readonly registry: Registry }) | undefined;
  return () => {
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
    };
    return cached;
  };
})();

/** Provider value; a provider is optional (defaults: built-in catalog, no actions, system theme). */
export function useParergon(): ProviderValue & { readonly registry: Registry } {
  return useContext(ParergonContext) ?? fallbackValue();
}
