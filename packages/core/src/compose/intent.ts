/**
 * Deterministic intent rules (PRD §8). Rules run over manifest entries (descriptors), never prose.
 *
 * Eligibility:
 * - TREND: a usable `series` with a valid, strictly ascending or descending time field, one unit for everything on
 *   the axis, ≥ 2 rows and ≥ 1 numeric measure. A single row stays a table. A measure drawn alone is
 *   in its own unit whether or not anyone has named it; several need a descriptor unit in common.
 * - BREAKDOWN (parts of a whole): a usable answer-role `table` with exactly one measure, every value
 *   present and ≥ 0, one consistent descriptor unit, 2–6 rows, a unique category field, and no
 *   `whole: false` from the host.
 * - COMPARISON: a usable `table` (or a `series` that is not trend-eligible) with ≥ 2 rows, ≥ 1
 *   measure and no mixed units.
 * - PLAN: a usable `list` whose items have a label field and a boolean status or a date field.
 * - METRIC: one or more usable metrics.
 * - DETAIL: anything else presentable (records, single-row or non-comparable collections).
 *
 * Precedence when several apply (most specific structured pattern first):
 *   TREND > BREAKDOWN > COMPARISON > PLAN > METRIC > DETAIL.
 * Metrics are still composed alongside the winning pattern; the intent names the primary pattern.
 *
 * Primary set: usable answer-role entries. With none, usable evidence entries give EXPLAIN when
 * prose text is present (prose answers, data supports), otherwise they are classified as above.
 * With no usable entries at all the intent is TEXT_ONLY: KPI values are never inferred from text.
 * INTERACTIVE is reserved for planned layouts and never produced by these rules.
 */
import type { Intent, Manifest, ManifestEntry, ManifestField } from "./types.js";

export const MAX_BREAKDOWN_CATEGORIES = 6;

const field = (entry: ManifestEntry, name: string): ManifestField | undefined => entry.fields?.find((f) => f.name === name);

/** Everything drawn on one axis is known to be in one unit. */
export function sharesUnit(entry: ManifestEntry): boolean {
  return entry.units !== "mixed" && (entry.unit !== undefined || entry.measures?.length === 1);
}

export function isTrendEligible(entry: ManifestEntry): boolean {
  return (
    entry.usable &&
    entry.status === "ok" &&
    entry.kind === "series" &&
    entry.time !== undefined &&
    entry.time.valid &&
    (entry.time.ordered || entry.time.reversed) &&
    sharesUnit(entry) &&
    (entry.rowCount ?? 0) >= 2 &&
    (entry.measures?.length ?? 0) >= 1
  );
}

/** A field naming each row unambiguously: a unique declared key, else the first unique dimension. */
export function categoryField(entry: ManifestEntry): string | undefined {
  if (entry.key !== undefined && entry.keyUnique === true) return entry.key;
  const unique = entry.uniqueFields ?? [];
  return (entry.dimensions ?? []).find((d) => unique.includes(d));
}

export function isBreakdownEligible(entry: ManifestEntry): boolean {
  if (!entry.usable || entry.status !== "ok" || entry.kind !== "table" || entry.role !== "answer") return false;
  if (entry.unit === undefined || entry.units !== "uniform" || entry.whole === false) return false;
  const rows = entry.rowCount ?? 0;
  if (rows < 2 || rows > MAX_BREAKDOWN_CATEGORIES) return false;
  const measures = entry.measures ?? [];
  if (measures.length !== 1) return false;
  const measure = field(entry, measures[0]!);
  if (!measure || measure.type !== "number" || measure.nullable || measure.nonNegative !== true) return false;
  return categoryField(entry) !== undefined;
}

export function isComparisonEligible(entry: ManifestEntry): boolean {
  if (!entry.usable || entry.status !== "ok") return false;
  if (entry.kind !== "table" && !(entry.kind === "series" && !isTrendEligible(entry))) return false;
  return (entry.rowCount ?? 0) >= 2 && (entry.measures?.length ?? 0) >= 1 && entry.units !== "mixed";
}

const LABEL_NAMES = ["label", "title", "name", "task", "text", "summary"];
const DONE_NAMES = ["done", "completed", "complete", "checked", "finished", "status"];
const DATE_NAMES = ["date", "due", "dueDate", "due_date", "at", "when", "start"];

function pick(fields: readonly ManifestField[], accept: (f: ManifestField) => boolean, preferred: readonly string[]): string | undefined {
  const candidates = fields.filter(accept);
  for (const name of preferred) if (candidates.some((f) => f.name === name)) return name;
  return candidates[0]?.name;
}

export function labelField(entry: ManifestEntry): string | undefined {
  return pick(entry.fields ?? [], (f) => f.type === "string" && !f.nullable, LABEL_NAMES);
}

export function doneField(entry: ManifestEntry): string | undefined {
  return pick(entry.fields ?? [], (f) => f.type === "boolean" && !f.nullable, DONE_NAMES);
}

export function dateField(entry: ManifestEntry): string | undefined {
  if (entry.time?.valid) return entry.time.field;
  return pick(entry.fields ?? [], (f) => f.type === "date" && !f.nullable, DATE_NAMES);
}

export function isPlanEligible(entry: ManifestEntry): boolean {
  if (!entry.usable || entry.status !== "ok" || entry.kind !== "list" || (entry.rowCount ?? 0) < 1) return false;
  if (labelField(entry) === undefined) return false;
  return doneField(entry) !== undefined || dateField(entry) !== undefined;
}

function classifySet(entries: readonly ManifestEntry[]): Intent {
  if (entries.length === 0) return "TEXT_ONLY";
  if (entries.some(isTrendEligible)) return "TREND";
  if (entries.some(isBreakdownEligible)) return "BREAKDOWN";
  if (entries.some(isComparisonEligible)) return "COMPARISON";
  if (entries.some(isPlanEligible)) return "PLAN";
  if (entries.some((e) => e.kind === "metric")) return "METRIC";
  return "DETAIL";
}

export function classifyIntent(manifest: Manifest, options: { readonly text?: string } = {}): Intent {
  const usable = manifest.entries.filter((e) => e.usable);
  const answers = usable.filter((e) => e.role === "answer");
  if (answers.length > 0) return classifySet(answers);
  if (usable.length === 0) return "TEXT_ONLY";
  if (typeof options.text === "string" && options.text.trim().length > 0) return "EXPLAIN";
  return classifySet(usable);
}
