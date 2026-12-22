/** The analysis set: the sums behind each picture, and what it says when the data cannot carry the claim. */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import axe from "axe-core";
import { expect, it, vi } from "vitest";
import { extraCatalog } from "../src/extras.js";
import { defaultCatalog, ParergonMessage, ParergonProvider } from "../src/index.js";
import { gapOfShares, likely } from "../src/sets/experiment.js";
import { barsOf } from "../src/sets/histogram.js";

const registry = { ...defaultCatalog, ...extraCatalog };
const page = (type: string, props: object, data: object, annotations?: object) => (
    <ParergonProvider registry={registry}>
      <ParergonMessage data={data as never} {...(annotations ? { annotations: annotations as never } : {})} message={{ id: "m", parts: [{ type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: "n", nodes: { n: { id: "n", type, props: { title: "T", ...props } } } } }] } as never} />
    </ParergonProvider>
);
const show = (...given: Parameters<typeof page>) => {
  cleanup();
  return render(page(...given));
};
const at = (path: string) => ({ path });
const said = () => document.querySelector(".prg-x-read")?.textContent;
const text = () => document.querySelector(".prg-x")?.textContent;
const notes = () => [...document.querySelectorAll(".prg-x-note")].map((n) => n.textContent).join(" ");
const clean = async () => expect((await axe.run(document.body, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } })).violations).toEqual([]);

it("Histogram counts every value once, on round edges, and gathers what lies far out", async () => {
  const values = [...Array.from({ length: 60 }, (_, i) => 10 + (i % 20)), 4000].sort((a, b) => a - b);
  const { bars } = barsOf(values);
  expect(bars.reduce((n, b) => n + b.count, 0)).toBe(61);
  expect(bars.at(-1)!.count).toBe(1);
  expect(bars.length).toBeLessThanOrEqual(32);
  show("Histogram", { data: at("/rows"), value: "v", unit: "min" }, { rows: values.map((v) => ({ v })) });
  expect(said()).toBe("15 to 25 min holds the middle half, around 20 min");
  expect(screen.getAllByRole("button").at(-1)!.getAttribute("aria-label")).toMatch(/or more: 1$/);
  await clean();
  show("Histogram", { data: at("/rows"), value: "v" }, { rows: [{ v: 5 }, { v: 5 }, { v: "x" }] });
  expect(screen.queryByRole("button")).toBeNull();
  expect(text()).toContain("5 is the same for all 2");
});

it("BoxPlot draws a box only where there are enough values for one", async () => {
  const rows = [...Array.from({ length: 21 }, (_, i) => ({ g: "Many", v: i })), { g: "Few", v: 3 }, { g: "Few", v: 90 }];
  show("BoxPlot", { data: at("/rows"), by: "g", value: "v" }, { rows });
  expect(said()).toBe("Few has the highest middle value, 46.5");
  expect(document.querySelectorAll('[data-part="half"]')).toHaveLength(2); // One row, and the key.
  fireEvent.focus(screen.getByRole("button", { name: /^Many/ }));
  expect(said()).toBe("Many half of 21 are from 5 to 15, all from 0 to 20");
  await clean();
});

it("Retention weighs groups by their size, and takes no share without a start", async () => {
  const props = { data: at("/rows"), cohort: "c", age: "a", people: "n" };
  show("Retention", props, { rows: [{ c: "Jan", a: 0, n: 900 }, { c: "Jan", a: 1, n: 450 }, { c: "Feb", a: 0, n: 100 }, { c: "Feb", a: 1, n: 100 }, { c: "Mar", a: 1, n: 7 }] });
  expect(said()).toBe("55% are still there after 1 month");
  expect(screen.getAllByRole("button")).toHaveLength(2);
  await clean();
  show("Retention", props, { rows: [{ c: "Jan", a: 1, n: 450 }] });
  expect(text()).toContain("It needs how many each group began with");
});

