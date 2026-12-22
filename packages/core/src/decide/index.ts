/**
 * Why a figure moved between two periods, or from plan to actual (the first of the decision track).
 *
 * The method adds up by construction. Each row's effect is what it came to after less what it came to
 * before, so the effects are the whole change and nothing is estimated. Where a row also carries price
 * and volume, its own effect is split again:
 *
 *   price alone   (p1 - p0) * v0        volume alone   p0 * (v1 - v0)
 *   both at once  (p1 - p0) * (v1 - v0)
 *
 * The last part belongs to neither, and who gets it is a convention and not a fact. So it is asked for
 * by name (`joint`), and the answer says which was used.
 *
 * What is not known is never taken as 0. One unknown value leaves the known effects standing and takes
 * away the start, the end and the total. A row that was not there at one end has to say so: an empty
 * value alone may as well be one nobody wrote down. Rows that cannot be added up at all are refused.
 *
 * Pure and framework-free. No DOM, no clocks.
 */

/** The names of the fields in each row. */
export interface VarianceFields {
  readonly key: string;
  readonly before: string;
  readonly after: string;
  /** Holds "new" for a row that was not there before, and "gone" for one that is not there after. */
  readonly status?: string;
  /** Each row's own unit or currency. Rows in two of them are not added up. */
  readonly unit?: string;
  /** The two fields with the price (or rate), before and after. */
  readonly price?: readonly [before: string, after: string];
  /** The two fields with the volume (or quantity, or hours), before and after. */
  readonly volume?: readonly [before: string, after: string];
}

/** Who gets the part that price and volume made together: half each, all to price, or a part of its own. */
export const JOINT = ["split", "price", "separate"] as const;
export type Joint = (typeof JOINT)[number];

export interface VarianceOptions {
  /** "split" unless another is asked for: it is the only one that gives the same answer whichever is counted first. */
  readonly joint?: Joint;
  /** Values kept from the reader or still on their way, as pointers into the rows: "/3", "/3/after". What is there is not used. */
  readonly withheld?: readonly string[];
}

export type UnknownReason = "missing" | "not-a-number" | "withheld" | "contradiction";
/** A row whose effect cannot be worked out. */
export interface UnknownRow {
  readonly index: number;
  readonly key: string | undefined;
  readonly side: "before" | "after" | "both";
  readonly reason: UnknownReason;
}

export interface PriceVolume {
  readonly price: number;
  readonly volume: number;
  /** Both at once. 0 unless `joint` is "separate". */
  readonly joint: number;
  /** What the recorded values hold beyond price times volume, which is rounding and nothing larger. */
  readonly rounding: number;
}
/** Why a row's effect was left whole, when price and volume were asked for. */
export type WholeReason = "incomplete" | "does-not-multiply";

export interface Effect {
  readonly index: number;
  /** Undefined for a row with no name. */
  readonly key: string | undefined;
  readonly kind: "changed" | "new" | "gone";
  /** Undefined when the row was not there. */
  readonly before: number | undefined;
  readonly after: number | undefined;
  readonly change: number;
  readonly split?: PriceVolume;
  readonly whole?: WholeReason;
}

export type Refusal =
  | { readonly ok: false; readonly reason: "no-rows" | "unreadable-rows" | "no-name" | "too-large" | "does-not-add-up" }
  | { readonly ok: false; readonly reason: "duplicate-keys"; readonly keys: readonly string[] }
  | { readonly ok: false; readonly reason: "mixed-units"; readonly units: readonly string[] }
  | { readonly ok: false; readonly reason: "unit-missing"; readonly count: number };

interface Attributed {
  readonly ok: true;
  readonly joint: Joint;
  /** In the order of the rows. */
  readonly effects: readonly Effect[];
  /** The unit all rows share, when they name one. */
  readonly unit: string | undefined;
}
export type Variance =
  | (Attributed & { readonly complete: true; readonly before: number; readonly after: number; readonly change: number; /** The effects add up to `change` to within this. */ readonly tolerance: number; readonly unknown: readonly [] })
  /** Some rows are not known, so there is no start, no end and no total. */
  | (Attributed & { readonly complete: false; readonly unknown: readonly UnknownRow[] });
export type VarianceResult = Variance | Refusal;

/** Sums are right to one part in this many of what was added up. Doubles hold about sixteen digits. */
export const RELATIVE_TOLERANCE = 1e-9;
/** How far a recorded value may be from price times volume and still be that, rounded: half a percent. */
export const PRODUCT_TOLERANCE = 0.005;

