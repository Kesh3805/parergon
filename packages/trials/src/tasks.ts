/**
 * Questions with one right answer, each over rows made up for it. The answer is worked out from the rows, before any
 * layout exists, and a question whose answer is too close to call is thrown away and made again.
 */
import type { Surface } from "@parergon/core";
import type { Focus } from "./variants.js";

export type Kind = "find" | "compare" | "trend" | "share" | "choose";
export const KINDS: readonly Kind[] = ["find", "compare", "trend", "share", "choose"];

type Row = { readonly [field: string]: string | number };
export interface Task {
  /** The seed it is made from. The same seed gives the same question, so nothing else has to be kept. */
  readonly id: string;
  readonly kind: Kind;
  readonly question: string;
  readonly data: { readonly rows: readonly Row[] };
  readonly options: readonly string[];
  /** Every answer that counts as right. */
  readonly right: readonly string[];
  /** The fixed layout all others are measured against. */
  readonly control: Surface;
  readonly focus: Focus | undefined;
}

/** Numbers that look random and are the same for the same seed, on every machine. */
export function randomFrom(seed: string): () => number {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.codePointAt(0)!, 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

const PLACES = ["Alder", "Birch", "Cedar", "Dogwood", "Elm", "Fir", "Hazel", "Juniper", "Larch", "Maple", "Oak", "Pine", "Rowan", "Spruce", "Willow", "Yew"];
/** What is counted, and in what. Fields are named as a heading would be, so every layout can say the same without a label of its own. The names are plain, so that nobody's trade gives them an advantage. */
const SUBJECTS = [
  { place: "shop", measure: "sales", field: "Sales", unit: "USD", low: 12000, high: 48000, step: 50 },
  { place: "library", measure: "visits", field: "Visits", unit: undefined, low: 800, high: 5200, step: 5 },
  { place: "bakery", measure: "orders", field: "Orders", unit: undefined, low: 140, high: 960, step: 1 },
  { place: "depot", measure: "fuel cost", field: "Fuel cost", unit: "USD", low: 2100, high: 9800, step: 10 },
] as const;

const one = (type: string, props: object): Surface => ({ id: "answer", revision: 0, rootId: "main", nodes: { main: { id: "main", type, props: props as never } } });
const ROWS = { path: "/rows" };
const upper = (s: string) => s[0]!.toUpperCase() + s.slice(1);
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Every row that has the most, and how far ahead of the next it is. Ties are all right. */
export function leaders(rows: readonly Row[], score: (r: Row) => number): { readonly rows: readonly Row[]; readonly lead: number } {
  const best = Math.max(...rows.map(score));
  const first = rows.filter((r) => score(r) === best);
  const rest = rows.filter((r) => score(r) !== best).map(score);
  return { rows: first, lead: rest.length === 0 ? 0 : best - Math.max(...rest) };
}

/** The first field is the one that names a row. */
const named = (rows: readonly Row[]) => rows.map((r) => Object.values(r)[0] as string);

type Draft = Omit<Task, "id" | "kind"> | undefined;
type Random = () => number;

const MAKE: { readonly [K in Kind]: (random: Random) => Draft } = {
  find(random) {
    const s = SUBJECTS[Math.floor(random() * SUBJECTS.length)]!;
    const rows = shuffled(PLACES, random).slice(0, 8).map((name) => ({ [upper(s.place)]: name, [s.field]: amount(random, s) }));
    const { rows: first, lead } = leaders(rows, (r) => r[s.field] as number);
    const top = first[0]![s.field] as number;
    // Close enough to need a look, and not so close that a pixel decides it.
    if (first.length > 1 || lead < top * 0.04 || lead > top * 0.15) return undefined;
    const second = leaders(rows.filter((r) => !first.includes(r)), (r) => r[s.field] as number);
    if (second.rows.length > 1 || second.lead < top * 0.04) return undefined;
    return {
      question: `Which ${s.place} had the second most ${s.measure}?`, data: { rows }, options: named(rows).sort(),
      right: named(second.rows),
      control: one("BarChart", { title: `${upper(s.measure)} by ${s.place}`, data: ROWS, x: upper(s.place), y: [s.field], ...(s.unit ? { unit: s.unit } : {}) }),
      focus: { by: s.field, pick: "max" },
    };
  },
  compare(random) {
    const s = SUBJECTS[Math.floor(random() * SUBJECTS.length)]!;
    const rows = shuffled(PLACES, random).slice(0, 7).map((name) => {
      const before = amount(random, s);
      return { [upper(s.place)]: name, Spring: before, Autumn: Math.round((before * (0.7 + random() * 0.6)) / s.step) * s.step };
    });
    const gap = (r: Row) => Math.abs((r["Autumn"] as number) - (r["Spring"] as number));
    const { rows: first, lead } = leaders(rows, gap);
    if (first.length > 1 || lead < gap(first[0]!) * 0.2) return undefined;
    return {
      question: `In which ${s.place} did ${s.measure} change the most, up or down, from spring to autumn?`, data: { rows }, options: named(rows).sort(), right: named(first),
      control: one("BarChart", { title: `${upper(s.measure)} by ${s.place}`, data: ROWS, x: upper(s.place), y: ["Spring", "Autumn"], ...(s.unit ? { unit: s.unit } : {}) }),
      focus: undefined,
    };
  },
  trend(random) {
    const s = SUBJECTS[Math.floor(random() * SUBJECTS.length)]!;
    let level = s.low + random() * (s.high - s.low);
    const rows = Array.from({ length: 12 }, (_, i) => {
      const next = level + (random() - 0.5) * (s.high - s.low) * 0.5;
      // It turns back at the edge. Held there instead, it would sit at one figure for months.
      level = next < s.low ? 2 * s.low - next : next > s.high ? 2 * s.high - next : next;
      // The same text in every layout. A date is written out on an axis and not in a table, and that would be a second trial.
      return { Month: MONTHS[i]!.slice(0, 3), [s.field]: Math.round(level / s.step) * s.step };
    });
    const falls = rows.slice(1).map((r, i) => ({ month: MONTHS[i + 1]!, fall: (rows[i]![s.field] as number) - (r[s.field] as number) }));
    const { rows: first, lead } = leaders(falls, (r) => r["fall"] as number);
    const most = first[0]!["fall"] as number;
    if (first.length > 1 || most <= 0 || lead < most * 0.2) return undefined;
    return {
      question: `In which month did ${s.measure} fall the most from the month before?`, data: { rows }, options: falls.map((f) => f.month), right: first.map((r) => r["month"] as string),
      control: one("LineChart", { title: `${upper(s.measure)} by month`, data: ROWS, x: "Month", y: [s.field], ...(s.unit ? { unit: s.unit } : {}) }),
      focus: undefined,
    };
  },
  share(random) {
    const s = SUBJECTS[Math.floor(random() * SUBJECTS.length)]!;
    const rows = shuffled(PLACES, random).slice(0, 5).map((name) => ({ [upper(s.place)]: name, [s.field]: amount(random, s) }));
    const total = rows.reduce((n, r) => n + (r[s.field] as number), 0);
    const asked = rows[Math.floor(random() * rows.length)]!;
    const share = ((asked[s.field] as number) / total) * 100;
    const near = Math.round(share / 10) * 10;
    if (near < 10 || near > 50 || Math.abs(share - near) > 2) return undefined;
    return {
      question: `About what share of all ${s.measure} came from ${named([asked])[0]}?`, data: { rows }, options: [10, 20, 30, 40, 50].map((n) => `${n}%`), right: [`${near}%`],
      control: one("BarChart", { title: `${upper(s.measure)} by ${s.place}`, data: ROWS, x: upper(s.place), y: [s.field], ...(s.unit ? { unit: s.unit } : {}) }),
      focus: undefined,
    };
  },
  choose(random) {
    const rows = shuffled(PLACES, random).slice(0, 7).map((name) => ({ Supplier: name, Price: 80 + Math.round(random() * 240), "On time": Math.round(880 + random() * 115) / 10 }));
    const fit = rows.filter((r) => r["On time"] >= 95);
    if (fit.length < 2 || fit.length > 5 || rows.some((r) => Math.abs(r["On time"] - 95) < 0.3)) return undefined;
    const { rows: first, lead } = leaders(fit, (r) => -(r["Price"] as number));
    if (first.length > 1 || lead < 6) return undefined;
    return {
      question: "Which supplier has the lowest price among those on time at least 95% of the time?", data: { rows }, options: named(rows).sort(), right: named(first),
      control: one("Table", { caption: "Suppliers", rows: ROWS, columns: [{ key: "Supplier", label: "Supplier" }, { key: "Price", label: "Price", unit: "USD", align: "end" }, { key: "On time", label: "On time", unit: "%", align: "end" }] }),
      focus: { by: "Price", pick: "min" },
    };
  },
};
function amount(random: Random, s: (typeof SUBJECTS)[number]): number {
  return Math.round((s.low + random() * (s.high - s.low)) / s.step) * s.step;
}

/** One question. The same kind and seed always give the same one. */
export function taskOf(kind: Kind, seed: string): Task {
  const random = randomFrom(`${kind} ${seed}`);
  for (let tries = 0; tries < 2000; tries++) {
    const draft = MAKE[kind](random);
    if (draft) return { ...draft, id: `${kind} ${seed}`, kind };
  }
  throw new Error(`No fair question of the kind "${kind}" came from this seed`);
}

/** The share of made-up questions that are thrown away, for the protocol. */
export function rejectedOf(kind: Kind, of: number): number {
  const random = randomFrom(`rejected ${kind}`);
  let out = 0;
  for (let i = 0; i < of; i++) if (!MAKE[kind](random)) out++;
  return out / of;
}