it("ControlChart marks what falls outside the usual range, and will not name one from a few points", async () => {
  const props = { data: at("/rows"), x: "d", value: "v" };
  const rows = Array.from({ length: 30 }, (_, i) => ({ d: `D${i}`, v: i === 20 ? 40 : i % 2 ? 11 : 9 }));
  show("ControlChart", props, { rows });
  // The mean is 331 / 30. The moves are 27 of 2 and two of 29, so 112 / 29 on average, and 2.66 of those is 10.273.
  expect(said()).toBe("1 of 30 is outside the usual range, 0.8 to 21.3");
  await clean();
  show("ControlChart", props, { rows: rows.slice(0, 19) });
  expect(said()).toContain("on average so far");
  expect(notes()).toContain("What is usual cannot be said from 19 values");
  show("ControlChart", props, { rows: rows.slice(0, 30).map((r, i) => ({ ...r, v: (i < 15 ? 5 : 20) + (i % 2) })) });
  expect(notes()).toContain("15 in a row are above the average, from D15");
});

it("Pareto adds rows of one name, names the few, and admits when there are none", async () => {
  const props = { data: at("/rows"), name: "n", value: "v" };
  show("Pareto", props, { rows: [{ n: "A", v: 50 }, { n: "B", v: 10 }, { n: "A", v: 35 }, { n: "C", v: 5 }, { n: null, v: 3 }] });
  expect(said()).toBe("A makes up 82.5%");
  expect(text()).toContain("103 in all");
  expect(text()).toContain("No name");
  await clean();
  show("Pareto", props, { rows: "ABCDEFGHIJ".split("").map((n) => ({ n, v: 1 })) });
  expect(said()).toMatch(/^No few stand out/);
});

it("Sensitivity puts the widest first, whichever way round its ends are", async () => {
  const props = { data: at("/rows"), name: "n", low: "l", high: "h", base: at("/today") };
  show("Sensitivity", props, { today: 100, rows: [{ n: "Small", l: 95, h: 105 }, { n: "Wide", l: 160, h: 40 }, { n: "Half", l: 3 }] });
  expect(said()).toBe("Wide matters most: from 40 to 160");
  expect(notes()).toContain("1 row has not got both values");
  await clean();
  show("Sensitivity", props, { today: null, rows: [{ n: "Wide", l: 40, h: 160 }] });
  expect(text()).toBe("TThe result today: No value");
});

it("Experiment uses the intervals it says it does", () => {
  // Newcombe 1998, "Interval estimation for the difference between independent proportions", case (a): 56/70 and 48/80.
  const [low, high] = gapOfShares([48, 80], [56, 70], 1.96);
  expect([low, high].map((v) => v.toFixed(4))).toEqual(["0.0524", "0.3339"]);
  // It stays inside 0 and 1 at the ends, where the simple one does not.
  expect(likely(0, 20, 1.96)[0]).toBeCloseTo(0, 12);
  expect(likely(20, 20, 1.96)[1]).toBeCloseTo(1, 12);
});

it("Experiment calls a winner only when the whole range is on one side", async () => {
  const props = { data: at("/rows"), name: "n", people: "p", did: "d" };
  const rows = (a: number, b: number, of = 10000) => ({ rows: [{ n: "Old", p: of, d: a }, { n: "New", p: of, d: b }] });
  show("Experiment", props, rows(400, 520));
  expect(said()).toBe("New did better: 5.2% against 4%");
  await clean();
  show("Experiment", { ...props, aim: "lower" }, rows(400, 520));
  expect(said()).toBe("Old did better, at 4%");
  show("Experiment", props, rows(400, 420));
  expect(said()).toContain("No clear winner");
  show("Experiment", props, rows(1, 9, 50));
  expect(said()).toContain("Too early to say");
  show("Experiment", props, { rows: [{ n: "Old", p: 10, d: 12 }, { n: "New", p: 10, d: 1 }, { n: "Newer", p: 10, d: 2 }] });
  expect(text()).toContain("The version the others are measured against has no count that can be used");
});

it("Experiment asks for more when more versions are compared", () => {
  const props = { data: at("/rows"), name: "n", people: "p", did: "d" };
  const old = { n: "Old", p: 10000, d: 400 };
  const near = { n: "Near", p: 10000, d: 459 };
  show("Experiment", props, { rows: [old, near] });
  expect(said()).toContain("Near did better");
  show("Experiment", props, { rows: [old, near, { n: "B", p: 10000, d: 400 }, { n: "C", p: 10000, d: 400 }] });
  expect(said()).toContain("No clear winner");
});

