/** Examples for the analysis set, and the hard ones: too many, too few, missing, huge. All of it is sample data. */
import type { Fixture } from "./catalog-fixtures";

const bind = (path: string) => ({ path });
/** A spread of numbers that is the same on every load. */
const noise = (i: number, salt = 1) => (Math.sin(i * 12.9898 * salt) * 43758.5453) % 1;
const near = (i: number, salt: number) => (noise(i, salt) + noise(i + 99, salt) + noise(i + 7, salt * 1.7)) / 3;
const month = (i: number) => `${2025 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}`;

const replies = Array.from({ length: 164 }, (_, i) => ({ id: i, minutes: Math.max(1, Math.round(22 + 26 * near(i, 1.3) + (i % 9 === 0 ? 18 : 0) + (i === 60 ? 240 : 0))) }));
const signups = Array.from({ length: 24 }, (_, i) => {
  const trend = 4200 + 210 * i + 420 * Math.sin(i / 1.9);
  return i < 17 ? { month: month(i), actual: Math.round(trend + 260 * near(i, 2.1)), expected: null, low: null, high: null } : { month: month(i), actual: null, expected: Math.round(trend), low: Math.round(trend - 240 * Math.sqrt(i - 16) - 120), high: Math.round(trend + 300 * Math.sqrt(i - 16) + 120) };
});

const carriers = ["Nordpost", "Express Nine", "Coastline", "Two Wheels"].flatMap((carrier, c) => Array.from({ length: [46, 38, 30, 9][c]! }, (_, i) => ({ carrier, days: Number(Math.max(0.5, [3.4, 1.6, 4.8, 2.2][c]! + [2.6, 1.2, 4.2, 2][c]! * near(i, 1.1 + c) + (i === 11 ? [5, 3.5, 0, 0][c]! : 0)).toFixed(1)) })));
const cohorts = [1840, 2130, 1975, 2410, 2290, 2655].flatMap((began, c) => Array.from({ length: 7 - c }, (_, age) => ({ cohort: month(c + 12), age, people: Math.round(began * (age === 0 ? 1 : (0.46 + 0.018 * c) * age ** -0.38)) })));
const errors = Array.from({ length: 42 }, (_, i) => ({ day: new Date(Date.UTC(2026, 4, 1 + i)).toISOString().slice(0, 10), errors: Math.round(48 + 22 * near(i, 2.3) + (i === 17 ? 58 : 0)) }));

