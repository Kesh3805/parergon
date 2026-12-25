/** What the "your own JSON" section reads: samples shaped as real results are, and the engine's reasons in words. */
import { compose, describeData, humanize, tidy, type DataDescriptor, type FixProblem, type Fixes, type ManifestEntry, type TidyIssue } from "@parergon/core";
import { faultIn } from "./fault";

const rows = <T,>(list: Record<string, number>, row: (name: string, n: number) => T) => Object.entries(list).map(([name, n]) => row(name, n));

export const SAMPLES = {
  energy: {
    label: "Energy use",
    data: {
      currency: "GBP",
      total_cost: 412.6,
      used_kwh: 1694,
      months: [["2026-01", 96.4], ["2026-02", 84.1], ["2026-03", 71.2], ["2026-04", 58.9], ["2026-05", 52.3], ["2026-06", 49.7]].map(([month, cost]) => ({ month, cost })),
      rooms: rows({ Kitchen: 640, "Living room": 418, Bathroom: 371, Bedroom: 265 }, (room, used_kwh) => ({ room, used_kwh })),
    },
  },
  order: {
    label: "An order",
    data: {
      order_id: "A-2291",
      customer: "Ines Moreau",
      status: "Out for delivery",
      placed: "2026-06-12",
      total: 252.5,
      currency: "USD",
      items: [{ item: "Ridge 2 tent", quantity: 1, price: 179 }, { item: "Camp stove", quantity: 1, price: 45 }, { item: "Wool blanket", quantity: 1, price: 28.5 }],
    },
  },
  api: {
    label: "API health",
    data: ["01", "02", "03", "04", "05", "06", "07"].map((day, i) => ({ date: `2026-06-${day}`, latency_ms: [212, 208, 231, 344, 226, 205, 198][i], errors_pct: [0.4, 0.4, 0.6, 2.1, 0.5, 0.3, 0.3][i] })),
  },
  payments: {
    label: "Nested rows",
    data: { payments: [["pay_81", 1240, "Harbour Foods", "Lisbon"], ["pay_82", 865, "Northlight Studio", "Oslo"], ["pay_83", 412, "Fern & Co", "Leeds"]].map(([id, total, name, city]) => ({ id, amount: { usd: total }, customer: { name, city } })) },
  },
  tasks: { label: "A to-do list", data: { month_end: [{ task: "Count the stock", done: true }, { task: "Close the books", done: true }, { task: "Send the report", done: false }] } },
  mixed: { label: "Dates out of order", data: [["2026-04", 471], ["2026-01", 412], ["2026-06", 522], ["2026-02", 398]].map(([month, visits]) => ({ month, visits })) },
} as const;
export type Sample = keyof typeof SAMPLES;

/** More than this is not something to read in a box on a page. */
export const MAX_TEXT = 200_000;

/** Past this many rows the engine keeps to a table. */
const MOST_BARS = 12;

const NAMES: Record<string, string> = { Kpi: "figure", LineChart: "line chart", BarChart: "bars", DonutChart: "donut", Table: "table", Checklist: "checklist", Timeline: "timeline", KeyValue: "list of facts" };

/** Why rows with a date and nothing else to call them by are not a trend. */
function undated(e: ManifestEntry, rows: unknown): string | undefined {
  const field = e.fields?.find((f) => f.type === "date" && !f.nullable)?.name;
  if (field === undefined || !Array.isArray(rows)) return undefined;
  const all = (name: string) => rows.map((row: Record<string, unknown>) => String(row[name]));
  if (e.fields!.some((f) => f.type === "string" && new Set(all(f.name)).size === rows.length)) return undefined;
  const dates = all(field);
  if (new Set(dates.map((d) => d.slice(0, 10))).size < dates.length) return "some share a day";
  const goes = (test: (a: string, b: string) => boolean) => dates.every((d, i) => i === 0 || test(dates[i - 1]!, d));
  return goes((a, b) => a < b) || goes((a, b) => a > b) ? undefined : "the dates are not in order";
}

