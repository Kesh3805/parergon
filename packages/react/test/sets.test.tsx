/** The chart, comparing and planning sets: what they work out, what they admit to, and how they are worked by hand. */
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import axe from "axe-core";
import { expect, it, vi } from "vitest";
import { analysisSet, chartSet, compareSet, decisionSet, extraCatalog, insightSet, planSet, workSet } from "../src/extras.js";
import { defaultCatalog, ParergonMessage, ParergonProvider } from "../src/index.js";

const registry = { ...defaultCatalog, ...extraCatalog };
const view = (type: string, props: object, data: object, extra: { annotations?: object; actions?: object } = {}) => (
  <ParergonProvider registry={registry} actions={(extra.actions ?? {}) as never}>
    <ParergonMessage data={data as never} annotations={extra.annotations as never} message={{ id: "m", parts: [{ type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: "n", nodes: { n: { id: "n", type, props: { title: "T", ...props } } } } }] } as never} />
  </ParergonProvider>
);
const show = (...args: Parameters<typeof view>) => render(view(...args));
const at = (path: string) => ({ path });
const text = (selector = ".prg-x") => document.querySelector(selector)?.textContent;
const all = (selector: string) => [...document.querySelectorAll(selector)].map((n) => n.textContent);
const clean = async () => expect((await axe.run(document.body, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } })).violations).toEqual([]);
const xy = { data: at("/rows"), name: "n", value: "v" };

/** Everything a component needs apart from its data, and the field its data goes in. */
const NEEDS: Record<string, object> = {
  Heatmap: { x: "n", y: "n", value: "v" },
  Waterfall: { name: "n", value: "v" },
  Funnel: { name: "n", value: "v" },
  BeforeAfter: { name: "n", before: "v", after: "v" },
  Spread: { name: "n", value: "v" },
  Ranges: { name: "n", low: "v", high: "v" },
  Mix: { name: "n", value: "v" },
  Calendar: { date: "n", value: "v" },
  Groups: { by: "n", how: "sum", value: "v" },
  Versus: { name: "n", left: "v", right: "v", leftLabel: "L", rightLabel: "R" },
  Matrix: { name: "n", features: [{ key: "v", label: "V" }] },
  Shelf: { name: "n", fields: [{ key: "v", label: "V" }] },
  Scorecard: { name: "n", value: "v", goal: "v" },
  Board: { name: "n", lane: "v" },
  Schedule: { name: "n", start: "v", end: "v" },
  Roadmap: { name: "n", start: "v", end: "v" },
  Histogram: { value: "v" },
  Projection: { x: "n", actual: "v", expected: "w" },
  BoxPlot: { by: "n", value: "v" },
  Retention: { cohort: "n", age: "v", people: "w" },
  ControlChart: { x: "n", value: "v" },
  Pareto: { name: "n", value: "v" },
  Variance: { name: "n", before: "v", after: "v" },
  Sensitivity: { name: "n", low: "v", high: "v", base: at("/today") },
  Experiment: { name: "n", people: "v", did: "w" },
};

it("has seven sets, with no name in two of them or in the default catalog", () => {
  const names = [insightSet, workSet, chartSet, compareSet, planSet, analysisSet, decisionSet].flatMap((set) => Object.keys(set));
  expect(names).toHaveLength(35);
  expect(new Set([...names, ...Object.keys(defaultCatalog)]).size).toBe(74);
  expect(Object.keys(extraCatalog).sort()).toEqual([...names].sort());
});