export const ANALYSIS_FIXTURES: { readonly [type: string]: Fixture } = {
  Histogram: {
    use: "Where most of many values lie. Point at a bar, or use the arrow keys, to read it.",
    data: { replies },
    node: { type: "Histogram", props: { title: "Minutes to first reply", data: bind("/replies"), value: "minutes", unit: "min" } },
  },
  Projection: {
    use: "What happened, what is expected, and how sure it is.",
    data: { signups, chance: 80 },
    node: { type: "Projection", props: { title: "Sign-ups", data: bind("/signups"), x: "month", actual: "actual", expected: "expected", low: "low", high: "high", chance: bind("/chance") } },
  },
  BoxPlot: {
    use: "How a value spreads within each group, side by side.",
    data: { carriers },
    node: { type: "BoxPlot", props: { title: "Days to deliver, by carrier", data: bind("/carriers"), by: "carrier", value: "days", unit: "days" } },
  },
  Retention: {
    use: "Who is still there as time goes on, for each group that began together.",
    data: { cohorts },
    node: { type: "Retention", props: { title: "Customers who stay", data: bind("/cohorts"), cohort: "cohort", age: "age", people: "people", every: "month" } },
  },
  ControlChart: {
    use: "Whether a measure is behaving as usual, or something happened.",
    data: { errors },
    node: { type: "ControlChart", props: { title: "Failed payments each day", data: bind("/errors"), x: "day", value: "errors" } },
  },
  Pareto: {
    use: "The few causes that make up most of a total.",
    data: { causes: [["Late delivery", 412], ["Wrong size", 268], ["Damaged box", 121], ["Wrong item", 58], ["Changed mind", 41], ["Missing part", 22], ["Colour differs", 14], ["Other", 9]].map(([cause, returns]) => ({ cause: cause!, returns: returns! })) },
    node: { type: "Pareto", props: { title: "Why orders come back", data: bind("/causes"), name: "cause", value: "returns", unit: "returns" } },
  },
  Sensitivity: {
    use: "Which assumption moves a result most.",
    data: { today: 184000, guesses: [{ guess: "Price", low: 121000, high: 247000 }, { guess: "Customers kept", low: 139000, high: 216000 }, { guess: "Cost of delivery", low: 161000, high: 203000 }, { guess: "New sign-ups", low: 168000, high: 199000 }, { guess: "Exchange rate", low: 178000, high: 191000 }] },
    node: { type: "Sensitivity", props: { title: "Profit next year", data: bind("/guesses"), name: "guess", low: "low", high: "high", base: bind("/today"), unit: "USD" } },
  },
  Experiment: {
    use: "Whether a change worked, or a gap this size could be luck.",
    data: { versions: [{ version: "Today’s page", people: 10480, paid: 431 }, { version: "Shorter form", people: 10395, paid: 538 }, { version: "New photo", people: 10512, paid: 447 }] },
    node: { type: "Experiment", props: { title: "Who went on to pay", data: bind("/versions"), name: "version", people: "people", did: "paid" } },
  },
  BreakEven: {
    use: "How many it takes to cover the costs, and what any other number would leave.",
    data: { cafe: { rent: 6400, price: 4.2, cost: 1.35, cups: 2610 } },
    node: { type: "BreakEven", props: { title: "The café, each month", fixed: bind("/cafe/rent"), price: bind("/cafe/price"), cost: bind("/cafe/cost"), now: bind("/cafe/cups"), noun: "cups", unit: "USD" } },
  },
  WhatIf: {
    use: "Figures that multiply to a result. Move one and see what it would take.",
    data: { shop: { visitors: 48200, rate: 2.4, order: 64.5, costs: 31000 } },
    node: { type: "WhatIf", props: { title: "Profit this month", factors: { Visitors: bind("/shop/visitors"), "Share who buy": bind("/shop/rate"), "Average order": bind("/shop/order") }, units: { "Share who buy": "%", "Average order": "USD" }, less: bind("/shop/costs"), lessLabel: "Costs", unit: "USD" } },
  },
};

const days = (n: number, value: (i: number) => number | null) => Array.from({ length: n }, (_, i) => ({ day: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), v: value(i) }));
const hard = (id: string, name: string, use: Fixture) => ({ id, name, fixture: use });
const histogram = (title: string, values: readonly number[], unit?: string): Fixture => ({ use: "", data: { rows: values.map((v) => ({ v })) }, node: { type: "Histogram", props: { title, data: bind("/rows"), value: "v", ...(unit ? { unit } : {}) } } });
const forecast = (title: string, rows: readonly object[], more: object = {}): Fixture => ({ use: "", data: { rows: rows as never }, node: { type: "Projection", props: { title, data: bind("/rows"), x: "day", actual: "v", expected: "e", low: "low", high: "high", unit: "USD", ...more } } });
const ahead = (from: number, n: number, value: (i: number) => object) => Array.from({ length: n }, (_, i) => ({ day: new Date(Date.UTC(2026, 0, 1 + from + i)).toISOString().slice(0, 10), v: null, ...value(i) }));

