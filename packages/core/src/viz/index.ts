/**
 * Charts, normalized (ADR-040): one checked description of a chart that any painter can draw.
 *
 * The host declares what each field is (money, a count, a time…). Nothing here guesses meaning from
 * how a number looks: a large integer is a timestamp only when the field says it is time, and a
 * numeric string becomes a number only when its field is a measure. Series have stable ids, so
 * highlighting never depends on a label. Series in different units are refused rather than put on a
 * second axis. A series longer than the painter can show is thinned, and the result says it is an
 * approximation; the table beside it keeps every row.
 *
 * Pure and framework-free. No DOM, no clocks.
 */

export type Semantic = "money" | "count" | "quantity" | "percent" | "ratio" | "duration" | "score" | "rank" | "temperature" | "year" | "time" | "category" | "id";

export const MEASURES: ReadonlySet<Semantic> = new Set(["money", "count", "quantity", "percent", "ratio", "duration", "score", "rank", "temperature"]);
const WHOLE: ReadonlySet<Semantic> = new Set(["count", "rank", "quantity"]);

export interface FieldSpec {
  readonly key: string;
  readonly label: string;
  readonly semantic: Semantic;
  /** ISO 4217 code for money ("USD"), "°C" for temperature, or a unit word. */
  readonly unit?: string;
}

export interface SeriesSpec extends FieldSpec {
  /** Stable, unique within the chart. What highlighting and colour follow. */
  readonly id: string;
}

export interface ChartSpec {
  readonly id: string;
  readonly title: string;
  readonly mark: "line" | "bar" | "area";
  readonly x: FieldSpec;
  readonly series: readonly SeriesSpec[];
  /**
   * Which field names each row as an observation, stable across sorting, filtering and updates.
   * Optional; needed only for a morph. Never made from a row's position.
   */
  readonly datum?: { readonly key: string };
}

export interface NormalizeOptions {
  /** The most points a painter can show per series; beyond it a line is thinned (LTTB). Default 600. */
  readonly maxPoints?: number;
  readonly locale?: string;
}

export interface VizPoint {
  /** Index of the row in the data the host gave. */
  readonly i: number;
  readonly y: number | null;
}

export interface VizSeries {
  readonly id: string;
  readonly label: string;
  readonly semantic: Semantic;
  readonly unit?: string;
  readonly points: readonly VizPoint[];
}

export type XKind = "time" | "number" | "category";

export interface NormalizedChart {
  readonly id: string;
  readonly title: string;
  readonly mark: "line" | "bar" | "area";
  readonly x: { readonly label: string; readonly kind: XKind; readonly semantic: Semantic; readonly values: readonly (number | string)[]; readonly labels: readonly string[] };
  readonly series: readonly VizSeries[];
  readonly unit?: string;
  readonly semantic: Semantic;
  readonly domain: { readonly min: number; readonly max: number; readonly ticks: readonly number[] };
  readonly orientation: "vertical" | "horizontal";
  /** Present when a series was thinned for drawing. */
  readonly approximate?: { readonly shown: number; readonly total: number };
  /** Every row, as given: the chart's text alternative. */
  readonly table: { readonly columns: readonly FieldSpec[]; readonly rows: readonly (readonly (number | string | null)[])[] };
  /** Each row's datum id, by row index, when the spec names a datum field and every row has a good one. */
  readonly datums?: readonly string[];
  /** Why the chart has no datum ids although its spec asked for them. It still draws; it does not morph. */
  readonly identity?: string;
}

export type NormalizeResult = { readonly ok: true; readonly chart: NormalizedChart } | { readonly ok: false; readonly reason: string };

const MAX_ROWS = 100_000;
const MAX_SERIES = 12;

/* Values ----------------------------------------------------------------------------------- */

const DECIMAL = /^-?(?:0|[1-9]\d{0,14})(?:\.\d{1,12})?$/;