it.each(Object.entries(NEEDS))("%s says why when it has no rows, and draws nothing it was not given", (type, props) => {
  for (const [data, annotations] of [[{ rows: [] }], [{}], [{ rows: [{ n: null, v: null }, { n: "a", v: "not a number" }, 7, null] }], [{ rows: [{ n: "a", v: 1 }] }, { "/rows": "suppressed" }]] as const) {
    show(type, { data: at("/rows"), ...props }, data, annotations ? { annotations } : {});
    expect(text(), `${type} ${JSON.stringify(data)}`).toMatch(/^T.+/);
    expect(document.body.textContent).not.toMatch(/NaN|Infinity|undefined|null|\[object/);
    cleanup();
  }
});

it.each(Object.entries(NEEDS).filter(([type]) => type !== "Matrix"))("%s may not be given rows the model wrote", (type, props) => {
  show(type, { data: [{ n: "a", v: 1 }], ...props }, {});
  expect(document.querySelector(".prg-x")).toBeNull();
});

it("Heatmap adds rows that fall in one cell, and reads out the cell in focus", async () => {
  const user = userEvent.setup();
  show("Heatmap", { data: at("/rows"), x: "hour", y: "day", value: "v" }, { rows: [{ day: "Mon", hour: "9", v: 0.1 }, { day: "Mon", hour: "9", v: 0.2 }, { day: "Mon", hour: "10", v: 5 }, { day: "Tue", hour: "9", v: 2 }] });
  expect(text(".prg-x-read")).toContain("5 Mon, 10");
  await user.tab();
  expect(text(".prg-x-read")).toBe("0.3 Mon, 9");
  await user.keyboard("{ArrowDown}");
  expect(text(".prg-x-read")).toBe("2 Tue, 9");
  await user.keyboard("{End}");
  expect(text(".prg-x-read")).toBe("No value Tue, 10");
  expect(screen.getAllByRole("button").filter((b) => b.tabIndex === 0)).toHaveLength(1);
  await clean();
});

it("Waterfall ends at the sum, and gives no total when a change is missing", () => {
  const props = { ...xy, from: at("/start"), unit: "USD" };
  const { rerender } = show("Waterfall", props, { start: 100, rows: [{ n: "a", v: 20.1 }, { n: "b", v: -50.2 }] });
  expect(all(".prg-fall-value")).toEqual(["$100", "+$20.10", "−$50.20", "$69.90"]);
  rerender(view("Waterfall", props, { start: 100, rows: [{ n: "a", v: 20 }, { n: "b", v: null }] }));
  expect(all(".prg-fall-name")).toEqual(["Start", "a"]);
  expect(text()).toContain("1 change without a value, so there is no total.");
  rerender(view("Waterfall", props, { start: null, rows: [{ n: "a", v: 20 }] }));
  expect(all(".prg-fall-name")).toEqual([]);
});

it("Funnel works out the share that went on, and never divides by nothing", () => {
  show("Funnel", xy, { rows: [{ n: "Seen", v: 200 }, { n: "Tried", v: 50 }, { n: "Left", v: 0 }, { n: "Paid", v: 0 }] });
  expect(all(".prg-funnel-name small")).toEqual(["25% of Seen", "0% of Tried"]);
});

it("Dots draws one for each, never none for some, and says when a dot is more than one", () => {
  const dots = (value: unknown, of: unknown) => {
    cleanup();
    show("Dots", { value: at("/v"), of: at("/w"), noun: "seats" }, { v: value, w: of });
    return [document.querySelectorAll("i").length, document.querySelectorAll("i[data-full]").length];
  };
  expect(dots(37, 60)).toEqual([60, 37]);
  expect(text()).toContain("37 of 60 seats");
  expect(dots(1, 90000)).toEqual([100, 1]);
  expect(text()).toContain("Each dot is about 900.");
  expect(dots(89999, 90000)).toEqual([100, 99]);
  expect(dots(0, 5)).toEqual([5, 0]);
  expect(dots(9, 5)).toEqual([0, 0]);
  expect(text()).toContain("The part is not within the whole");
  expect(dots(null, 5)).toEqual([0, 0]);
});

it("Spread finds the middle of all rows, even when it draws only some", () => {
  show("Spread", xy, { rows: Array.from({ length: 1000 }, (_, i) => ({ n: `r${i}`, v: i })) });
  expect(text(".prg-x-read")).toBe("499.5 is the middle of 1,000");
  expect(screen.getAllByRole("button")).toHaveLength(240);
  expect(text()).toContain("240 of 1,000 are drawn");
  expect(screen.getByRole("button", { name: "r999: 999" })).toBeTruthy();
});

it("Mix gives shares of the whole, and none when a part is missing", () => {
  const { rerender } = show("Mix", xy, { rows: [{ n: "a", v: 3 }, { n: "b", v: 1 }] });
  expect(all(".prg-mix-share")).toEqual(["75%", "25%"]);
  fireEvent.click(screen.getByRole("button", { name: /^b/ }));
  expect(screen.getByRole("button", { name: /^b/ }).getAttribute("aria-pressed")).toBe("true");
  rerender(view("Mix", xy, { rows: [{ n: "a", v: 3 }, { n: "b", v: null }] }));
  expect(all(".prg-mix-share")).toEqual([]);
  rerender(view("Mix", xy, { rows: Array.from({ length: 9 }, (_, i) => ({ n: `p${i}`, v: 9 - i })) }));
  expect(all("li")).toHaveLength(6);
  expect(all("li").at(-1)).toContain("4 smaller10");
});

it("Calendar puts each day under its weekday and turns to another month", async () => {
  const user = userEvent.setup();
  show("Calendar", { data: at("/rows"), date: "n", value: "v" }, { rows: [{ n: "2024-02-29", v: 4 }, { n: "2024-04-01", v: 6 }, { n: "2024-02-30", v: 99 }] });
  expect(text(".prg-x-read")).toContain("Apr 2024 1 day with a value");
  await user.click(screen.getByRole("button", { name: "Month before" }));
  const days = document.querySelectorAll<HTMLElement>(".prg-cal button");
  expect(days).toHaveLength(29);
  expect(days[0]!.style.gridColumnStart).toBe("4"); // 1 February 2024 was a Thursday.
  expect(screen.getByRole("button", { name: "Feb 29, 2024: 4" })).toBeTruthy();
  await clean();
});

it("Versus says when rows do not share a scale", () => {
  const props = { data: at("/rows"), name: "n", left: "a", right: "b", leftLabel: "L", rightLabel: "R", unitKey: "u" };
  const { rerender } = show("Versus", props, { rows: [{ n: "x", a: 1, b: 2, u: "kg" }, { n: "y", a: 3, b: 1, u: "EUR" }] });
  expect(text()).toContain("Each row has its own scale.");
  expect(all("[data-more]")).toEqual(["R: 2 kg", "L: €3"]);
  rerender(view("Versus", props, { rows: [{ n: "x", a: 1, b: 2 }] }));
  expect(text()).not.toContain("own scale");
});

it("Matrix can leave only the rows that differ, and says how many it hid", async () => {
  const user = userEvent.setup();
  show("Matrix", { data: at("/rows"), name: "n", features: [{ key: "a", label: "Same" }, { key: "b", label: "Other" }, { key: "c", label: "Gone" }] }, { rows: [{ n: "One", a: true, b: true, c: null }, { n: "Two", a: true, b: false }] });
  expect(screen.getAllByRole("rowheader")).toHaveLength(3);
  await user.click(screen.getByRole("button", { name: "Only differences" }));
  expect(all("tbody tr")).toEqual(["OtherYesNo"]);
  expect(text()).toContain("2 rows that are the same for all are hidden.");
  await clean();
});

it("Scorecard works out what is met, in points for percentages, and reads a limit the other way", () => {
  const rows = [{ n: "a", v: 91, g: 95, u: "%" }, { n: "b", v: 7, g: 7 }, { n: "c", v: 12, g: 10 }];
  const props = { data: at("/rows"), name: "n", value: "v", goal: "g", unitKey: "u" };
  const { rerender } = show("Scorecard", props, { rows });
  expect(all(".prg-score-said")).toEqual(["4 points short", "Met", "Met"]);
  expect(text(".prg-x-tag")).toBe("2 of 3 met");
  rerender(view("Scorecard", { ...props, goodWhen: "down" }, { rows }));
  expect(all(".prg-score-said")).toEqual(["Within the limit", "Within the limit", "2 over"]);
});

it("Board keeps the lanes given, shows an empty one, and loses nothing to a lane it was not told of", () => {
  show("Board", { data: at("/rows"), name: "n", lane: "s", lanes: ["To do", "Done"] }, { rows: [{ n: "a", s: "Done" }, { n: "b", s: "Blocked" }] });
  expect(all("h4")).toEqual(["To do 0", "Done 1", "Blocked 1"]);
  expect(text()).toContain("Nothing here");
});

it("Schedule puts a day in order and finds the free time and the overlap", () => {
  show("Schedule", { data: at("/rows"), name: "n", start: "a", end: "b" }, { rows: [{ n: "Late", a: "14:00", b: "15:30" }, { n: "Early", a: "09:00", b: "10:00" }, { n: "Clash", a: "09:30", b: "09:45" }, { n: "Backwards", a: "12:00", b: "11:00" }] });
  expect(all(".prg-schedule-block strong")).toEqual(["Early", "Clash", "Late"]);
  // Free from 10:00, when the longer one ends, not from 9:45.
  expect(all(".prg-schedule-free")).toEqual(["4 h free"]);
  expect(all("em")).toEqual(["Overlaps"]);
  expect(text()).toContain("1 row has no start and end on one day");
});

it("Roadmap places work by its dates, and a day's work has a width", () => {
  show("Roadmap", { data: at("/rows"), name: "n", start: "a", end: "b" }, { rows: [{ n: "x", a: "2026-01-01", b: "2026-01-10" }, { n: "y", a: "2026-01-10", b: "2026-01-10" }, { n: "z", a: "2026-02-31", b: "2026-03-01" }] });
  const ends = [...document.querySelectorAll<HTMLElement>(".prg-roadmap-track")].map((t) => [t.style.getPropertyValue("--prg-a"), t.style.getPropertyValue("--prg-b")]);
  expect(ends).toEqual([["0", "1"], ["0.9", "1"]]);
  expect(text()).toContain("1 row has no start and end date");
});

it("Draft sends only a finished message, with what the reader typed in it", async () => {
  const user = userEvent.setup();
  const handler = vi.fn(async () => {});
  show("Draft", { text: "Hi {name}, {thanks}. Bye {name}", values: { name: at("/who") }, stateKey: "msg", onSend: { action: "send", payload: { text: { state: "msg" } } } }, { who: "Maya" }, { actions: { send: { handler } } });
  expect(text('[role="status"]')).toBe("1 blank left: thanks");
  const send = screen.getByRole("button", { name: "Send" });
  await user.click(send);
  expect(handler).not.toHaveBeenCalled();
  await user.type(screen.getByRole("textbox", { name: "thanks" }), "thank you");
  await user.click(send);
  await waitFor(() => expect(handler).toHaveBeenCalledTimes(1));
  expect((handler.mock.calls as unknown[][])[0]![0]).toEqual({ text: "Hi Maya, thank you. Bye Maya" });
  await clean();
});

it("Ask sends the question that was pressed, once, and again if it is pressed again", async () => {
  const user = userEvent.setup();
  const handler = vi.fn(async () => {});
  show("Ask", { questions: at("/q"), stateKey: "ask", onAsk: { action: "ask", payload: { question: { state: "ask" } } } }, { q: ["Why?", "How?", 4, "Why?"] }, { actions: { ask: { handler } } });
  expect(screen.getAllByRole("button")).toHaveLength(2);
  await user.click(screen.getByRole("button", { name: "How?" }));
  await waitFor(() => expect(handler).toHaveBeenCalledTimes(1));
  await user.click(screen.getByRole("button", { name: "Why?" }));
  await waitFor(() => expect(handler).toHaveBeenCalledTimes(2));
  await user.click(screen.getByRole("button", { name: "Why?" }));
  await waitFor(() => expect(handler).toHaveBeenCalledTimes(3));
  expect((handler.mock.calls as unknown[][]).map((c) => (c[0] as { question: string }).question)).toEqual(["How?", "Why?", "Why?"]);
});

it("Flashcards keeps the answer hidden until the card is turned, and brings back what was not known", async () => {
  const user = userEvent.setup();
  show("Flashcards", { cards: [{ front: "One", back: "1" }, { front: "Two", back: "2" }] }, {});
  const card = () => screen.getByRole("button", { name: /Turn over|Start again|^\d$/ });
  expect(card().textContent).toContain("One");
  expect(screen.queryByRole("button", { name: "1" })).toBeNull();
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Knew it" }).disabled).toBe(true);
  await user.click(card());
  expect(screen.getByRole("button", { name: "1" })).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Again" }));
  expect(card().textContent).toContain("Two");
  expect(document.activeElement).toBe(card());
  await user.keyboard("{Enter}");
  await user.click(screen.getByRole("button", { name: "Knew it" }));
  expect(text(".prg-x-tag")).toBe("1 of 2 known");
  expect(card().textContent).toContain("One");
  await user.click(card());
  await user.click(screen.getByRole("button", { name: "Knew it" }));
  expect(card().textContent).toContain("You know them all");
  await act(async () => void (await user.click(card())));
  expect(text(".prg-x-tag")).toBe("0 of 2 known");
  await clean();
});

it("never rounds some down to none, nor nearly all up to all", () => {
  show("Mix", xy, { rows: [{ n: "a", v: 990000 }, { n: "b", v: 1 }] });
  expect(all(".prg-mix-share")).toEqual([">99.9%", "<0.1%"]);
});

it("Roadmap names both years when they differ, and one day once", () => {
  show("Roadmap", { data: at("/rows"), name: "n", start: "a", end: "b" }, { rows: [{ n: "x", a: "2022-01-01", b: "2029-12-31" }, { n: "y", a: "2026-01-01", b: "2026-01-01" }] });
  expect(all(".prg-roadmap-text > span")).toEqual(["Jan 1, 2022 to Dec 31, 2029", "Jan 1, 2026"]);
});

it.each([
  ["less", 50, 38, undefined, "12", "50 Bought− less 38 Used"],
  ["less", 0.3, 0.1, "EUR", "€0.20", "€0.30 Bought− less €0.10 Used"],
  ["less", 38, 50, undefined, "−12", "38 Bought− less 50 Used"],
  ["per", 100, 8, "EUR", "€12.50", "€100 Bought÷ divided by 8 Used"],
  ["share", 60, 50, undefined, "120%", "60 Boughtof of 50 Used"],
  ["share", 1, 3, undefined, "33.33%", "1 Boughtof of 3 Used"],
  ["change", 120, 100, "orders", "+20 orders", "100 orders Usedto to 120 orders Bought"],
  ["change", 80, 100, undefined, "−20", "100 Usedto to 80 Bought"],
  ["change", 100, 100, undefined, "0", "100 Usedto to 100 Bought"],
  ["change", 12, 9, "%", "+3 points", "9% Usedto to 12% Bought"],
])("Derived works out %s of %d and %d, and shows how", (how, a, b, unit, said, from) => {
  show("Derived", { label: "Seats", how, first: at("/a"), firstLabel: "Bought", second: at("/b"), secondLabel: "Used", ...(unit ? { unit } : {}) }, { a, b });
  expect(text(".prg-derived-said")).toBe(said);
  expect(text(".prg-derived-from")!.replace(/\s+/g, " ").trim()).toBe(from);
});

it("Derived gives a change as a share too, only when there is something to be a share of", () => {
  const props = { label: "Orders", how: "change", first: at("/a"), firstLabel: "May", second: at("/b"), secondLabel: "April" };
  show("Derived", props, { a: 112, b: 100 });
  expect(text(".prg-x-tag")).toBe("+12%");
  for (const b of [0, -5]) {
    cleanup();
    show("Derived", props, { a: 112, b });
    expect(text(".prg-x-tag")).toBeUndefined();
  }
});

it("Derived says why when it has no figure, and works nothing out from one that was held back", async () => {
  const props = (how: string) => ({ label: "Cost each", how, first: at("/a"), firstLabel: "Cost", second: at("/b"), secondLabel: "Orders" });
  show("Derived", props("per"), { a: 5, b: 0 });
  expect(text()).toContain("Orders is zero");
  cleanup();
  show("Derived", props("share"), { a: -5, b: 10 });
  expect(text()).toContain("A share needs figures above zero");
  cleanup();
  show("Derived", props("less"), { a: 5 });
  expect(text(".prg-value-state")).toBe("Orders: Not available");
  cleanup();
  show("Derived", props("less"), { a: 5, b: 4173 }, { annotations: { "/b": "suppressed" } });
  expect(text(".prg-value-state")).toBe("Orders: Withheld");
  expect(document.body.textContent).not.toMatch(/4,?173|4,?168/);
  await clean();
});

const work = [{ team: "Access", hours: 2, day: "2026-05-30" }, { team: "Billing", hours: 9, day: "2026-06-02" }, { team: "Access", hours: 5, day: "2025-12-01" }, { team: "Billing", hours: 4, day: "2026-05-02" }, { team: "Access", hours: -1, day: "soon" }];
it.each([
  [{ how: "sum", value: "hours" }, ["Billing13", "Access6"]],
  [{ how: "avg", value: "hours", unit: "h" }, ["Billing of 2 6.5 h", "Access of 3 2 h"]],
  [{ how: "count" }, ["Access3", "Billing2"]],
  [{ how: "sum", value: "hours", by: "day", every: "month" }, ["Dec 20255", "May 20266", "Jun 20269"]],
  [{ how: "count", by: "day", every: "year" }, ["20251", "20263"]],
])("Groups adds up the host's rows: %o", async (props, said) => {
  show("Groups", { title: "Hours", data: at("/rows"), by: "team", ...props }, { rows: work });
  expect(all(".prg-groups-rows li")).toEqual(said);
  await clean();
});

it("draws cents as money and ratios as percentages", () => {
  const props = { label: "Change", how: "change", first: at("/a"), firstLabel: "May", second: at("/b"), secondLabel: "April" };
  show("Derived", { ...props, first: at("/a_cents"), second: at("/b_cents"), unit: "USD/100" }, { a_cents: 12550, b_cents: 10000 });
  expect(document.body.textContent).toContain("+$25.50");
  expect(document.body.textContent).toContain("$100");
  expect(document.body.textContent).toContain("+25.5%");
  cleanup();
  show("Derived", { ...props, unit: "ratio" }, { a: 0.93, b: 0.9 });
  expect(document.body.textContent).toMatch(/\+3\s*points/);
  expect(document.body.textContent).toContain("90%");
  cleanup();
  // Dollars and euros side by side: no total, and no bars to compare them by.
  show("Groups", { title: "Owed", data: at("/rows"), by: "currency", how: "sum", value: "cents", unit: "/100" }, { rows: [{ currency: "CAD", cents: 612000 }, { currency: "USD", cents: 485050 }] });
  expect(document.body.textContent).toContain("CA$6,120");
  expect(document.body.textContent).toContain("$4,850.50");
  expect(document.body.textContent).not.toContain("in all");
  expect(document.querySelector(".prg-groups-track")).toBeNull();
});

it("Groups counts what it leaves out, and says how many groups are not shown", () => {
  const props = { title: "Hours", data: at("/rows"), by: "team", how: "sum", value: "hours" };
  show("Groups", props, { rows: [...work, { team: null, hours: 3 }, { team: "Access", hours: "7" }, 4] });
  expect(text()).toContain("3 rows have nothing to group or to add, so they are not drawn.");
  expect(text(".prg-x-tag")).toBe("19 in all");
  cleanup();
  show("Groups", props, { rows: Array.from({ length: 15 }, (_, i) => ({ team: `Team ${i}`, hours: i })) });
  expect(all(".prg-groups-rows li")).toHaveLength(12);
  expect(text()).toContain("3 smaller ones are not shown.");
});
