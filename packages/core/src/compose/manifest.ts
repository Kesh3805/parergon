/**
 * Manifest construction (PRD §8): validates Data Descriptors against host data and records
 * shape only. Values are read exclusively through resolvePointer/step (own data properties,
 * blocked keys rejected). The manifest is value-free for metrics and never contains strings
 * taken from data other than field names, so it is safe to show a planner (PRD §5).
 */
import { parsePointer, step } from "../bindings/pointer.js";
import { resolvePointer } from "../bindings/resolve.js";
import { diag, type Diagnostic, type DiagnosticContext } from "../protocol/diagnostics.js";
import { BLOCKED_KEYS, checkJsonValue, isPlainObject } from "../protocol/guards.js";
import { resolveLimits, type Limits } from "../protocol/limits.js";
import type { DataAnnotations } from "../protocol/types.js";
import type { DataDescriptor, DescriptorKind, EntryStatus, FieldType, Manifest, ManifestEntry, ManifestField } from "./types.js";

export interface ManifestOptions {
  readonly annotations?: DataAnnotations;
  readonly limits?: Partial<Limits>;
  /** Context attached to diagnostics. */
  readonly messageId?: string;
  readonly surfaceId?: string;
}

const KINDS: ReadonlySet<string> = new Set(["metric", "series", "table", "record", "list"]);
const GRAINS: ReadonlySet<string> = new Set(["day", "week", "month", "quarter", "year"]);
const MAX_LABEL = 500;

/** ISO-8601 calendar dates/times, plus ISO week (2024-W05) and quarter (2024-Q1) forms. */
const ISO_DATE = /^\d{4}(?:-(?:Q[1-4]|W\d{2}|\d{2}(?:-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?)?))?$/;

export function isDateLike(value: unknown): value is string {
  return typeof value === "string" && ISO_DATE.test(value);
}

function cleanText(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length === 0) return undefined;
  return value.length > MAX_LABEL ? value.slice(0, MAX_LABEL) : value;
}

function stringList(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out: string[] = [];
  for (const item of value) if (typeof item === "string" && !BLOCKED_KEYS.has(item) && !out.includes(item)) out.push(item);
  return out;
}

function typeOf(value: unknown): FieldType {
  if (value === null) return "null";
  if (typeof value === "number") return "number";
  if (typeof value === "boolean") return "boolean";
  if (typeof value === "string") return isDateLike(value) ? "date" : "string";
  return "other";
}

/** Reads an own data property safely; undefined when absent or unreadable. */
function read(container: unknown, token: string): unknown {
  const result = step(container, token);
  return result.kind === "value" ? result.value : undefined;
}

interface FieldAccumulator {
  type: FieldType | undefined;
  present: number;
  nonNegative: boolean;
}

function inferFields(rows: readonly unknown[]): ManifestField[] {
  const order: string[] = [];
  const acc = new Map<string, FieldAccumulator>();
  for (const row of rows) {
    if (!isPlainObject(row)) continue;
    for (const name of Object.keys(row)) {
      if (BLOCKED_KEYS.has(name)) continue;
      let a = acc.get(name);
      if (!a) {
        a = { type: undefined, present: 0, nonNegative: true };
        acc.set(name, a);
        order.push(name);
      }
      const value = read(row, name);
      if (value === undefined || value === null) continue;
      a.present++;
      let t = typeOf(value);
      if (t === "number" && (value as number) < 0) a.nonNegative = false;
      if (a.type === undefined) a.type = t;
      else if (a.type !== t) {
        // A date-like string column with a plain string is a string column.
        if ((a.type === "date" && t === "string") || (a.type === "string" && t === "date")) t = "string";
        else t = "mixed";
        a.type = t;
      }
    }
  }
  return order.map((name) => {
    const a = acc.get(name)!;
    const type: FieldType = a.type ?? "null";
    const field: ManifestField = { name, type, nullable: a.present < rows.length };
    return type === "number" ? { ...field, nonNegative: a.nonNegative } : field;
  });
}

function timeOrder(rows: readonly unknown[], field: string): { valid: boolean; ordered: boolean } {
  let kind: "number" | "string" | undefined;
  let length = -1;
  let previous: number | string | undefined;
  let ordered = true;
  for (const row of rows) {
    const value = read(row, field);
    if (typeof value === "number" && Number.isFinite(value)) {
      if (kind === "string") return { valid: false, ordered: false };
      kind = "number";
    } else if (isDateLike(value)) {
      if (kind === "number") return { valid: false, ordered: false };
      if (length !== -1 && value.length !== length) return { valid: false, ordered: false };
      kind = "string";
      length = value.length;
    } else {
      return { valid: false, ordered: false };
    }
    if (previous !== undefined && !(previous < value)) ordered = false;
    previous = value;
  }
  return { valid: rows.length > 0, ordered: ordered && rows.length > 0 };
}