/** A measure, null for none, undefined for a value that is not one. Numeric strings only where the field is a measure, and only plain decimals. */
export function measure(value: unknown, semantic: Semantic): number | null | undefined {
  if (value === null || value === undefined) return null;
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  // "000123" and "1e3" are not quantities someone typed; an id that looks numeric stays an id.
  if (typeof value === "string" && MEASURES.has(semantic) && DECIMAL.test(value)) return Number(value);
  return undefined;
}

function xValue(value: unknown, field: FieldSpec): number | string | undefined {
  if (field.semantic === "time") {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string" && /^\d{4}-\d{2}(-\d{2}(T[\d:.]+(Z|[+-]\d{2}:\d{2})?)?)?$/.test(value)) {
      const t = Date.parse(value.length === 7 ? `${value}-01T00:00:00Z` : value.length === 10 ? `${value}T00:00:00Z` : value);
      return Number.isFinite(t) ? t : undefined;
    }
    return undefined;
  }
  if (field.semantic === "year") return typeof value === "number" && Number.isInteger(value) ? value : typeof value === "string" && /^\d{4}$/.test(value) ? Number(value) : undefined;
  if (typeof value === "string" || typeof value === "number") return value;
  return undefined;
}

/* Ticks ------------------------------------------------------------------------------------ */

/** Round, evenly spaced ticks that cover [min, max]. Whole steps only, when asked. */
export function niceDomain(min: number, max: number, whole = false, count = 5): { min: number; max: number; ticks: number[] } {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return { min: 0, max: 1, ticks: [0, 1] };
  // Nothing to spread: all zero stands on zero; one value gets room either side.
  if (!(max - min > (Math.abs(max) + Math.abs(min)) * 1e-9 && max - min > 1e-200)) {
    if (min === 0 && max === 0) return { min: 0, max: 1, ticks: whole ? [0, 1] : [0, 0.25, 0.5, 0.75, 1] };
    const pad = Math.abs(max) * 0.1 > 1e-200 ? Math.abs(max) * 0.1 : 1;
    min -= pad;
    max += pad;
  }
  const raw = (max - min) / Math.max(1, count - 1);
  const power = 10 ** Math.floor(Math.log10(raw));
  let step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw) ?? 10 * power;
  if (whole) step = Math.max(1, Math.ceil(step));
  let lo = Math.floor(min / step) * step;
  let hi = Math.ceil(max / step) * step;
  // Division can round a value just past zero back onto it; the domain still has to cover it.
  if (lo > min) lo -= step;
  if (hi < max) hi += step;
  const ticks: number[] = [];
  for (let t = lo; t <= hi + step / 2; t += step) ticks.push(Number(t.toPrecision(12)));
  return { min: lo, max: hi, ticks };
}

/* Thinning ----------------------------------------------------------------------------------- */

/**
 * Largest-Triangle-Three-Buckets: keeps the first and last point and, in each bucket between, the one
 * that keeps the line's shape. Gaps (null) are kept, so a break in the data stays a break.
 */
export function lttb(points: readonly VizPoint[], xs: readonly number[], threshold: number): VizPoint[] {
  if (threshold >= points.length || threshold < 3) return points.slice();
  const out: VizPoint[] = [points[0]!];
  const every = (points.length - 2) / (threshold - 2);
  let a = 0;
  for (let b = 0; b < threshold - 2; b++) {
    const start = Math.floor(b * every) + 1;
    const end = Math.min(Math.floor((b + 1) * every) + 1, points.length - 1);
    const nextEnd = Math.min(Math.floor((b + 2) * every) + 1, points.length);
    let ax = 0;
    let ay = 0;
    let n = 0;
    for (let j = end; j < nextEnd; j++) {
      const y = points[j]!.y;
      if (y === null) continue;
      ax += xs[points[j]!.i]!;
      ay += y;
      n++;
    }
    if (n) {
      ax /= n;
      ay /= n;
    }
    let best = start;
    let area = -1;
    const pa = points[a]!;
    for (let j = start; j < end; j++) {
      const p = points[j]!;
      if (p.y === null) {
        best = j;
        break;
      }
      const s = pa.y === null ? 0 : Math.abs((xs[pa.i]! - ax) * (p.y - pa.y) - (xs[pa.i]! - xs[p.i]!) * (ay - pa.y));
      if (s > area) {
        area = s;
        best = j;
      }
    }
    out.push(points[best]!);
    a = best;
  }
  out.push(points[points.length - 1]!);
  return out;
}

