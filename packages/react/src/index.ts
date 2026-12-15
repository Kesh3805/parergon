export { ParergonProvider, registryFromCatalog, useParergon, type ParergonProviderProps } from "./provider.js";
export { ParergonMessage, type ParergonMessageProps, type ParergonMode } from "./message.js";
export { SurfaceView } from "./surface.js";
export { PlainText } from "./plain-text.js";
export { defaultCatalog, describeSchema, s, type Schema, type SchemaInfo } from "./catalog/index.js";
export type { ActionState, Catalog, CatalogEntry, ComponentRenderProps, HostAction, MarkdownRenderer, Theme } from "./types.js";
export { createEngineStore, type EngineStore } from "@parergon/core";
export { brands, checkBrand, contrast, type Brand, type BrandColors, type BrandIssue } from "./brand.js";