/** Compares row-level `unit` strings without recording them. */
function rowUnits(rows: readonly unknown[], descriptorUnit: string | undefined): "uniform" | "mixed" | "none" {
  let seen: string | undefined = descriptorUnit;
  let any = false;
  for (const row of rows) {
    const value = read(row, "unit");
    if (typeof value !== "string") continue;
    any = true;
    if (seen === undefined) seen = value;
    else if (seen !== value) return "mixed";
  }
  return descriptorUnit !== undefined || any ? "uniform" : "none";
}

function keyUniqueness(rows: readonly unknown[], key: string): { present: boolean; unique: boolean } {
  const seen = new Set<string | number | boolean>();
  for (const row of rows) {
    const value = read(row, key);
    if (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean") return { present: false, unique: false };
    if (seen.has(value)) return { present: true, unique: false };
    seen.add(value);
  }
  return { present: true, unique: true };
}

export function buildManifest(data: unknown, descriptors: readonly DataDescriptor[], options: ManifestOptions = {}): Manifest {
  const limits = resolveLimits(options.limits);
  const diagnostics: Diagnostic[] = [];
  const entries: ManifestEntry[] = [];
  const base: DiagnosticContext = {
    ...(options.messageId !== undefined ? { messageId: options.messageId } : {}),
    ...(options.surfaceId !== undefined ? { surfaceId: options.surfaceId } : {}),
  };
  const facts = new Map<string, number>();

  const list: readonly unknown[] = Array.isArray(descriptors) ? descriptors : [];
  for (let index = 0; index < list.length; index++) {
    const raw: unknown = list[index];
    if (!isPlainObject(raw) || typeof raw["path"] !== "string" || typeof raw["kind"] !== "string" || !KINDS.has(raw["kind"])) {
      diagnostics.push(diag("data.invalid", "error", `Descriptor ${index} is malformed (needs a string path and a known kind)`, base));
      continue;
    }
    const path = raw["path"];
    const kind = raw["kind"] as DescriptorKind;
    const at: DiagnosticContext = { ...base, pointer: path };
    const parsed = parsePointer(path);
    if (!parsed.ok || parsed.tokens.some((t) => BLOCKED_KEYS.has(t))) {
      diagnostics.push(diag("value.invalid", "error", `Descriptor ${index} has an invalid or blocked pointer`, at));
      continue;
    }

    const label = cleanText(raw["label"]);
    const unit = cleanText(raw["unit"]);
    const factId = cleanText(raw["factId"]);
    const role: "answer" | "evidence" = raw["role"] === "evidence" ? "evidence" : "answer";
    const prov = raw["provenance"];
    const provenance =
      isPlainObject(prov) && typeof prov["source"] === "string"
        ? { source: cleanText(prov["source"]) ?? "", ...(cleanText(prov["asOf"]) !== undefined ? { asOf: cleanText(prov["asOf"])! } : {}) }
        : undefined;

    let duplicateOf: number | undefined;
    if (factId !== undefined) {
      const first = facts.get(factId);
      if (first !== undefined) {
        duplicateOf = first;
        diagnostics.push(diag("data.invalid", "warning", `Descriptor ${index} repeats the factId of descriptor ${first}; it is not presented again`, at));
      } else facts.set(factId, index);
    }

    const common = {
      index,
      path,
      kind,
      role,
      ...(label !== undefined ? { label } : {}),
      ...(unit !== undefined ? { unit } : {}),
      ...(factId !== undefined ? { factId } : {}),
      ...(provenance !== undefined ? { provenance } : {}),
      ...(duplicateOf !== undefined ? { duplicateOf } : {}),
    };
    const finish = (status: EntryStatus, extra: Partial<ManifestEntry> & { units: ManifestEntry["units"] }): void => {
      const presentable = status !== "missing" && status !== "invalid";
      entries.push({ ...common, ...extra, status, usable: presentable && duplicateOf === undefined });
    };

    const resolution = resolvePointer(data, path, options.annotations);
    const metricUnits = unit !== undefined ? "uniform" : "none";
    if (resolution.state === "invalid") {
      diagnostics.push(diag("value.invalid", "error", `Descriptor ${index}: data could not be read (${resolution.reason})`, at));
      finish("invalid", { units: metricUnits });
      continue;
    }
    if (resolution.state === "missing") {
      diagnostics.push(diag("value.missing", "warning", `Descriptor ${index}: no data at path`, at));
      finish("missing", { units: metricUnits });
      continue;
    }

    if (kind === "metric") {
      if (resolution.state !== "present") {
        finish(resolution.state, { units: metricUnits });
        continue;
      }
      const value = resolution.value;
      if (typeof value !== "number" || !Number.isFinite(value)) {
        diagnostics.push(diag("value.invalid", "warning", `Descriptor ${index}: a metric must be a finite number`, at));
        finish("invalid", { units: metricUnits, valueType: typeOf(value) });
        continue;
      }
      finish("ok", { units: metricUnits, valueType: "number" });
      continue;
    }

    if (resolution.state !== "present") {
      // Collections and records need data to describe; loading/suppressed/null are not shaped.
      if (resolution.state === "null") diagnostics.push(diag("data.invalid", "warning", `Descriptor ${index}: ${kind} data is null`, at));
      finish(resolution.state === "null" ? "invalid" : resolution.state, { units: metricUnits });
      continue;
    }
    const value = resolution.value;
    const problem = checkJsonValue(value, limits);
    if (problem !== undefined) {
      diagnostics.push(diag("data.invalid", "error", `Descriptor ${index}: data is not JSON-like or exceeds limits (${problem})`, at));
      finish("invalid", { units: metricUnits });
      continue;
    }

    if (kind === "record") {
      if (!isPlainObject(value)) {
        diagnostics.push(diag("data.invalid", "warning", `Descriptor ${index}: a record must be an object`, at));
        finish("invalid", { units: metricUnits });
        continue;
      }
      finish("ok", { units: metricUnits, fields: inferFields([value]) });
      continue;
    }

    // series | table | list: an array of plain-object rows.
    if (!Array.isArray(value) || !value.every((row) => isPlainObject(row))) {
      diagnostics.push(diag("data.invalid", "warning", `Descriptor ${index}: a ${kind} must be an array of objects`, at));
      finish("invalid", { units: metricUnits });
      continue;
    }
    const rows = value as readonly unknown[];
    const fields = inferFields(rows);
    const fieldMap = new Map(fields.map((f) => [f.name, f]));

    let time: ManifestEntry["time"];
    const rawTime = raw["time"];
    if (rawTime !== undefined) {
      if (isPlainObject(rawTime) && typeof rawTime["field"] === "string" && typeof rawTime["grain"] === "string" && GRAINS.has(rawTime["grain"])) {
        const field = rawTime["field"];
        const order = BLOCKED_KEYS.has(field) ? { valid: false, ordered: false } : timeOrder(rows, field);
        time = { field, grain: rawTime["grain"] as NonNullable<DataDescriptor["time"]>["grain"], ...order };
        if (!order.valid) diagnostics.push(diag("value.invalid", "warning", `Descriptor ${index}: time field is absent or not date-like in some rows`, at));
        else if (!order.ordered) diagnostics.push(diag("value.invalid", "warning", `Descriptor ${index}: time values are not strictly ascending`, at));
      } else {
        diagnostics.push(diag("data.invalid", "warning", `Descriptor ${index}: malformed time declaration ignored`, at));
      }
    }

    let key: string | undefined;
    let keyUnique: boolean | undefined;
    if (typeof raw["key"] === "string" && !BLOCKED_KEYS.has(raw["key"])) {
      const check = keyUniqueness(rows, raw["key"]);
      if (!check.present) diagnostics.push(diag("data.invalid", "warning", `Descriptor ${index}: key field is missing or not scalar in some rows`, at));
      else {
        key = raw["key"];
        keyUnique = check.unique;
        if (!check.unique) diagnostics.push(diag("data.invalid", "warning", `Descriptor ${index}: key values are not unique; rows are kept separate and unkeyed`, at));
      }
    }

    const declaredDimensions = stringList(raw["dimensions"]);
    let dimensions: string[];
    if (declaredDimensions) {
      dimensions = declaredDimensions.filter((d) => fieldMap.has(d));
      if (dimensions.length < declaredDimensions.length) diagnostics.push(diag("data.invalid", "warning", `Descriptor ${index}: declared dimension(s) absent from rows were ignored`, at));
    } else {
      dimensions = fields.filter((f) => f.type === "string" && f.name !== time?.field && f.name !== "unit").map((f) => f.name);
    }

    const declaredMeasures = stringList(raw["measures"]);
    let measures: string[];
    if (declaredMeasures) {
      measures = declaredMeasures.filter((m) => fieldMap.get(m)?.type === "number");
      if (measures.length < declaredMeasures.length) diagnostics.push(diag("value.invalid", "warning", `Descriptor ${index}: declared measure(s) absent or not numeric were ignored`, at));
    } else {
      measures = fields
        .filter((f) => f.type === "number" && f.name !== time?.field && f.name !== key && !dimensions.includes(f.name))
        .map((f) => f.name);
    }

    const uniqueFields = fields
      .filter((f) => !f.nullable && (f.type === "string" || f.type === "number" || f.type === "date") && keyUniqueness(rows, f.name).unique)
      .map((f) => f.name);

    finish("ok", {
      units: rowUnits(rows, unit),
      rowCount: rows.length,
      fields,
      measures,
      dimensions,
      uniqueFields,
      ...(key !== undefined ? { key } : {}),
      ...(keyUnique !== undefined ? { keyUnique } : {}),
      ...(time !== undefined ? { time } : {}),
    });
  }

  return { entries, diagnostics };
}