type Row = { readonly [key: string]: unknown };
const isRow = (v: unknown): v is Row => typeof v === "object" && v !== null && !Array.isArray(v);
const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const read = (row: Row, field: string): unknown => (Object.hasOwn(row, field) ? row[field] : undefined);
const escape = (field: string) => field.replace(/~/g, "~0").replace(/\//g, "~1");
/** 0.1 + 0.2 is 0.3 to anyone reading it. Only the dust goes: cents on ten trillion are the sixteenth digit, and stay. */
const tidy = (n: number) => {
  const short = Number.isFinite(n) ? Number(n.toPrecision(15)) : n;
  return Math.abs(short - n) <= 4 * Number.EPSILON * Math.abs(n) ? short : n;
};
/** One less another, without the dust that a double has in its last digit: 1000.1 less 1000 is 0.1. */
function less(a: number, b: number): number {
  const [n, size] = [a - b, Math.max(Math.abs(a), Math.abs(b))];
  const places = 16 - Math.ceil(Math.log10(size));
  return Number.isInteger(n) || !Number.isFinite(n) || places < 0 || places > 22 ? n : Number(n.toFixed(places));
}

/** Adds up without losing small numbers beside large ones (Neumaier). */
export function sumOf(values: readonly number[]): number {
  let [sum, lost] = [0, 0];
  for (const v of values) {
    const next = sum + v;
    lost += Math.abs(sum) >= Math.abs(v) ? sum - next + v : v - next + sum;
    sum = next;
  }
  // Past the largest number there is, the correction is no number at all.
  return tidy(Number.isFinite(sum) ? sum + lost : sum);
}

/** A name to know a row by: 7 and "7" read the same, so they are the same. */
const nameOf = (v: unknown): string | undefined => ((typeof v === "string" && v.trim() !== "") || isNumber(v) || typeof v === "boolean" ? String(v) : undefined);

function splitOf(price: readonly [number, number], volume: readonly [number, number], change: number, joint: Joint): PriceVolume {
  const [dp, dv] = [price[1] - price[0], volume[1] - volume[0]];
  const both = dp * dv;
  const toPrice = joint === "price" ? both : joint === "split" ? both / 2 : 0;
  const parts = { price: tidy(dp * volume[0] + toPrice), volume: tidy(price[0] * dv + (joint === "split" ? both / 2 : 0)), joint: joint === "separate" ? tidy(both) : 0 };
  const rounding = sumOf([change, -parts.price, -parts.volume, -parts.joint]);
  // Dust from the sums themselves is not a difference in the data.
  const dust = 1e-12 * (Math.abs(change) + Math.abs(parts.price) + Math.abs(parts.volume) + Math.abs(parts.joint));
  return { ...parts, rounding: Math.abs(rounding) <= dust ? 0 : rounding };
}

/**
 * Attributes the change between two fields of the same rows. Refuses, and says why, when the rows cannot
 * be added up: a key twice, more than one unit, or sums past what a number can hold.
 */
export function attribute(rows: readonly unknown[], fields: VarianceFields, options: VarianceOptions = {}): VarianceResult {
  if (rows.length === 0) return { ok: false, reason: "no-rows" };
  const joint = options.joint ?? "split";
  const kept = new Set(options.withheld);
  const hidden = (index: number, field?: string) => kept.has("") || kept.has(`/${index}`) || (field !== undefined && kept.has(`/${index}/${escape(field)}`));

  const effects: Effect[] = [];
  const unknown: UnknownRow[] = [];
  const count = new Map<string, number>();
  const units = new Set<string>();
  let unitless = 0;
  for (const [index, row] of rows.entries()) {
    if (!isRow(row) || hidden(index)) {
      unknown.push({ index, key: undefined, side: "both", reason: hidden(index) ? "withheld" : "missing" });
      continue;
    }
    const at = (field: string): unknown => (hidden(index, field) ? undefined : read(row, field));
    const key = nameOf(at(fields.key));
    if (key !== undefined) count.set(key, (count.get(key) ?? 0) + 1);
    if (fields.unit !== undefined) {
      const unit = nameOf(at(fields.unit));
      if (unit === undefined) unitless++;
      else units.add(unit);
    }

    const values = [at(fields.before), at(fields.after)] as const;
    const status = fields.status === undefined ? undefined : at(fields.status);
    const absent = status === "new" ? 0 : status === "gone" ? 1 : undefined;
    // Not there, and yet it came to something: one of the two is wrong, and which one is not ours to say.
    if (absent !== undefined && ![undefined, null, 0].includes(values[absent] as null)) {
      unknown.push({ index, key, side: absent === 0 ? "before" : "after", reason: "contradiction" });
      continue;
    }
    const prices = fields.price?.map(at);
    const volumes = fields.volume?.map(at);
    // None were sold and there was no price for it: as good as saying it was not there.
    const unsold = (i: 0 | 1) => volumes?.[i] === 0 && prices?.[i] == null && !hidden(index, fields.price?.[i]) && [undefined, null, 0].includes(values[i] as null) && !hidden(index, i === 0 ? fields.before : fields.after);
    const none = absent ?? (unsold(0) && !unsold(1) ? 0 : unsold(1) && !unsold(0) ? 1 : undefined);

    const bad = ([0, 1] as const).filter((i) => i !== none && !isNumber(values[i]));
    if (bad.length > 0) {
      const reasons = bad.map((i): UnknownReason => (hidden(index, i === 0 ? fields.before : fields.after) ? "withheld" : values[i] === null || values[i] === undefined ? "missing" : "not-a-number"));
      unknown.push({ index, key, side: bad.length === 2 ? "both" : bad[0] === 0 ? "before" : "after", reason: reasons.includes("withheld") ? "withheld" : reasons[0]! });
      continue;
    }
    const before = none === 0 ? undefined : (values[0] as number);
    const after = none === 1 ? undefined : (values[1] as number);
    const change = less(after ?? 0, before ?? 0);
    const base = { index, key, kind: none === 0 ? "new" : none === 1 ? "gone" : "changed", before, after, change } as const;
    if (none !== undefined || (!prices && !volumes)) {
      effects.push(base);
    } else if (!prices?.every(isNumber) || !volumes?.every(isNumber)) {
      effects.push({ ...base, whole: "incomplete" });
    } else {
      const [p, v] = [prices as unknown as [number, number], volumes as unknown as [number, number]];
      const fits = ([[before!, p[0] * v[0]], [after!, p[1] * v[1]]] as const).every(([value, product]) => Number.isFinite(product) && Math.abs(value - product) <= PRODUCT_TOLERANCE * Math.abs(product) + Number.EPSILON);
      effects.push(fits ? { ...base, split: splitOf(p, v, change, joint) } : { ...base, whole: "does-not-multiply" });
    }
  }

  const repeated = [...count].filter(([, n]) => n > 1).map(([key]) => key);
  if (repeated.length > 0) return { ok: false, reason: "duplicate-keys", keys: repeated };
  if (units.size > 1) return { ok: false, reason: "mixed-units", units: [...units] };
  if (units.size === 1 && unitless > 0) return { ok: false, reason: "unit-missing", count: unitless };

  const made = { ok: true, joint, effects, unit: [...units][0] } as const;
  const parts = effects.flatMap((e) => (e.split ? Object.values(e.split) as number[] : [e.change]));
  if (![...parts, ...effects.map((e) => e.change)].every(Number.isFinite)) return { ok: false, reason: "too-large" };
  if (unknown.length > 0) return { ...made, complete: false, unknown };

  const [before, after] = [sumOf(effects.map((e) => e.before ?? 0)), sumOf(effects.map((e) => e.after ?? 0))];
  const change = sumOf(effects.map((e) => e.change));
  const tolerance = RELATIVE_TOLERANCE * effects.reduce((n, e) => n + Math.abs(e.before ?? 0) + Math.abs(e.after ?? 0), 0) + RELATIVE_TOLERANCE * parts.reduce((n, p) => n + Math.abs(p), 0);
  if (![before, after, change, tolerance].every(Number.isFinite)) return { ok: false, reason: "too-large" };
  // It adds up by construction. This is here so that a mistake in it could not be drawn.
  if (Math.abs(sumOf(parts) - change) > tolerance || Math.abs(after - before - change) > tolerance) return { ok: false, reason: "does-not-add-up" };
  return { ...made, complete: true, before, after, change, tolerance, unknown: [] };
}

/**
 * The same, from two lists: one for each period. Here a key in only one list does say the row appeared or
 * went, so both lists have to be whole. A row in either that cannot be read, or has no name, is refused:
 * any row the other list has alone might be its pair.
 */
export function attributeBetween(before: readonly unknown[], after: readonly unknown[], fields: { readonly key: string; readonly value: string; readonly unit?: string; readonly price?: string; readonly volume?: string }, options: Pick<VarianceOptions, "joint"> = {}): VarianceResult {
  const lists = [before, after].map((rows) => rows.filter(isRow));
  if (lists[0]!.length < before.length || lists[1]!.length < after.length) return { ok: false, reason: "unreadable-rows" };
  const maps = lists.map((rows) => new Map(rows.map((r) => [nameOf(read(r, fields.key)), r])));
  if (maps.some((m) => m.has(undefined))) return { ok: false, reason: "no-name" };
  const repeated = lists.flatMap((rows, i) => (maps[i]!.size === rows.length ? [] : rows.map((r) => nameOf(read(r, fields.key))!).filter((k, at, all) => all.indexOf(k) !== at)));
  if (repeated.length > 0) return { ok: false, reason: "duplicate-keys", keys: [...new Set(repeated)] };
  const units = [...new Set(fields.unit === undefined ? [] : lists.flat().flatMap((r) => nameOf(read(r, fields.unit!)) ?? []))];
  if (units.length > 1) return { ok: false, reason: "mixed-units", units };
  const both = [...new Set([...maps[0]!.keys(), ...maps[1]!.keys()])].map((key) => {
    const [was, is] = [maps[0]!.get(key), maps[1]!.get(key)];
    const end = (field: string | undefined, row: Row | undefined) => (field === undefined || row === undefined ? undefined : read(row, field));
    // One of the two rows without its unit is a row without a unit.
    const said = [was, is].flatMap((row) => (row === undefined ? [] : [nameOf(end(fields.unit, row))]));
    return {
      key,
      status: was === undefined ? "new" : is === undefined ? "gone" : undefined,
unit: said.every((u) => u !== undefined) ? said[0] : undefined,
      before: end(fields.value, was), after: end(fields.value, is),
      p0: end(fields.price, was), p1: end(fields.price, is),
      v0: end(fields.volume, was), v1: end(fields.volume, is),
    };
  });
  return attribute(both, { key: "key", before: "before", after: "after", status: "status", ...(fields.unit === undefined ? {} : { unit: "unit" }), ...(fields.price === undefined ? {} : { price: ["p0", "p1"] as const }), ...(fields.volume === undefined ? {} : { volume: ["v0", "v1"] as const }) }, options);
}

export type PartKind = "price" | "volume" | "joint" | "new" | "gone" | "whole" | "rounding";
export interface Part {
  readonly kind: PartKind;
  readonly change: number;
  /** How many rows it is made of. */
  readonly rows: number;
}

/** The same change by what kind of part it is, and not by row. It adds up to the same total. */
export function partsOf(effects: readonly Effect[]): readonly Part[] {
  const held = new Map<PartKind, number[]>();
  const add = (kind: PartKind, change: number) => void (change !== 0 && held.set(kind, [...(held.get(kind) ?? []), change]));
  for (const e of effects) {
    if (e.split) for (const kind of ["price", "volume", "joint", "rounding"] as const) add(kind, e.split[kind]);
    else add(e.kind === "changed" ? "whole" : e.kind, e.change);
  }
  return [...held].map(([kind, changes]) => ({ kind, change: sumOf(changes), rows: changes.length }));
}

export interface Ranked<T> {
  /** Largest first, whichever way it went. */
  readonly shown: readonly T[];
  /** The rest, held together. Up and down are apart, as a small sum can hide two large ones. */
  readonly rest: { readonly count: number; readonly change: number; readonly up: number; readonly down: number } | undefined;
  /** How many did not change, which are in neither. */
  readonly unchanged: number;
}

/** Drivers by size. At most `most`, and one more for the rest; never a rest of one, which has a name. */
export function rank<T extends { readonly change: number }>(drivers: readonly T[], most = 8): Ranked<T> {
  const moved = drivers.filter((d) => d.change !== 0).sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
  const unchanged = drivers.length - moved.length;
  if (moved.length <= most + 1) return { shown: moved, rest: undefined, unchanged };
  const others = moved.slice(most).map((d) => d.change);
  return { shown: moved.slice(0, most), rest: { count: others.length, change: sumOf(others), up: sumOf(others.filter((n) => n > 0)), down: sumOf(others.filter((n) => n < 0)) }, unchanged };
}