/** What the engine saw in one part of the data. Each is a fact from its own reading. */
function seen(e: ManifestEntry, chart: boolean, rows: unknown): string {
  const many = `${e.rowCount} ${e.rowCount === 1 ? "row" : "rows"}`;
  if (e.kind === "metric") return e.unit ? `one number, in ${e.unit}` : "one number, with its unit not settled";
  if (e.kind === "record") return "one thing with several fields";
  if (e.kind === "list") return "a name, and a tick or a date";
  if (e.time) return `${many}, with dates in order`;
  if (e.role === "evidence") return "the fields a chart leaves out";
  const dates = undated(e, rows);
  if (dates && e.measures?.length) return `${many}, but ${dates}, so no line`;
  if (!e.measures?.length) return `${many}, and nothing safe to compare on one axis`;
  return chart ? `${many} to compare` : e.rowCount! > MOST_BARS ? `${many}, too many for bars` : many;
}

/** One field a reader can correct. */
export interface Field {
  readonly path: string;
  readonly name: string;
  /** What it is called, and its unit, without a correction. */
  readonly label: string;
  readonly unit: string | undefined;
  readonly number: boolean;
}

export interface Part {
  readonly path: string;
  readonly drawn: string;
  readonly why: string;
  /** Where the part is in the data, as a correction names it. */
  readonly at: string;
  /** Empty when an earlier line already offers them. */
  readonly fields: readonly Field[];
  readonly rows: boolean;
}

interface Left {
  readonly path: string;
  readonly why: string;
  /** What to do to the data first, as code. */
  readonly fix?: string | undefined;
}

export interface Reading {
  readonly data: unknown;
  /** Whether its rows had to be opened up first. */
  readonly tidied?: boolean;
  readonly says: readonly DataDescriptor[];
  /** One line for each part: where it is, what it became, and why. */
  readonly parts: readonly Part[];
  /** What is in the data and not in the picture, and why. */
  readonly left: readonly Left[];
  /** Corrections that did not fit this data. */
  readonly problems: readonly FixProblem[];
  /** Said in place of the picture when there is nothing to show. */
  readonly none?: string;
}

/** Text that cannot be read, why, and the place to mark when there is one. */
export interface Refused {
  readonly why: string;
  readonly at?: number;
  readonly to?: number;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const said = (names: readonly string[]) => (names.length > 3 ? `${names.slice(0, 2).join(", ")} and ${names.length - 2} more` : names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0]!);
const EVERYTHING = "all of it";
/** How far in the engine reads. */
const DEEPEST = 4;
/** The most parts the engine describes at once. */
const MOST_PARTS = 12;
export const HIDDEN = "hidden by you";
const TOO_BIG = "too large to draw. It reads up to 10,000 rows, and 20,000 characters in one value";
/** What tidy could not open, when nothing else on the page says it. */
const UNOPENED: Partial<Record<TidyIssue["reason"], string>> = {
  collision: "has the name of a field that is already there",
  "uneven-rows": "some rows have more cells than there are column names, or fewer",
  "bad-headers": "a column has no name, or two have the same one",
};
const plain = (name: string) => /^[A-Za-z_$][\w$]*$/.test(name);

/** The last name in a path, when it can stand in code as it is. */
const inCode = (path: string) => {
  const name = path.split("/").at(-1)!;
  return plain(name) ? name : "rows";
};

