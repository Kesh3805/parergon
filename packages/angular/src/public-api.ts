export { ParergonMessage, type ParergonMode } from "./lib/message.component.js";
export { PrgScope } from "./lib/scope.directive.js";
export { PRG_CONFIG, PRG_CONTEXT, type PrgContext, provideParergon, type ParergonConfig, type ParergonMotion, type ParergonTheme } from "./lib/context.js";
export { defaultCatalog, defineComponent, registryFromCatalog, replaceComponents, standardRegistry, type Catalog, type CatalogEntry, type OwnComponents, type PrgPart, type PrgPartComponent } from "./lib/catalog.js";
export { PrgChildren, PrgNode } from "./lib/node.component.js";
export { PrgSurface } from "./lib/surface.component.js";
export { PrgActionFeedback } from "./lib/action.component.js";
export { PrgCalculation } from "./lib/calculation.component.js";
export { PrgChart, PrgChartTable, PrgSparkline } from "./lib/chart.component.js";
export { PrgFigure } from "./lib/motion.js";
export { PrgIcon } from "./lib/view.js";
export { PRG_LOCAL_STATE, type PrgLocalState } from "./lib/state.js";
export { PrgMarkdown } from "./lib/markdown.component.js";
export { PrgPlainText } from "./lib/text.component.js";
export type { ActionHandle, ActionState, HostAction, HostActions } from "./lib/actions.js";
export type { Brand, BrandColors } from "@parergon/core/brand";
export { describeSchema, s, type Schema, type SchemaInfo } from "@parergon/core/catalog";
/** The core types an app needs, so it can install only this package. */
export { changesForModel, createEngineStore, type ReaderChange, type DataAnnotations, type DataDescriptor, type Diagnostic, type EngineStore, type JsonValue, type Policy, type StreamEvent, type Surface, type UrlPolicy } from "@parergon/core";