/** What each is hard for, beyond the states every component is put in. */
export const ANALYSIS_HARD: { readonly [type: string]: readonly { readonly id: string; readonly name: string; readonly fixture: Fixture }[] } = {
  Histogram: [
    hard("same", "All the same value", histogram("Seats on each plan", [5, 5, 5, 5, 5, 5, 5, 5], "seats")),
    hard("tiny", "Fractions, below and above zero", histogram("Change in error rate", Array.from({ length: 80 }, (_, i) => 0.004 * near(i, 1.9)), "ratio")),
    hard("rating", "Five whole values", histogram("Ratings", Array.from({ length: 90 }, (_, i) => [5, 4, 5, 3, 5, 4, 1, 5, 4, 2][i % 10]!))),
    hard("cents", "Large amounts in cents", histogram("Invoices", Array.from({ length: 60 }, (_, i) => 120_000_000 + Math.round(60_000_000 * near(i, 2.7))), "USD/100")),
  ],
  Projection: [
    hard("norange", "No range given", forecast("Takings", [...days(9, (i) => 400 + 40 * i), ...ahead(9, 4, (i) => ({ e: 760 + 40 * i }))])),
    hard("holes", "Days missing on both sides of today", forecast("Takings", [...days(12, (i) => (i === 3 || i === 7 || i === 9 ? null : 900 + 120 * Math.sin(i))), ...ahead(12, 6, (i) => (i === 2 ? {} : { e: 940 + 10 * i, low: 820 - 20 * i, high: 1060 + 30 * i }))])),
    hard("below", "Falls below zero", forecast("Cash", [...days(10, (i) => 52_000 - 4100 * i), ...ahead(10, 8, (i) => ({ e: 11_000 - 4100 * (i + 1), low: 4000 - 6400 * (i + 1), high: 16_000 - 2000 * (i + 1) }))])),
    hard("year", "A year of days", forecast("Takings", [...days(300, (i) => 2000 + 4 * i + 500 * Math.sin(i / 4) + 300 * near(i, 3)), ...ahead(300, 60, (i) => ({ e: 3200 + 4 * i, low: 2700 - 8 * i, high: 3700 + 16 * i }))])),
  ],
  WhatIf: [
    hard("cents", "A price in cents, and a share as a fraction", { use: "", data: { n: 1200, share: 0.9, price: 1250 }, node: { type: "WhatIf", props: { title: "Takings", factors: { Guests: bind("/n"), "Who order": bind("/share"), "Each pays": bind("/price") }, units: { "Who order": "ratio", "Each pays": "USD/100" }, unit: "USD" } } }),
    hard("loss", "Starts at a loss", { use: "", data: { n: 40, price: 12, costs: 900 }, node: { type: "WhatIf", props: { title: "Profit", factors: { Covers: bind("/n"), "Average bill": bind("/price") }, units: { "Average bill": "EUR" }, less: bind("/costs"), lessLabel: "Rent", unit: "EUR" } } }),
    hard("names", "Long names", { use: "", data: { a: 18_400_000_000, b: 3.275 }, node: { type: "WhatIf", props: { title: "Assets under management across all discretionary mandates, with the fee at list price", factors: { "Discretionary assets under management at quarter end": bind("/a"), "Weighted average management fee": bind("/b") }, units: { "Discretionary assets under management at quarter end": "USD", "Weighted average management fee": "%" }, unit: "USD" } } }),
  ],
  BoxPlot: [
    hard("few", "Five values or fewer in each", { use: "", data: { rows: [["A", 3], ["A", 4], ["B", 9], ["B", 2], ["B", 2], ["C", 5]].map(([g, v]) => ({ g: g!, v: v! })) }, node: { type: "BoxPlot", props: { title: "Hours to fix", data: bind("/rows"), by: "g", value: "v", unit: "h" } } }),
    hard("months", "Months, kept in order", { use: "", data: { rows: Array.from({ length: 240 }, (_, i) => ({ m: month(i % 8), v: Math.round(900 + 60 * (i % 8) + 500 * near(i, 1.7)) })) }, node: { type: "BoxPlot", props: { title: "Order value by month", data: bind("/rows"), by: "m", value: "v", unit: "USD" } } }),
  ],
  Retention: [
    hard("weeks", "Twelve weeks", { use: "", data: { rows: Array.from({ length: 12 }, (_, c) => c).flatMap((c) => Array.from({ length: 13 - c }, (_, age) => ({ c: `Week ${c + 1}`, age, n: Math.round((120 + 13 * c) * (age === 0 ? 1 : 0.62 * age ** -0.5)) }))) }, node: { type: "Retention", props: { title: "Came back", data: bind("/rows"), cohort: "c", age: "age", people: "n", every: "week" } } }),
    hard("nostart", "No count for the start", { use: "", data: { rows: [{ c: "Jan", age: 1, n: 40 }, { c: "Feb", age: 1, n: 44 }] }, node: { type: "Retention", props: { title: "Came back", data: bind("/rows"), cohort: "c", age: "age", people: "n" } } }),
    hard("small", "Nobody, and nearly everybody", { use: "", data: { rows: [["Trial", 0, 900], ["Trial", 1, 2], ["Trial", 2, 0], ["Paid", 0, 900], ["Paid", 1, 899], ["Paid", 2, 900]].map(([c, age, n]) => ({ c: c!, age: age!, n: n! })) }, node: { type: "Retention", props: { title: "Came back", data: bind("/rows"), cohort: "c", age: "age", people: "n" } } }),
  ],
  ControlChart: [
    hard("shift", "A change that stayed", { use: "", data: { rows: days(36, (i) => Math.round((i < 22 ? 60 : 72) + 14 * near(i, 1.5))) }, node: { type: "ControlChart", props: { title: "Minutes to pack an order", data: bind("/rows"), x: "day", value: "v", unit: "min" } } }),
    hard("short", "Nine days", { use: "", data: { rows: days(9, (i) => 14 + ((i * 5) % 7)) }, node: { type: "ControlChart", props: { title: "Complaints", data: bind("/rows"), x: "day", value: "v" } } }),
    hard("flat", "Never changes", { use: "", data: { rows: days(24, () => 4) }, node: { type: "ControlChart", props: { title: "Open tills", data: bind("/rows"), x: "day", value: "v" } } }),
    hard("calm", "All in the usual range", { use: "", data: { rows: days(30, (i) => 0.02 + 0.006 * near(i, 2.9)) }, node: { type: "ControlChart", props: { title: "Error rate", data: bind("/rows"), x: "day", value: "v", unit: "ratio" } } }),
  ],
  Pareto: [
    hard("even", "No few stand out", { use: "", data: { rows: "ABCDEFGHIJKLMN".split("").map((n, i) => ({ n: `Reason ${n}`, v: 40 - i })) }, node: { type: "Pareto", props: { title: "Why people call", data: bind("/rows"), name: "n", value: "v", unit: "calls" } } }),
    hard("onebig", "One makes up nearly all", { use: "", data: { rows: [["Network", 9960], ["Power", 30], ["People", 10]].map(([n, v]) => ({ n: n!, v: v! })) }, node: { type: "Pareto", props: { title: "Minutes down", data: bind("/rows"), name: "n", value: "v", unit: "min" } } }),
  ],
  Sensitivity: [
    hard("sides", "Both ends on one side, and below zero", { use: "", data: { base: 1200, rows: [{ n: "Grant", low: 1400, high: 3900 }, { n: "Rent", low: -2600, high: 900 }, { n: "Wages", low: -800, high: 1900 }, { n: "Tea", low: 1200, high: 1200 }] }, node: { type: "Sensitivity", props: { title: "Left at the end of the year", data: bind("/rows"), name: "n", low: "low", high: "high", base: bind("/base"), unit: "GBP" } } }),
  ],
  Experiment: [
    hard("early", "Too early", { use: "", data: { rows: [{ n: "A", p: 64, d: 4 }, { n: "B", p: 61, d: 9 }] }, node: { type: "Experiment", props: { title: "Booked a call", data: bind("/rows"), name: "n", people: "p", did: "d" } } }),
    hard("lower", "Less is better, and it got worse", { use: "", data: { rows: [{ n: "Old checkout", p: 5200, d: 702 }, { n: "New checkout", p: 5150, d: 914 }] }, node: { type: "Experiment", props: { title: "Left without paying", data: bind("/rows"), name: "n", people: "p", did: "d", aim: "lower" } } }),
    hard("bad", "More who did it than there were", { use: "", data: { rows: [{ n: "A", p: 100, d: 140 }, { n: "B", p: 100, d: 20 }] }, node: { type: "Experiment", props: { title: "Booked a call", data: bind("/rows"), name: "n", people: "p", did: "d" } } }),
  ],
  BreakEven: [
    hard("never", "It costs more than it sells for", { use: "", data: { f: 900, p: 3, c: 3.5 }, node: { type: "BreakEven", props: { title: "Bread", fixed: bind("/f"), price: bind("/p"), cost: bind("/c"), unit: "EUR" } } }),
    hard("short", "Not there yet, in cents", { use: "", data: { f: 480_000_000, p: 4900, c: 900, n: 61_000 }, node: { type: "BreakEven", props: { title: "The app, each year", fixed: bind("/f"), price: bind("/p"), cost: bind("/c"), now: bind("/n"), noun: "subscriptions", unit: "USD/100" } } }),
    hard("two", "Two are enough", { use: "", data: { f: 900, p: 800, c: 200 }, node: { type: "BreakEven", props: { title: "A workshop", fixed: bind("/f"), price: bind("/p"), cost: bind("/c"), noun: "places", unit: "GBP" } } }),
  ],
};
