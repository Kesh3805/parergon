/** The analysis set: the sums behind each picture, and what it says when the data cannot carry the claim. */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import axe from "axe-core";
import { expect, it } from "vitest";
import { extraCatalog } from "../src/extras.js";
import { defaultCatalog, ParergonMessage, ParergonProvider } from "../src/index.js";
import { gapOfShares, likely } from "../src/sets/experiment.js";
import { barsOf } from "../src/sets/histogram.js";

const registry = { ...defaultCatalog, ...extraCatalog };
const show = (type: string, props: object, data: object) => {
  cleanup();
  return render(
    <ParergonProvider registry={registry}>
      <ParergonMessage data={data as never} message={{ id: "m", parts: [{ type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: "n", nodes: { n: { id: "n", type, props: { title: "T", ...props } } } } }] } as never} />
    </ParergonProvider>,
  );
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
  expect(said()).toBe("1 of 30 is outside the usual range, 0.76 to 21.3");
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
  expect(said()).toBe("A makes up 85%");
  expect(text()).toContain("100 in all");
  expect(notes()).toContain("1 row has no name or no value");
  await clean();
  show("Pareto", props, { rows: "ABCDEFGHIJ".split("").map((n) => ({ n, v: 1 })) });
  expect(said()).toMatch(/^No few stand out/);
});

it("Sensitivity puts the widest first, whichever way round its ends are", async () => {
  const props = { data: at("/rows"), name: "n", low: "l", high: "h", base: at("/today") };
  show("Sensitivity", props, { today: 100, rows: [{ n: "Small", l: 95, h: 105 }, { n: "Wide", l: 160, h: 40 }, { n: "Half", l: 3 }] });
  expect(said()).toBe("Wide matters most: from 40 to 160");
  expect(notes()).toContain("1 row has only one of the two values");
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
  expect(text()).toContain("It needs two versions");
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
  show("WhatIf", { factors: { Visitors: at("/v"), Share: at("/s"), Order: at("/o") }, units: { Share: "%", Order: "USD/100" }, less: at("/l"), unit: "USD" }, { v: 1000, s: 5, o: 2000, l: 100 });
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
