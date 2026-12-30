export type { ComposeBudgets, DataDescriptor, DescriptorKind, EntryStatus, FieldNote, FieldType, Intent, Manifest, ManifestEntry, ManifestField } from "./types.js";
export { readResult, readTools, type Problem, type ReadOptions, type ReadResult } from "./read.js";
export { describeData, toolDescriptors, type Fix, type FixProblem, type Fixes, type Reason, type ToolDescriptions } from "./describe.js";
export { tidy, type Source, type Tidied, type ColumnNames, type TidyIssue } from "./tidy.js";
export { jsonIn, mcpOutput, type McpOutput } from "./mcp.js";
export { DEFAULT_COMPOSE_BUDGETS } from "./types.js";
export { buildManifest, isDateLike, type ManifestOptions } from "./manifest.js";
export {
  categoryField,
  classifyIntent,
  isBreakdownEligible,
  isComparisonEligible,
  isPlanEligible,
  isTrendEligible,
  MAX_BREAKDOWN_CATEGORIES,
} from "./intent.js";
export { humanize } from "../catalog/format.js";
export { compose, composeRegistry, DEFAULT_SURFACE_ID, MAX_BAR_CATEGORIES, type ComposeInput, type ComposeResult } from "./compose.js";
export { leadOf, placeSurface } from "./place.js";
export { COMPOSE_COMPONENT_TYPES, composeRegistryDefinitions, type ComposeComponentType } from "./registry.js";