/** Nothing is dropped in silence: each part the engine passed over, the reason, and what would bring it in. */
function leftOut(data: unknown, says: readonly DataDescriptor[], isDrawn: (path: string, name: string) => boolean): Left[] {
  const out: Left[] = [];
  const cut: string[] = [];
  const drawn = new Set(says.map((d) => d.path));
  const full = says.length >= MOST_PARTS;
  const walk = (value: unknown, path: string, depth: number) => {
    const add = (why: string, fix?: string) => void out.push({ path: path || EVERYTHING, why, fix });
    if (typeof value !== "object" || value === null) return;
    if (Array.isArray(value)) {
      if (value.length === 0) return add("an empty list");
      const cells = value.every(Array.isArray) ? (value[0] as unknown[]) : [];
      if (cells.length > 1 && cells.length <= 6) return add("cells with no names. Say what they are:", `tidy(result, { ${JSON.stringify(path)}: [${cells.map((_, i) => `"column ${i + 1}"`).join(", ")}] })`);
      if (!value.every(isObject)) return add(value.some(isObject) ? "some items are objects and some are not" : "plain values, with no names to show");
      if (depth > DEEPEST) return add("too far in to read");
      if (full && !drawn.has(path)) return void cut.push(path);
      const some = value.slice(0, 50);
      const inner = [...new Set(some.flatMap((row) => Object.keys(row).filter((k) => typeof row[k] === "object" && row[k] !== null)))].filter((k) => !isDrawn(path, k));
      const objects = inner.filter((k) => plain(k) && some.every((row) => row[k] == null || isObject(row[k])));
      const rows = inCode(path);
      const fix = objects.length === 0 ? undefined : drawn.has(path) ? `${rows}.map((row) => ({ ...row, ...row.${objects[0]!} }))` : `${rows}.map((row) => row.${objects[0]!})`;
      if (inner.length) add(`${said(inner)} ${inner.length === 1 ? "is" : "are"} nested inside each row${fix ? ". Flatten first:" : ""}`, fix);
      return;
    }
    if (depth > DEEPEST) return add("too far in to read");
    const entries = Object.entries(value);
    // Columns, as weather and analytics services send them: lists of the same length side by side.
    const lists = entries.filter(([, v]) => Array.isArray(v) && v.length > 1 && !v.some((x) => typeof x === "object" && x !== null));
    const columns = lists.length > 1 && lists.every(([, v]) => (v as unknown[]).length === (lists[0]![1] as unknown[]).length) ? lists.map(([k]) => k) : [];
    if (columns.some((k) => !isDrawn(path, k))) {
      const from = path ? inCode(path) : "data";
      const [first, ...others] = columns.filter(plain);
      add(`${said(columns)} are columns. Turn them into rows first:`, others.length ? `${from}.${first}.map((${first}, i) => ({ ${first}, ${others.slice(0, 2).map((k) => `${k}: ${from}.${k}[i]`).join(", ")} }))` : undefined);
    }
    const under = (k: string) => `${path}/${k.replace(/~/g, "~0").replace(/\//g, "~1")}`;
    if (full && !drawn.has(path) && entries.some(([k, v]) => v !== null && typeof v !== "object" && !drawn.has(under(k)))) cut.push(path);
    for (const [k, v] of entries) if (!columns.includes(k)) walk(v, under(k), depth + 1);
  };
  walk(data, "", 0);
  const first = cut.filter((p) => p !== "");
  if (first.length) out.unshift({ path: said(first), why: `past the ${MOST_PARTS} parts it reads at once. Pass a smaller piece of the result` });
  return out;
}

function nothing(data: unknown, left: Reading["left"]): string {
  if (Array.isArray(data) && data.length === 0) return "This list is empty. Add a row and it shows here.";
  if (isObject(data) && Object.keys(data).length === 0) return "This object is empty. Give it a name and a value.";
  if (data === null || typeof data !== "object") return "This is one value with no name. Try an object, or a list of objects.";
  if (left.length && left.every((l) => l.why === "an empty list")) return "Every list in here is empty, so there is nothing to show.";
  if (left.some((l) => l.why === TOO_BIG)) return "This is more than Parergon draws at once. Add it up first, or pass fewer rows.";
  return "Valid JSON, with nothing in it to draw yet.";
}

/** A byte order mark, and the fence around JSON copied out of a chat, are blanked out, so every place stays where it is. */
const bare = (text: string) => text.replace(/^\uFEFF|^\s*```\w*|```\s*$/g, (m) => m.replace(/\S|\uFEFF/g, " "));