it("BreakEven finds the first whole one that covers the costs, and says when none does", async () => {
  const props = { fixed: at("/f"), price: at("/p"), cost: at("/c"), now: at("/n"), noun: "cups", unit: "USD" };
  show("BreakEven", props, { f: 1000, p: 4.3, c: 1.3, n: 400 });
  expect(said()).toBe("334 cups to break even, and today’s 400 is 19.8% more");
  expect(text()).toContain("At 400 cups");
  expect(text()).toContain("$200 left over");
  fireEvent.change(screen.getByRole("slider"), { target: { value: "0" } });
  expect(text()).toContain("$1,000 short");
  await clean();
  // 0.3 - 0.1 is not 0.2 to a computer, and 2 / 0.2 must still be 10.
  show("BreakEven", props, { f: 2, p: 0.3, c: 0.1, n: 10 });
  expect(said()).toBe("10 cups to break even, which is what is sold today");
  show("BreakEven", props, { f: 900, p: 3, c: 3.5, n: 1 });
  expect(text()).toBe("TIt cannot break even: each one sells for $3 and costs $3.50, so each sale loses $0.50 before any fixed costs");
  show("BreakEven", props, { f: 900, p: 3, c: null, n: 1 });
  expect(text()).toBe("TCost of each: No value");
});

it("WhatIf works in the units it was given, and goes back to today", async () => {
  const user = userEvent.setup();
  show("WhatIf", { factors: { Visitors: at("/v"), Share: at("/s"), Order: at("/order_cents") }, units: { Share: "%", Order: "USD/100" }, less: at("/l"), unit: "USD" }, { v: 1000, s: 5, order_cents: 2000, l: 100 });
  expect(document.querySelector(".prg-whatif-said")!.textContent).toBe("$900 today");
  fireEvent.change(screen.getByRole("slider", { name: "Visitors" }), { target: { value: "10" } });
  expect(document.querySelector(".prg-whatif-said")!.textContent).toBe("$1,000 +$100 on today’s $900");
  await clean();
  // What the sum is, with the figures as they now stand.
  expect(document.querySelector(".prg-how li")!.textContent).toBe("1,100 × 5% × $20 − $100 = $1,000");
  await user.click(screen.getByRole("button", { name: "Back to today" }));
  expect(document.querySelector(".prg-whatif-said")!.textContent).toBe("$900 today");
});

it("Projection says how often its range should hold, or that nobody said", async () => {
  const rows = [{ m: "Jan", a: 10 }, { m: "Feb", a: 12 }, { m: "Mar", e: 14, l: 11, h: 17 }];
  const props = { data: at("/rows"), x: "m", actual: "a", expected: "e", low: "l", high: "h" };
  show("Projection", props, { rows });
  expect(said()).toBe("14 expected, Mar, between 11 and 17");
  expect(notes()).toContain("How often it should hold was not given");
  await clean();
  show("Projection", { data: at("/rows"), x: "m", actual: "a", expected: "e" }, { rows });
  expect(notes()).toContain("how sure it is cannot be said");
});

/** What an independent review found wrong, each with the data that showed it. */
const day = (i: number) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
const month = (i: number) => new Date(Date.UTC(2025, i, 1)).toISOString().slice(0, 7);
const whatIf = () => document.querySelector(".prg-whatif-said")?.textContent;
const how = () => document.querySelector(".prg-how")?.textContent;

it("WhatIf tells a rate as a rate, and leaves no figure out of the sum", () => {
  const of = (units: object, unit: string, data: object) => show("WhatIf", { factors: Object.fromEntries(Object.keys(data).map((k) => [k, at(`/${k}`)])), units, unit }, data);
  of({ a: "%", b: "%" }, "%", { a: 40, b: 5 });
  expect(whatIf()).toBe("2% today");
  expect(how()).toContain("40% × 5% = 2%");
  of({ a: "ratio", b: "ratio", c: "ratio" }, "ratio", { a: 0.4, b: 0.3, c: 0.05 });
  expect(whatIf()).toBe("0.6% today");
  of({}, "USD", { a: 10, b: 10, c: 10, d: 10, e: 5 });
  expect(text()).toContain("4 figures at most, and was given 5");
  // A price is not a head count: it moves by cents.
  of({ Price: "USD" }, "USD", { Orders: 1000, Price: 25 });
  fireEvent.change(screen.getByRole("slider", { name: "Price" }), { target: { value: "1" } });
  expect(whatIf()).toBe("$25,250 +$250 on today’s $25,000");
});

