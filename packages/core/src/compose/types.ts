/**
 * Automatic-mode contracts (PRD §8, genesis §5.4): Data Descriptors in, a value-free manifest out.
 */
import type { Diagnostic } from "../protocol/diagnostics.js";

/** One field, in the host's words. */
export type FieldNote = false | {
  readonly label?: string;
  readonly unit?: string;
  /** About the whole group and not about each row of it, so it is said once, in the heading of the group. */
  readonly group?: boolean;
};

/** Host-supplied description of one structure in message data (PRD §8, verbatim). */
export type DataDescriptor = {
  /** JSON Pointer into message data. */
  path: string;
  kind: "metric" | "series" | "table" | "record" | "list";
  /** Host-approved label and unit. */
  label?: string;
  unit?: string;
  role?: "answer" | "evidence";
  time?: { field: string; grain: "day" | "week" | "month" | "quarter" | "year" };
  dimensions?: string[];
  measures?: string[];
  /** False when the rows are not parts of one total, as prices and averages are not. They are then never slices. */
  whole?: false;
  /** Fields of a row or a record by name: what to call one, the unit of its values, or `false` to leave it out. */
  fields?: Readonly<Record<string, FieldNote>>;
  /** Stable entity key for collections. */
  key?: string;
  /** A field whose value heads the rows that share it, such as the day of a fixture. The rows are already together. */
  group?: string;
  factId?: string;
  provenance?: { source: string; asOf?: string };
};

export type DescriptorKind = DataDescriptor["kind"];

/** Inferred type of a collection field. `date` means an ISO-8601 date-like string. */
export type FieldType = "number" | "string" | "boolean" | "date" | "mixed" | "list" | "other" | "null";

export interface ManifestField {
  readonly name: string;
  readonly type: FieldType;
  /** Some rows lack the field or hold null. */
  readonly nullable: boolean;
  /** Numeric fields only: every present value is ≥ 0 (a shape property, not a value). */
  readonly nonNegative?: boolean;
}

/**
 * Entry status:
 * - `ok`: usable as described;
 * - `null` / `loading` / `suppressed`: metric whose value state the renderer shows distinctly;
 * - `missing` / `invalid`: not presentable (a diagnostic explains why).
 */
export type EntryStatus = "ok" | "null" | "loading" | "suppressed" | "missing" | "invalid";

export interface ManifestEntry {
  /** Index of the descriptor this entry describes. */
  readonly index: number;
  readonly path: string;
  readonly kind: DescriptorKind;
  readonly status: EntryStatus;
  /** True when the entry may be presented (status usable, not a duplicate fact). */
  readonly usable: boolean;
  readonly role: "answer" | "evidence";
  readonly label?: string;
  readonly unit?: string;
  readonly factId?: string;
  readonly provenance?: { readonly source: string; readonly asOf?: string };
  /** Index of an earlier entry with the same factId; this entry is then not usable. */
  readonly duplicateOf?: number;
  /** Metric only: the value's type. The value itself is never recorded. */
  readonly valueType?: FieldType;
  /** Collections: number of rows/items. */
  readonly rowCount?: number;
  /** Collections and records: field names (first-seen order) and inferred types. */
  readonly fields?: readonly ManifestField[];
  /** What the host said about single fields. */
  readonly about?: Readonly<Record<string, FieldNote>>;
  /** Validated declared or inferred numeric measures. */
  readonly measures?: readonly string[];
  /** False when the host said the rows are not parts of one total. */
  readonly whole?: false;
  /** Validated declared or inferred categorical dimensions. */
  readonly dimensions?: readonly string[];
  /** Collections: scalar fields present in every row whose values are all distinct. */
  readonly uniqueFields?: readonly string[];
  /** The field that heads the rows sharing it. */
  readonly group?: string;
  /** Declared key, if it exists in every row. */
  readonly key?: string;
  /** Declared key values are unique across rows (entities are never merged when false). */
  readonly keyUnique?: boolean;
  readonly time?: {
    readonly field: string;
    readonly grain: "day" | "week" | "month" | "quarter" | "year";
    /** Every row has a date-like (ISO string or finite number) value in the field. */
    readonly valid: boolean;
    /** Values are strictly ascending. */
    readonly ordered: boolean; readonly reversed: boolean;
  };
  /**
   * Unit consistency: `uniform` when a descriptor unit is set and no row-level `unit` field
   * disagrees, `mixed` when a row-level `unit` field holds differing values, `none` otherwise.
   */
  readonly units: "uniform" | "mixed" | "none";
}

export interface Manifest {
  readonly entries: readonly ManifestEntry[];
  readonly diagnostics: readonly Diagnostic[];
}

export type Intent = "TEXT_ONLY" | "METRIC" | "TREND" | "COMPARISON" | "BREAKDOWN" | "DETAIL" | "EXPLAIN" | "PLAN" | "INTERACTIVE";

export interface ComposeBudgets {
  readonly maxNodes: number;
  readonly maxDepth: number;
  readonly maxChartPoints: number;
  readonly maxKpis: number;
}

export const DEFAULT_COMPOSE_BUDGETS: ComposeBudgets = Object.freeze({ maxNodes: 40, maxDepth: 6, maxChartPoints: 500, maxKpis: 8 });
