/**
 * Manifest construction (PRD §8): validates Data Descriptors against host data and records
 * shape only. Values are read exclusively through resolvePointer/step (own data properties,
 * blocked keys rejected). The manifest is value-free for metrics and never contains strings
 * taken from data other than field names, so it is safe to show a planner (PRD §5).
 */
import { parsePointer, step } from "../bindings/pointer.js";
import { resolvePointer } from "../bindings/resolve.js";
import { diag, type Diagnostic, type DiagnosticCode, type DiagnosticContext, type DiagnosticSeverity } from "../protocol/diagnostics.js";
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

/** The same without the keys that have no value. */
export function defined<T extends object>(o: T): { [K in keyof T]: Exclude<T[K], undefined> } {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as never;
}

function stringList(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const out: string[] = [];
  for (const item of value) if (typeof item === "string" && !BLOCKED_KEYS.has(item) && !out.includes(item)) out.push(item);
  return out;
}

/** A list that is not rows: "Mon", "Wed". It is said in one place, as its items. */
export const isPlainList = (value: unknown): value is unknown[] => Array.isArray(value) && !(value.length > 0 && value.every(isPlainObject));
const isEmpty = (value: unknown) => typeof value === "object" && value !== null && Object.keys(value).length === 0;

function typeOf(value: unknown): FieldType {
  if (value === null) return "null";
  if (typeof value === "number") return "number";
  if (typeof value === "boolean") return "boolean";
  if (typeof value === "string") return isDateLike(value) ? "date" : "string";
  return isPlainList(value) ? "list" : "other";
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
    let next = 0;
    for (const name of Object.keys(row)) {
      if (BLOCKED_KEYS.has(name)) continue;
      let a = acc.get(name);
      if (!a) {
        a = { type: undefined, present: 0, nonNegative: true };
        acc.set(name, a);
        // A field that only later rows have keeps the place it has in them.
        order.splice(next, 0, name);
      }
      next = order.indexOf(name) + 1;
      const value = read(row, name);
      if (value === undefined || value === null || isEmpty(value)) continue;
      a.present++;
      let t = typeOf(value);
      if (t === "number" && (value as number) < 0) a.nonNegative = false;
      if (a.type === undefined) a.type = t;
      else if (a.type !== t) {
        // A date-like string column with a plain string is a string column.
        if ((a.type === "date" && t === "string") || (a.type === "string" && t === "date")) t = "string";
        else t = t === "other" || a.type === "other" ? "other" : "mixed";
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

const NO_TIME = { valid: false, ordered: false, reversed: false };

/** Times that can be compared: all numbers, or dates all written to the same length. */
function timeOrder(rows: readonly unknown[], field: string): typeof NO_TIME {
  const values = rows.map((row) => read(row, field)) as (number | string)[];
  const same = values.every((v) => Number.isFinite(v)) || values.every((v) => isDateLike(v) && v.length === String(values[0]).length);
  if (values.length === 0 || !same) return NO_TIME;
  const every = (test: (a: number | string, b: number | string) => boolean) => values.every((v, i) => i === 0 || test(values[i - 1]!, v));
  return { valid: true, ordered: every((a, b) => a < b), reversed: values.length > 1 && every((a, b) => a > b) };
}

/** Compares row-level `unit` strings without recording them. */
function rowUnits(rows: readonly unknown[], descriptorUnit: string | undefined): "uniform" | "mixed" | "none" {
  const units = new Set([descriptorUnit, ...rows.map((row) => read(row, "unit"))].filter((u) => typeof u === "string"));
  return units.size > 1 ? "mixed" : units.size ? "uniform" : "none";
}

/** Whether a field names each row once; undefined when some row has no plain value there. */
function isUnique(rows: readonly unknown[], key: string): boolean | undefined {
  const values = rows.map((row) => read(row, key));
  return values.every((v) => /string|number|boolean/.test(typeof v)) ? new Set(values).size === values.length : undefined;
}

export function buildManifest(data: unknown, descriptors: readonly DataDescriptor[], options: ManifestOptions = {}): Manifest {
  const limits = resolveLimits(options.limits);
  const diagnostics: Diagnostic[] = [];
  const entries: ManifestEntry[] = [];
  const base: DiagnosticContext = defined({ messageId: options.messageId, surfaceId: options.surfaceId });
  const facts = new Map<string, number>();

  const list: readonly unknown[] = Array.isArray(descriptors) ? descriptors : [];
  for (let index = 0; index < list.length; index++) {
    const raw: unknown = list[index];
    let at = base;
    const say = (message: string, code: DiagnosticCode = "data.invalid", severity: DiagnosticSeverity = "warning"): void => void diagnostics.push(diag(code, severity, `Descriptor ${index}${message}`, at));
    if (!isPlainObject(raw) || typeof raw["path"] !== "string" || typeof raw["kind"] !== "string" || !KINDS.has(raw["kind"])) {
      say(" needs a path and a known kind", "data.invalid", "error");
      continue;
    }
    const path = raw["path"];
    const kind = raw["kind"] as DescriptorKind;
    at = { ...base, pointer: path };
    const parsed = parsePointer(path);
    if (!parsed.ok || parsed.tokens.some((t) => BLOCKED_KEYS.has(t))) {
      say(" has an invalid or blocked pointer", "value.invalid", "error");
      continue;
    }

    const label = cleanText(raw["label"]);
    const unit = cleanText(raw["unit"]);
    const factId = cleanText(raw["factId"]);
    const role: "answer" | "evidence" = raw["role"] === "evidence" ? "evidence" : "answer";
    const prov = raw["provenance"];
    const provenance =
      isPlainObject(prov) && typeof prov["source"] === "string"
        ? defined({ source: cleanText(prov["source"]) ?? "", asOf: cleanText(prov["asOf"]) })
        : undefined;

    let duplicateOf: number | undefined;
    if (factId !== undefined) {
      const first = facts.get(factId);
      if (first !== undefined) {
        duplicateOf = first;
        say(` repeats the factId of descriptor ${first} and is not shown`);
      } else facts.set(factId, index);
    }

    const common = { index, path, kind, role, label, unit, factId, provenance, duplicateOf, units: unit !== undefined ? ("uniform" as const) : ("none" as const), about: isPlainObject(raw["fields"]) ? (raw["fields"] as ManifestEntry["about"]) : undefined };
    const finish = (status: EntryStatus, extra: { readonly [K in keyof ManifestEntry]?: ManifestEntry[K] | undefined } = {}): void => {
      entries.push(defined({ ...common, ...extra, status, usable: status !== "missing" && status !== "invalid" && duplicateOf === undefined }) as ManifestEntry);
    };

    const fail = (message: string, code?: DiagnosticCode, severity?: DiagnosticSeverity): void => {
      say(message, code, severity);
      finish("invalid");
    };

    const resolution = resolvePointer(data, path, options.annotations);
    if (resolution.state === "invalid") {
      fail(`: data could not be read (${resolution.reason})`, "value.invalid", "error");
      continue;
    }
    if (resolution.state === "missing") {
      say(": no data at path", "value.missing");
      finish("missing");
      continue;
    }

    if (kind === "metric") {
      if (resolution.state !== "present") {
        finish(resolution.state);
        continue;
      }
      const value = resolution.value;
      const isFinite = Number.isFinite(value);
      if (!isFinite) say(": a metric must be a finite number", "value.invalid");
      finish(isFinite ? "ok" : "invalid", { valueType: typeOf(value) });
      continue;
    }

    if (resolution.state !== "present") {
      // Collections and records need data to describe; loading/suppressed/null are not shaped.
      if (resolution.state === "null") say(`: ${kind} data is null`);
      finish(resolution.state === "null" ? "invalid" : resolution.state);
      continue;
    }
    const value = resolution.value;
    const problem = checkJsonValue(value, limits);
    if (problem !== undefined) {
      fail(`: data is not JSON or is past the limits (${problem})`, "data.invalid", "error");
      continue;
    }

    const declaredMeasures = stringList(raw["measures"]);
    if (kind === "record") {
      if (!isPlainObject(value)) {
        fail(": a record must be an object");
        continue;
      }
      const fields = inferFields([value]);
      // The unit of a record belongs to the fields that were named for it, and to no other.
      finish("ok", { fields, measures: declaredMeasures && fields.filter((f) => f.type === "number" && declaredMeasures.includes(f.name)).map((f) => f.name) });
      continue;
    }

    // series | table | list: an array of plain-object rows.
    if (!Array.isArray(value) || !value.every((row) => isPlainObject(row))) {
      fail(`: a ${kind} must be an array of objects`);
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
        const order = BLOCKED_KEYS.has(field) ? NO_TIME : timeOrder(rows, field);
        time = { field, grain: rawTime["grain"] as NonNullable<DataDescriptor["time"]>["grain"], ...order };
        if (!order.valid) say(": time is missing or not a date in some rows", "value.invalid");
        else if (!order.ordered && !order.reversed) say(": time values are not in order", "value.invalid");
      } else {
        say(": malformed time ignored");
      }
    }

    let key: string | undefined;
    let keyUnique: boolean | undefined;
    if (typeof raw["key"] === "string" && !BLOCKED_KEYS.has(raw["key"])) {
      keyUnique = isUnique(rows, raw["key"]);
      if (keyUnique === undefined) say(": key is missing or not a plain value in some rows");
      else key = raw["key"];
      if (keyUnique === false) say(": key values are not unique, so rows have no key");
    }

    const declaredDimensions = stringList(raw["dimensions"]);
    let dimensions: string[];
    if (declaredDimensions) {
      dimensions = declaredDimensions.filter((d) => fieldMap.has(d));
      if (dimensions.length < declaredDimensions.length) say(": dimensions absent from rows were ignored");
    } else {
      dimensions = fields.filter((f) => f.type === "string" && f.name !== time?.field && f.name !== "unit").map((f) => f.name);
    }

    let measures: string[];
    if (declaredMeasures) {
      measures = declaredMeasures.filter((m) => fieldMap.get(m)?.type === "number");
      if (measures.length < declaredMeasures.length) say(": measures absent or not numeric were ignored", "value.invalid");
    } else {
      measures = fields
        .filter((f) => f.type === "number" && f.name !== time?.field && f.name !== key && !dimensions.includes(f.name))
        .map((f) => f.name);
    }

    const uniqueFields = fields
      .filter((f) => !f.nullable && f.type !== "boolean" && isUnique(rows, f.name))
      .map((f) => f.name);

    finish("ok", {
      units: rowUnits(rows, unit),
      rowCount: rows.length,
      fields,
      measures,
      dimensions,
      uniqueFields,
      key,
      keyUnique,
      time,
      whole: raw["whole"] !== false && undefined,
      group: fieldMap.get(raw["group"] as string)?.name,
    });
  }

  return { entries, diagnostics };
}