it("Experiment never lets another version stand in for one that was withheld, and shows the gap it claims", () => {
  const props = { data: at("/rows"), name: "n", people: "p", did: "d" };
  const rows = (...all: [string, number, number][]) => ({ rows: all.map(([n, d, p]) => ({ n, d, p })) });
  show("Experiment", props, rows(["Old", 600, 10000], ["B", 400, 10000], ["C", 520, 10000]), { "/rows/0": "suppressed" });
  expect(said()).toBeUndefined();
  expect(text()).toContain("The version the others are measured against");
  show("Experiment", props, rows(["Old", 1000, 1e6], ["New", 1400, 1e6]));
  expect(said()).toBe("New did better: 0.14% against 0.1%");
  show("Experiment", props, rows(["Old", 400, 10000], ["New", 457, 10000]));
  expect(text()).toMatch(/New Better.*likely 0\.0\d+ to 1\.1/);
  show("Experiment", props, rows(["Old", 400, 10000], ["New", 456, 10000]));
  expect(text()).not.toContain("\u22120 to");
});

it("Retention gives no share it cannot know", () => {
  const props = { data: at("/rows"), cohort: "c", age: "a", people: "p" };
  const rows = { rows: [{ c: "Jan", a: 0, p: 100 }, { c: "Jan", a: 0, p: 100 }, { c: "Jan", a: 1, p: 80 }, { c: "Jan", a: 1, p: 80 }] };
  show("Retention", props, rows);
  expect(said()).toContain("80% are still there");
  for (const hidden of ["/rows/1/p", "/rows/2/p", "/rows/1", "/rows/2"]) {
    show("Retention", props, rows, { [hidden]: "suppressed" });
    expect(text(), hidden).not.toContain("%");
  }
  show("Retention", props, { rows: Array.from({ length: 20 }, (_, a) => ({ c: "Jan", a, p: 100 - a })) });
  expect(notes()).toContain("6 later months not shown");
});

it("puts what came newest first back in order", () => {
  const months = Array.from({ length: 15 }, (_, i) => month(i));
  const last = "Mar 2026";
  show("Projection", { data: at("/rows"), x: "m", actual: "a", expected: "e" }, { rows: [{ m: "2026-03", e: 12 }, { m: "2026-02", a: 11 }, { m: "2026-01", a: 10 }] });
  expect(said()).toBe(`12 expected, ${last}`);
  const steps = Array.from({ length: 60 }, (_, i) => ({ d: day(i), v: (i < 30 ? 10 : 20) + (i % 3) }));
  show("ControlChart", { data: at("/rows"), x: "d", value: "v" }, { rows: [...steps].reverse() });
  expect(notes()).toContain("above the average, from Jan 31, 2026");
  const groups = months.flatMap((m) => [1, 2, 3].map((v) => ({ m, v })));
  show("BoxPlot", { data: at("/rows"), by: "m", value: "v" }, { rows: groups.reverse() });
  expect(text()).toContain(last);
  expect(text()).not.toContain("Jan 2025");
  show("Retention", { data: at("/rows"), cohort: "m", age: "a", people: "p" }, { rows: months.flatMap((m) => [{ m, a: 0, p: 10 }, { m, a: 1, p: 5 }]).reverse() });
  expect(text()).toContain(last);
  // Out of order altogether, which no query should do.
  show("Projection", { data: at("/rows"), x: "m", actual: "a", expected: "e" }, { rows: [{ m: "2026-02", a: 11 }, { m: "2026-03", e: 12 }, { m: "2026-01", a: 10 }] });
  expect(said()).toBe(`12 expected, ${last}`);
});

