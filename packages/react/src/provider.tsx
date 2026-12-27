import { createRegistry, type Registry } from "@parergon/core";
import { useHost, type HostOptions } from "./answer-state.js";
import { loadDynamicParts } from "./catalog/later.js";
import { createContext, lazy, Suspense, useContext, useEffect, useMemo, type LazyExoticComponent, type ReactNode } from "react";
import { defaultCatalog } from "./catalog/index.js";
import { PlainText } from "./plain-text.js";
import { brandStyle, type Brand } from "./brand.js";
import type { Catalog, MarkdownRenderer, ProviderValue, Theme } from "./types.js";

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

export const ParergonContext = createContext<(ProviderValue & { readonly registry: Registry }) | null>(null);

export interface ParergonProviderProps extends HostOptions {
  readonly children?: ReactNode;
  readonly theme?: Theme;
  /** Component catalog. Defaults to the built-in catalog; spread it to extend. */
  readonly registry?: Catalog;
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
  const { policy, actions: stableActions, onDiagnostic: report } = useHost({ actions, url, cents, onDiagnostic });
  // The parts of the catalog that load on demand are asked for now, before any answer needs them.
  useEffect(() => void loadDynamicParts(), []);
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