/* Labels ------------------------------------------------------------------------------------- */

/**
 * Shortens labels to `max` characters while keeping them apart: the end goes first; where that makes
 * two the same, the middle goes; where they share a beginning, it is dropped.
 */
export function shortenLabels(labels: readonly string[], max: number): string[] {
  const chars = (s: string) => Array.from(s);
  const end = (s: string) => (chars(s).length <= max ? s : chars(s).slice(0, max - 1).join("") + "…");
  const middle = (s: string) => {
    const c = chars(s);
    if (c.length <= max) return s;
    const head = Math.ceil((max - 1) / 2);
    return c.slice(0, head).join("") + "…" + c.slice(c.length - (max - 1 - head)).join("");
  };
  const unique = (list: string[]) => new Set(list).size === new Set(labels).size;
  let out = labels.map(end);
  if (unique(out)) return out;
  out = labels.map(middle);
  if (unique(out)) return out;
  // A shared beginning, such as "Region North East – ", carries nothing that tells them apart.
  let common = 0;
  const first = labels[0] ?? "";
  while (common < first.length && labels.every((l) => l[common] === first[common])) common++;
  const cut = first.lastIndexOf(" ", common) + 1;
  return labels.map((l) => middle(cut > 0 ? "…" + l.slice(cut) : l));
}

/* Words for values --------------------------------------------------------------------------- */

/** One formatter for axes, tooltips and tables, so a figure reads the same everywhere. */
export function formatValue(value: number | null, semantic: Semantic, unit?: string, options: { compact?: boolean; locale?: string } = {}): string {
  if (value === null) return "No value";
  const locale = options.locale ?? "en-US";
  const compact = options.compact && Math.abs(value) >= 10_000 ? { notation: "compact" as const, maximumFractionDigits: 1 } : {};
  switch (semantic) {
    case "money":
      if (unit && /^[A-Z]{3}$/.test(unit)) return new Intl.NumberFormat(locale, { style: "currency", currency: unit, maximumFractionDigits: Number.isInteger(value) ? 0 : 2, ...compact }).format(value);
      break;
    case "percent":
      return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value)}%`;
    case "ratio":
      return new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 }).format(value);
    case "duration":
      return value < 1000 ? `${Math.round(value)} ms` : value < 60_000 ? `${(value / 1000).toFixed(1)} s` : value < 3_600_000 ? `${(value / 60_000).toFixed(1)} min` : `${(value / 3_600_000).toFixed(1)} h`;
    case "year":
      return String(value);
    case "time":
      return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(value);
    case "temperature":
      return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value)}${unit ?? "°"}`;
  }
  const text = new Intl.NumberFormat(locale, { maximumFractionDigits: WHOLE.has(semantic) ? 0 : 2, ...compact }).format(value);
  return unit && semantic !== "money" ? `${text} ${unit}` : unit ? `${text} ${unit}` : text;
}