it("ControlChart rounds to what the range needs, and does not cry wolf", () => {
  const chart = (values: (number | null)[], unit?: string) => show("ControlChart", { data: at("/rows"), x: "d", value: "v", ...(unit ? { unit } : {}) }, { rows: values.map((v, i) => ({ d: day(i), v })) });
  chart(Array.from({ length: 30 }, (_, i) => (i === 20 ? 10045 : 10000 + (i % 15))));
  const [low, high] = said()!.match(/[\d,.]+/g)!.slice(-2).map((n) => Number(n.replace(/,/g, "")));
  expect(low! < 10000 && high! > 10014 && high! < 10045).toBe(true);
  chart(Array.from({ length: 30 }, (_, i) => 99.95 + (i % 2) * 0.04), "%");
  expect(said()).toMatch(/99\.\d+ ?%? to 100%/);
  chart(Array.from({ length: 30 }, (_, i) => 0.002 + (i % 3) * 0.001));
  expect(how()).toContain("average, 0.003");
  for (const v of [19.99, 0.07, 0.57, 33.3]) {
    chart(Array(20).fill(v));
    expect(said()).toContain("every time");
    expect(document.querySelectorAll('[data-kind="out"]')).toHaveLength(0);
  }
  chart([...Array(12).fill(5), null, ...Array(13).fill(7)]);
  expect(notes()).toContain("cannot be said");
  // Ordinary noise, the same each time the test is run: few charts may call it a change.
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const noise = () => Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random());
  let called = 0;
  for (let i = 0; i < 60; i++) {
    chart(Array.from({ length: 90 }, () => 100 + 5 * noise()));
    if (notes().includes("may have changed")) called++;
  }
  expect(called).toBeLessThanOrEqual(7);
}, 30_000);

it("keeps the place of a row that was withheld, and says only true things about it", () => {
  const rows = { rows: Array.from({ length: 30 }, (_, i) => ({ d: day(i), v: 10 + (i % 3), a: 10 })) };
  show("ControlChart", { data: at("/rows"), x: "d", value: "v" }, rows, { "/rows/10": "suppressed" });
  expect(notes()).not.toContain("not drawn");
  expect(screen.getAllByRole("button")).toHaveLength(30);
  expect(document.querySelector("path.prg-field-line")!.getAttribute("d")!.match(/M/g)).toHaveLength(2);
  show("BreakEven", { fixed: at("/f"), price: at("/p"), cost: at("/c"), now: at("/n") }, { f: 100, p: 5, c: 3, n: 9 }, { "/n": "suppressed" });
  expect(notes()).toContain("How many are sold today: withheld");
});

it("Pareto claims no share of a total that is not whole", () => {
  const props = { data: at("/rows"), name: "n", value: "v", unit: "USD" };
  show("Pareto", props, { rows: [{ n: "A", v: 50 }, { n: "B", v: 900 }, { n: "C", v: 5 }] }, { "/rows/1/v": "suppressed" });
  expect(said()).toBe("A is the largest of those with a value");
  expect(text()).not.toMatch(/%|in all|900/);
  show("Pareto", props, { rows: [{ n: "Shop", v: 1000 }, { n: "Refunds", v: -800 }, { n: "Web", v: 100 }] });
  expect(text()).not.toContain("in all");
  expect(said()).toContain("of what is above zero");
  expect(notes()).toContain("1 row is below zero");
});

it("shows small figures, and ties as ties", () => {
  show("Histogram", { data: at("/rows"), value: "v", unit: "s" }, { rows: Array.from({ length: 40 }, (_, i) => ({ v: 0.001 + (i % 16) * 0.0002 })) });
  expect(said()).toMatch(/^0\.00\d+ to 0\.00\d+ s holds/);
  expect(new Set([...document.querySelectorAll(".prg-hist-edges bdi")].map((e) => e.textContent)).size).toBeGreaterThan(2);
  show("BreakEven", { fixed: at("/f"), price: at("/p"), cost: at("/c"), unit: "USD" }, { f: 5000, p: 0.004, c: 0.0015 });
  expect(notes()).toContain("Each one leaves $0.0025 towards $5,000");
  show("Sensitivity", { data: at("/rows"), name: "n", low: "l", high: "h", base: at("/b") }, { b: 100, rows: [{ n: "Price", l: 90, h: 110 }, { n: "Volume", l: 90, h: 110 }, { n: "Rent", l: 99, h: 101 }] });
  expect(said()).toBe("Price and Volume matter most, and equally");
  show("BoxPlot", { data: at("/rows"), by: "n", value: "v" }, { rows: ["A", "B"].flatMap((n) => [4, 5, 6].map((v) => ({ n, v }))) });
  expect(said()).toBe("Both have the same middle value, 5");
});