/** Reads the text of the box. */
export function readText(typed: string, fixes: Fixes = {}): Reading | Refused {
  if (typed.length > MAX_TEXT) return { why: `That is ${typed.length.toLocaleString("en-US")} characters, and this page reads up to ${MAX_TEXT.toLocaleString("en-US")}. Try a smaller piece of it.` };
  const text = bare(typed);
  if (text.trim() === "") return { data: undefined, says: [], parts: [], left: [], problems: [], none: "Paste some JSON, or pick a sample." };
  let given: unknown;
  let broken = false;
  try {
    given = JSON.parse(text);
  } catch {
    broken = true;
  }
  // JSON.parse turns 1e999 into Infinity, which is not JSON any more.
  const fault = broken || /\d[eE]\+?\d{3}|\d{309}/.test(text) ? faultIn(text) : undefined;
  if (broken && !fault) return { why: "This is not valid JSON." };
  if (fault) {
    const before = text.slice(0, fault.at).split("\n");
    // In one very long line, the line number alone is no help.
    const column = before.at(-1)!.length > 200 ? `, character ${(before.at(-1)!.length + 1).toLocaleString("en-US")}` : "";
    return { ...fault, why: `Line ${before.length}${column}: ${fault.why}` };
  }
  const { data, issues } = tidy(given);
  const problems: FixProblem[] = [];
  const says = describeData(data, fixes, (p) => problems.push(p));
  // What the engine would say by itself, for the boxes a reader corrects.
  const guesses = describeData(data);
  const { surface, manifest, diagnostics } = compose({ messageId: "own", data, descriptors: says });
  const nodes = Object.values(surface?.nodes ?? {});
  // What is on the screen, by the place it is read from: no rule here can know it better.
  const drawnAt = new Set(nodes.flatMap(({ props }) => {
    const from = ((props["data"] ?? props["rows"]) as { path?: string } | undefined)?.path;
    return from === undefined ? [] : (((props["fields"] ?? props["columns"]) as { key: string }[] | undefined) ?? []).map((c) => `${from} ${c.key}`);
  }));
  const isDrawn = (path: string, name: string) => drawnAt.has(`${path} ${name}`);
  const left = leftOut(data, says, isDrawn).filter((l) => fixes[l.path] !== false);
  const at = (path: string) => path.split("/").slice(1).reduce<unknown>((v, k) => (v as Record<string, unknown> | undefined)?.[k.replace(/~1/g, "/").replace(/~0/g, "~")], data);
  for (const { path, reason } of issues) {
    // One that is still whole in its rows has a line already.
    const [list, field = ""] = path.split("/*/");
    const rows = at(list!);
    const gone = (reason === "too-deep" || reason === "a-list") && Array.isArray(rows) && !rows.some((r) => Object.hasOwn(r as object, field.split("/")[0]!));
    const why = gone ? (reason === "a-list" ? "a list inside a row, so no single value to show" : "nested further in than a column can show") : UNOPENED[reason];
    if (why && !isDrawn(list!, field.replaceAll("/", "."))) left.push({ path, why });
  }
  for (const { code, pointer } of diagnostics) if (code === "data.invalid" && manifest.entries.some((e) => e.path === pointer && e.status === "invalid")) left.unshift({ path: pointer || EVERYTHING, why: TOO_BIG, fix: undefined });
  const offered = new Set<string>();
  const fieldsOf = (e: ManifestEntry): Field[] => {
    if (offered.has(e.path)) return [];
    offered.add(e.path);
    const guess = guesses.filter((d) => d.path === e.path);
    if (e.kind === "metric") return [{ path: e.path, name: e.path.split("/").at(-1)! || "result", label: guess[0]?.label ?? e.label ?? "", unit: guess[0]?.unit, number: true }];
    const base = e.path + (e.kind === "record" ? "/" : "/*/");
    return (e.fields ?? [])
      .filter((f) => f.type !== "other" && f.type !== "null")
      .map((f) => ({ path: base + f.name.replace(/~/g, "~0").replace(/\//g, "~1"), name: f.name, label: guess.map((d) => (d.fields?.[f.name] || undefined)?.label).find(Boolean) ?? humanize(f.name), unit: guess.find((d) => d.measures?.includes(f.name))?.unit, number: f.type === "number" }));
  };
  const parts = manifest.entries.flatMap((e) => {
    const drawn = [...new Set(nodes.filter((n) => n.id.startsWith(`d${e.index}.`)).flatMap((n) => NAMES[n.type] ?? []))];
    const shared = manifest.entries.some((o) => o !== e && o.path === e.path) && e.measures?.length;
    return drawn.length ? [{ path: shared ? e.measures!.map((m) => m.split(".").at(-1)).join(", ") : e.path || EVERYTHING, drawn: drawn.join(" and "), why: seen(e, drawn.some((d) => d !== "table"), at(e.path)), at: e.path, fields: fieldsOf(e), rows: e.kind === "table" || e.kind === "series" }] : [];
  });
  // A single figure that is hidden has no line of its own to bring it back from.
  for (const [path, fix] of Object.entries(fixes)) if (fix === false && !parts.some((p) => p.fields.some((f) => f.path === path)) && !problems.some((p) => p.path === path)) left.unshift({ path, why: HIDDEN });
  return surface ? { data, tidied: data !== given, says, parts, left, problems } : { data, says, problems, parts: [], left: left.filter((l) => l.path !== EVERYTHING || l.why !== "an empty list"), none: nothing(data, left) };
}
