"use client";
export { ParergonProvider, registryFromCatalog, useParergon, type ParergonProviderProps } from "./provider.js";
export { ParergonMessage, type ParergonMessageProps, type ParergonMode } from "./message.js";
export { SurfaceView } from "./surface.js";
export { PlainText } from "./plain-text.js";
export { defaultCatalog, describeSchema, s, type Schema, type SchemaInfo } from "./catalog/index.js";
export { defineComponent, replaceComponents } from "./types.js";
export type { ActionState, Catalog, CatalogEntry, ComponentRenderProps, HostAction, MarkdownRenderer, OwnComponents, Theme } from "./types.js";
/** The core types an app needs, so it can install only this package. */
export { changesForModel, createEngineStore, type ReaderChange, type DataAnnotations, type DataDescriptor, type Diagnostic, type EngineStore, type JsonValue, type NormalizedMessageInput, type Policy, type StreamEvent, type Surface, type UrlPolicy } from "@parergon/core";
export { type Brand, type BrandColors } from "./brand.js";
