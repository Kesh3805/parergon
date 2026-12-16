/**
 * The states every component is judged in. They are made from its one example, so a new component has them all the
 * day it is written; where its own data is the hard case, the example file gives that too.
 */
import type { DataAnnotations, JsonValue } from "@parergon/core";
import { ANALYSIS_HARD } from "./analysis-fixtures";
import { FIXTURES, type Fixture } from "./catalog-fixtures";

export interface Specimen {
  readonly id: string;
  readonly name: string;
  readonly fixture: Fixture;
  readonly annotations?: DataAnnotations;
}
type Rec = { [key: string]: JsonValue };
const isRec = (v: JsonValue): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);

/** Walks the data. `at` counts the values met, so that every third can be taken away and the rest left. */
function change(value: JsonValue, leaf: (v: JsonValue, key: string, at: number) => JsonValue, list: (rows: readonly JsonValue[]) => readonly JsonValue[] = (r) => r): JsonValue {
  let at = 0;
  const walk = (v: JsonValue, key: string): JsonValue => (Array.isArray(v) ? list(v).map((x) => walk(x, key)) : isRec(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, k)])) : leaf(v, key, at++));
  return walk(value, "");
}
const same = (v: JsonValue) => v;
/** A date, an address, a word from a fixed list or a name a program reads stays as it is; a name people read grows. */
const isProse = (v: string, key: string) => v.length > 1 && !/^\d{4}-|^\d\d:|^https?:|^[A-Z]{3}$|^#/.test(v) && !/status|state|kind|type|tone|currency|unit|lane|level|href|url|src|icon|id$/i.test(key);
const longer = (v: JsonValue, key: string) => (typeof v === "number" ? (Number.isInteger(v) && v > 31 ? v * 98_765_431 : v) : typeof v === "string" && isProse(v, key) ? `${v} and Wiśniewska-Kowalczyk Vermögensverwaltungsgesellschaft` : v);
const many = (rows: readonly JsonValue[]) => (rows.length === 0 || rows.length > 40 || !isRec(rows[0]!) ? rows : Array.from({ length: Math.max(24, rows.length) }, (_, i) => {
  const row = rows[i % rows.length]! as Rec;
  const round = Math.floor(i / rows.length);
  return round === 0 ? row : Object.fromEntries(Object.entries(row).map(([k, v]) => [k, typeof v === "string" && isProse(v, k) ? `${v} ${round + 1}` : v]));
}));

export function specimensOf(type: string): readonly Specimen[] {
  const base = FIXTURES[type];
  if (!base) return [];
  const { data } = base;
  const own = ANALYSIS_HARD[type] ?? [];
  const list: Specimen[] = [{ id: "normal", name: "Normal", fixture: base }, ...own];
  if (data === undefined || data === null) return list;
  const roots = isRec(data) ? Object.keys(data).map((k) => `/${k}`) : [];
  const all = (state: "loading" | "suppressed") => Object.fromEntries(roots.map((r) => [r, state])) as DataAnnotations;
  const having = (next: JsonValue): Fixture => ({ ...base, data: next });
  list.push(
    { id: "many", name: "Many rows", fixture: having(change(data, same, many)) },
    { id: "one", name: "One row", fixture: having(change(data, same, (r) => r.slice(0, 1))) },
    { id: "long", name: "Long names, huge numbers", fixture: having(change(data, longer)) },
    { id: "gaps", name: "Every third figure missing", fixture: having(change(data, (v, _, at) => (typeof v === "number" && at % 3 === 1 ? null : v))) },
    { id: "none", name: "Nothing", fixture: having(change(data, () => null, () => [])) },
    { id: "loading", name: "Loading", fixture: base, annotations: all("loading") },
    { id: "withheld", name: "Withheld", fixture: base, annotations: all("suppressed") },
  );
  return list;
}