it("tells a chance as it was given, and keeps axis figures apart", () => {
  const forecast = (chance: number) => show("Projection", { data: at("/rows"), x: "m", actual: "a", expected: "e", low: "l", high: "h", chance: at("/c"), unit: "USD" }, { c: chance, rows: [{ m: "2026-01", a: 1204000 }, { m: "2026-02", a: 1205000 }, { m: "2026-03", e: 1206000, l: 1205000, h: 1207000 }] });
  forecast(99.5);
  expect(notes()).toContain("About 99.5 in 100");
  forecast(0.8);
  expect(notes()).toContain("About 80 in 100");
  forecast(1);
  expect(notes()).toContain("was not given");
  const axis = [...document.querySelectorAll(".prg-field-scale bdi")].map((e) => e.textContent);
  expect(new Set(axis).size).toBe(3);
});

it("holds at every moment while its rows arrive", () => {
  const rows = { data: at("/rows") };
  const cases: [string, object, (i: number) => object, object?][] = [
    ["Histogram", { ...rows, value: "v" }, (i) => ({ v: (i * 7) % 23 })],
    ["BoxPlot", { ...rows, by: "n", value: "v" }, (i) => ({ n: "ABC"[i % 3], v: (i * 7) % 23 })],
    ["Retention", { ...rows, cohort: "n", age: "a", people: "v" }, (i) => ({ n: month(Math.floor(i / 5)), a: i % 5, v: 100 - 9 * (i % 5) })],
    ["ControlChart", { ...rows, x: "d", value: "v" }, (i) => ({ d: day(i), v: (i * 7) % 23 })],
    ["Projection", { ...rows, x: "d", actual: "a", expected: "e", low: "l", high: "h" }, (i) => ({ d: day(i), ...(i < 25 ? { a: i } : { e: i, l: i - 3, h: i + 3 }) })],
    ["Pareto", { ...rows, name: "n", value: "v" }, (i) => ({ n: `n${i % 13}`, v: i })],
    ["Sensitivity", { ...rows, name: "n", low: "l", high: "h", base: at("/today") }, (i) => ({ n: `n${i}`, l: 50 - i, h: 50 + i }), { today: 50 }],
    ["Variance", { ...rows, name: "n", before: "a", after: "b" }, (i) => ({ n: `n${i}`, a: 50 - i, b: 50 + (i % 7) })],
    ["Experiment", { ...rows, name: "n", people: "p", did: "v" }, (i) => ({ n: `n${i}`, p: 1000, v: 40 + i })],
  ];
  const errors = vi.spyOn(console, "error").mockImplementation(() => {});
  for (const [type, props, row, more] of cases) {
    const { rerender } = show(type, props, { ...more, rows: [] });
    for (const n of [0, 1, 2, 3, 6, 19, 20, 21, 26, 40]) {
      const all = Array.from({ length: n }, (_, i) => row(i));
      // The last row is often half there: its first field has come, and the others have not.
      const half = n > 0 ? [...all.slice(0, -1), Object.fromEntries(Object.entries(all[n - 1]!).slice(0, 1))] : all;
      for (const now of [half, all]) {
        rerender(page(type, props, { ...more, rows: now }));
        expect(text(), `${type} with ${n}`).not.toMatch(/NaN|undefined|Infinity|\[object/);
        for (const path of document.querySelectorAll("path, [style]")) expect(`${path.getAttribute("d")} ${path.getAttribute("style")}`, `${type} with ${n}`).not.toMatch(/NaN|Infinity/);
      }
    }
    expect(document.querySelector(".prg-x"), type).not.toBeNull();
  }
  expect(errors).not.toHaveBeenCalled();
  errors.mockRestore();
}, 30_000);