/** The whole name of a time, at the grain the data has: "May 2026" for months, not "May 1, 2026". */
function timeName(t: number, span: number, locale: string, daily = false): string {
  const day = 86_400_000;
  const o: Intl.DateTimeFormatOptions = daily && span > 2 * day ? { day: "numeric", month: "short", year: "numeric" } : span > 2 * 365 * day ? { year: "numeric" } : span > 60 * day ? { month: "long", year: "numeric" } : span > 2 * day ? { day: "numeric", month: "short", year: "numeric" } : { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" };
  return new Intl.DateTimeFormat(locale, { ...o, timeZone: "UTC" }).format(t);
}

function timeLabel(t: number, span: number, oneYear: boolean, locale: string): string {
  const day = 86_400_000;
  // "Jan 26" reads as a day; a month across years carries its full year, and within one year none.
  const o: Intl.DateTimeFormatOptions = span > 2 * 365 * day ? { year: "numeric" } : span > 60 * day ? (oneYear ? { month: "short" } : { month: "short", year: "numeric" }) : span > 2 * day ? { day: "numeric", month: "short" } : { hour: "2-digit", minute: "2-digit" };
  return new Intl.DateTimeFormat(locale, { ...o, timeZone: "UTC" }).format(t);
}

/* The normalizer ----------------------------------------------------------------------------- */

const ID = /^[A-Za-z0-9_.:-]{1,64}$/;

/** Checks a chart against its data and returns one description every painter draws the same way. */
export function normalizeChart(spec: ChartSpec, data: unknown, options: NormalizeOptions = {}): NormalizeResult {
  const no = (reason: string): NormalizeResult => ({ ok: false, reason });
  const locale = options.locale ?? "en-US";
  if (!ID.test(spec.id)) return no("The chart id is not a plain id");
  if (!Array.isArray(data)) return no("The data is not a list of rows");
  if (data.length > MAX_ROWS) return no(`More than ${MAX_ROWS.toLocaleString("en-US")} rows`);
  if (spec.series.length === 0 || spec.series.length > MAX_SERIES) return no(`A chart needs 1 to ${MAX_SERIES} series`);
  const ids = new Set<string>();
  for (const s of spec.series) {
    if (!ID.test(s.id) || ids.has(s.id)) return no(`Series id "${s.id}" is not a unique plain id`);
    ids.add(s.id);
    if (!MEASURES.has(s.semantic)) return no(`Series "${s.id}" is a ${s.semantic}, not something to plot`);
  }
  // One scale only. Two units would need a second axis, which suggests a link the data may not have.
  const units = new Set(spec.series.map((s) => `${s.semantic}|${s.unit ?? ""}`));
  if (units.size > 1) return no("The series are in different units; split them into one chart per unit (splitByUnit)");
  if (spec.x.semantic === "id") return no("An id is not an axis");

  const rows = data as unknown[];
  const xs: (number | string)[] = [];
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (typeof row !== "object" || row === null || Array.isArray(row)) return no(`Row ${i} is not a record`);
    const x = xValue((row as Record<string, unknown>)[spec.x.key], spec.x);
    if (x === undefined) return no(`Row ${i} has no readable ${spec.x.label}`);
    xs.push(x);
  }
  const kind: XKind = spec.x.semantic === "time" ? "time" : xs.every((x) => typeof x === "number") && spec.x.semantic !== "category" && spec.x.semantic !== "year" ? "number" : "category";
  if (kind !== "category") {
    for (let i = 1; i < xs.length; i++) if ((xs[i] as number) < (xs[i - 1] as number)) return no(`The ${spec.x.label} values are not in order`);
  }

  let lo = Infinity;
  let hi = -Infinity;
  let whole = spec.series.every((s) => WHOLE.has(s.semantic));
  const series: VizSeries[] = [];
  for (const s of spec.series) {
    const points: VizPoint[] = [];
    for (let i = 0; i < rows.length; i++) {
      const y = measure((rows[i] as Record<string, unknown>)[s.key], s.semantic);
      if (y === undefined) return no(`Row ${i} has a ${s.label} that is not a number`);
      if (y !== null) {
        lo = Math.min(lo, y);
        hi = Math.max(hi, y);
        if (!Number.isInteger(y)) whole = false;
      }
      points.push({ i, y });
    }
    series.push({ id: s.id, label: s.label, semantic: s.semantic, ...(s.unit ? { unit: s.unit } : {}), points });
  }
  if (lo === Infinity) {
    lo = 0;
    hi = 1;
  }
  // Bars stand on zero; a line may start nearer its values, but never pretends a fall is from zero.
  // Bars and areas stand on zero. A line may start nearer its values when they sit far from zero,
  // with room below so the lowest point is not on the floor.
  if (spec.mark !== "line" || lo <= 0 || lo < hi / 2) lo = Math.min(0, lo);
  else lo -= (hi - lo) * 0.2;
  if (spec.mark !== "line") hi = Math.max(0, hi);
  const domain = niceDomain(lo, hi, whole);

  const maxPoints = Math.max(3, options.maxPoints ?? 600);
  let approximate: NormalizedChart["approximate"];
  if (spec.mark !== "bar" && rows.length > maxPoints) {
    const numeric = xs.map((x, i) => (typeof x === "number" ? x : i));
    for (let k = 0; k < series.length; k++) series[k] = { ...series[k]!, points: lttb(series[k]!.points, numeric, maxPoints) };
    approximate = { shown: series[0]!.points.length, total: rows.length };
  }

  const span = kind === "time" && xs.length > 1 ? (xs[xs.length - 1] as number) - (xs[0] as number) : 0;
  const oneYear = kind === "time" && xs.length > 0 && new Date(xs[0] as number).getUTCFullYear() === new Date(xs[xs.length - 1] as number).getUTCFullYear();
  let raw = xs.map((x) => (kind === "time" ? timeLabel(x as number, span, oneYear, locale) : spec.x.semantic === "year" ? String(x) : typeof x === "number" ? formatValue(x, spec.x.semantic, spec.x.unit, { locale }) : x));
  // Weekly points named by month repeat ("Jan, Jan, Feb"); name them by day instead.
  const daily = kind === "time" && new Set(raw).size < raw.length;
  if (daily) raw = xs.map((x) => new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", timeZone: "UTC" }).format(x as number));
  const longest = Math.max(0, ...raw.map((l) => Array.from(l).length));
  const orientation = spec.mark === "bar" && kind === "category" && (longest > 14 || raw.length > 8) ? "horizontal" : "vertical";
  const labels = shortenLabels(raw, orientation === "horizontal" ? 22 : 12);

  const first = spec.series[0]!;
  const identity = spec.datum ? datumIds(rows as Record<string, unknown>[], spec.datum.key) : undefined;
  return {
    ok: true,
    chart: {
      id: spec.id,
      title: spec.title,
      mark: spec.mark,
      x: { label: spec.x.label, kind, semantic: spec.x.semantic, values: xs, labels },
      series,
      semantic: first.semantic,
      ...(first.unit ? { unit: first.unit } : {}),
      domain,
      orientation,
      ...(approximate ? { approximate } : {}),
      ...(identity ? (typeof identity === "string" ? { identity } : { datums: identity }) : {}),
      table: {
        columns: [spec.x, ...spec.series],
        rows: rows.map((_, i) => [kind === "time" ? timeName(xs[i] as number, span, locale, daily) : raw[i]!, ...series.map((s) => measure((rows[i] as Record<string, unknown>)[spec.series.find((f) => f.id === s.id)!.key], s.semantic) ?? null)]),
      },
    },
  };
}

const DATUM = /^[\w.:-]{1,64}$/;

/**
 * Every row's datum id, or why there cannot be one. Ids are unique across the chart's rows (one row is
 * one observation; a point is its series id with its datum id). Text and numbers are never mixed, so
 * 1 and "1" cannot be taken for the same observation.
 */
function datumIds(rows: readonly Record<string, unknown>[], key: string): string[] | string {
  const ids: string[] = [];
  const seen = new Set<string>();
  let kind: string | undefined;
  for (let i = 0; i < rows.length; i++) {
    const v = rows[i]![key];
    const id = typeof v === "string" ? v : typeof v === "number" && Number.isFinite(v) ? String(v) : undefined;
    if (id === undefined || !DATUM.test(id)) return `Row ${i} has no plain datum id`;
    if (kind !== undefined && kind !== typeof v) return "The datum ids mix numbers and text";
    kind = typeof v;
    if (seen.has(id)) return `Datum id "${id}" is used by more than one row`;
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

export interface MorphPair {
  readonly series: string;
  readonly datum: string;
}
/** Why two charts crossfade instead of moving their marks: stable codes for tests and devtools. */
export type MorphRefusal = "missing-datum-identity" | "duplicate-datum-identity" | "incompatible-x-dimension" | "unsupported-mark-topology" | "incompatible-grouping" | "incompatible-units";
export type MorphPlan =
  | { readonly ok: true; readonly keep: readonly (MorphPair & { readonly from: number; readonly to: number })[]; readonly enter: readonly (MorphPair & { readonly to: number })[]; readonly leave: readonly (MorphPair & { readonly from: number })[] }
  | { readonly ok: false; readonly code: MorphRefusal; readonly reason: string };

const refuse = (code: MorphRefusal, reason: string): MorphPlan => ({ ok: false, code, reason });

/**
 * The one identity check every chart transition uses (ADR-042): which observation in one chart is
 * which in the other, or why there is no such correspondence. Both charts must name their
 * observations, share the x dimension and the series, and keep every shared observation at the same
 * place along the axis. A transition that animates marks may only do so on top of this.
 */
export function correspond(from: NormalizedChart, to: NormalizedChart): MorphPlan {
  if (!from.datums || !to.datums) {
    const why = from.identity ?? to.identity;
    return refuse(why?.includes("more than one row") ? "duplicate-datum-identity" : "missing-datum-identity", why ?? "The charts do not name their observations (datum)");
  }
  if (from.x.kind !== to.x.kind || from.x.semantic !== to.x.semantic || from.x.label !== to.x.label) return refuse("incompatible-x-dimension", "The charts are along different axes");
  const ids = (c: NormalizedChart) => c.series.map((s) => s.id).sort().join("\u0000");
  if (ids(from) !== ids(to)) return refuse("incompatible-grouping", "The charts show different series");
  const index = (c: NormalizedChart) => {
    const m = new Map<string, number>();
    for (const s of c.series) for (const p of s.points) if (p.y !== null) m.set(`${s.id}\u0000${c.datums![p.i]}`, p.i);
    return m;
  };
  const a = index(from);
  const b = index(to);
  const split = (k: string) => {
    const [series, datum] = k.split("\u0000") as [string, string];
    return { series, datum };
  };
  const keep = [...b].filter(([k]) => a.has(k)).map(([k, j]) => ({ ...split(k), from: a.get(k)!, to: j }));
  // The same observation somewhere else along the axis has changed what it means, not just where it is.
  const moved = keep.find((p) => from.x.values[p.from] !== to.x.values[p.to]);
  if (moved) return refuse("incompatible-x-dimension", `Datum "${moved.datum}" is at a different place along the axis`);
  return {
    ok: true,
    keep,
    enter: [...b].filter(([k]) => !a.has(k)).map(([k, j]) => ({ ...split(k), to: j })),
    leave: [...a].filter(([k]) => !b.has(k)).map(([k, i]) => ({ ...split(k), from: i })),
  };
}

/**
 * Where the rows a reader picked (their place, or a span) are once the chart changes, by the same
 * identity every transition uses: a row is its datum id. Without ids a row is only kept while the
 * x values are unchanged. Rows that are gone come back as undefined, never a neighbour's.
 */
export function carryRows(from: NormalizedChart, to: NormalizedChart, rows: readonly number[]): (number | undefined)[] {
  if (from.datums && to.datums) {
    const at = new Map(to.datums.map((d, i) => [String(d), i]));
    return rows.map((i) => {
      const d = from.datums![i];
      return d === undefined ? undefined : at.get(String(d));
    });
  }
  const same = !from.datums && !to.datums && from.x.values.length === to.x.values.length && from.x.values.every((v, i) => v === to.x.values[i]);
  return rows.map((i) => (same && i < to.x.values.length ? i : undefined));
}

/**
 * Whether a bar chart can become a line chart of the same observations, or back. One bar per
 * observation (no groups), both upright, on top of `correspond`. Anything else crossfades, which never
 * suggests that one mark turned into another.
 */
export function morphPlan(from: NormalizedChart, to: NormalizedChart): MorphPlan {
  const marks = new Set([from.mark, to.mark]);
  if (!(marks.has("bar") && marks.has("line"))) return refuse("unsupported-mark-topology", "Only a bar chart and a line chart morph into each other");
  if (from.orientation !== "vertical" || to.orientation !== "vertical") return refuse("unsupported-mark-topology", "Sideways bars do not become a line");
  if ((from.mark === "bar" ? from : to).series.length > 1) return refuse("unsupported-mark-topology", "Grouped bars are not one bar per observation");
  return correspond(from, to);
}

/**
 * Whether new values for the same chart may move its marks to their new places (chart.update): the
 * same mark, direction and unit, on top of `correspond`. A move shows the same observation somewhere
 * new; numbers are never counted through in-between values, and the tooltip and table show the new
 * ones at once.
 */
export function updatePlan(from: NormalizedChart, to: NormalizedChart): MorphPlan {
  if (from.mark !== to.mark || from.orientation !== to.orientation) return refuse("unsupported-mark-topology", "The charts draw different marks");
  if (from.semantic !== to.semantic || from.unit !== to.unit) return refuse("incompatible-units", "The charts are in different units");
  return correspond(from, to);
}

/** One chart per unit, for series a single scale cannot hold. */
export function splitByUnit(spec: ChartSpec): ChartSpec[] {
  const groups = new Map<string, SeriesSpec[]>();
  for (const s of spec.series) {
    const key = `${s.semantic}|${s.unit ?? ""}`;
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }
  if (groups.size === 1) return [spec];
  return [...groups.values()].map((series, n) => ({ ...spec, id: `${spec.id}-${n + 1}`, title: `${spec.title} (${series[0]!.unit ?? series[0]!.semantic})`, series }));
}

/* Geometry both painters share --------------------------------------------------------------- */

export interface Frame {
  readonly width: number;
  readonly height: number;
  /** Inner plot area, in CSS pixels from the top left of the drawing. */
  readonly plot: { readonly left: number; readonly top: number; readonly width: number; readonly height: number };
}

/** Where a row and a value land. The same numbers for SVG and Canvas, so they draw alike. */
export function placer(chart: NormalizedChart, frame: Frame) {
  const { plot } = frame;
  const n = chart.x.values.length;
  const numeric = chart.x.kind !== "category";
  const first = numeric ? (chart.x.values[0] as number) : 0;
  const last = numeric ? (chart.x.values[n - 1] as number) : n - 1;
  const band = chart.mark === "bar" ? (chart.orientation === "horizontal" ? plot.height : plot.width) / Math.max(1, n) : 0;
  const along = (i: number) => {
    if (chart.mark === "bar") return (chart.orientation === "horizontal" ? plot.top : plot.left) + band * (i + 0.5);
    if (n === 1) return plot.left + plot.width / 2;
    const v = numeric ? (chart.x.values[i] as number) : i;
    return plot.left + ((v - first) / (last - first || 1)) * plot.width;
  };
  const { min, max } = chart.domain;
  const value = (y: number) => (chart.orientation === "horizontal" ? plot.left + ((y - min) / (max - min)) * plot.width : plot.top + plot.height - ((y - min) / (max - min)) * plot.height);
  /** The row nearest a pixel along the axis, or nothing outside the plot. */
  const nearest = (px: number): number | null => {
    const lo = chart.orientation === "horizontal" ? plot.top : plot.left;
    const size = chart.orientation === "horizontal" ? plot.height : plot.width;
    if (px < lo - 1 || px > lo + size + 1 || n === 0) return null;
    if (chart.mark === "bar") return Math.min(n - 1, Math.max(0, Math.floor((px - lo) / band)));
    let best = 0;
    let gap = Infinity;
    for (let i = 0; i < n; i++) {
      const d = Math.abs(along(i) - px);
      if (d < gap) {
        gap = d;
        best = i;
      }
    }
    return best;
  };
  return { along, value, nearest, band };
}
