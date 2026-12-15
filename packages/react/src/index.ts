"use client";
export { ParergonProvider, registryFromCatalog, useParergon, type ParergonProviderProps } from "./provider.js";
export { ParergonMessage, type ParergonMessageProps, type ParergonMode } from "./message.js";
export { SurfaceView } from "./surface.js";
export { PlainText } from "./plain-text.js";
export { defaultCatalog, describeSchema, s, type Schema, type SchemaInfo } from "./catalog/index.js";
export { defineComponent } from "./types.js";
export type { ActionState, Catalog, CatalogEntry, ComponentRenderProps, HostAction, MarkdownRenderer, Theme } from "./types.js";
/** The core types an app needs, so it can install only this package. */
export { createEngineStore, type DataAnnotations, type DataDescriptor, type Diagnostic, type EngineStore, type NormalizedMessageInput, type Policy, type StreamEvent, type Surface, type UrlPolicy } from "@parergon/core";
export { brands, checkBrand, contrast, type Brand, type BrandColors, type BrandIssue } from "./brand.js";
