/** The business cards: whole from a path alone, right in their sums, plain about what they lack. */
import { cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, expect, it } from "vitest";
import { packExamples } from "../src/packs/examples.js";
import { extraCatalog } from "../src/extras.js";
import { defaultCatalog, ParergonMessage, ParergonProvider } from "../src/index.js";
import { businessCatalog, compose, designCatalog, packs, suggest, type Part } from "../src/packs/index.js";

afterEach(cleanup);
const registry = { ...defaultCatalog, ...extraCatalog, ...businessCatalog, ...designCatalog };
const draw = (surface: object, data: unknown, annotations?: object) =>
  render(
    <ParergonProvider registry={registry}>
      <ParergonMessage data={data as never} annotations={annotations as never} message={{ id: "m", parts: [{ type: "surface", id: "s", surface }] } as never} />
    </ParergonProvider>,
  );
const show = (type: string, it: unknown, props: object = {}, annotations?: object) => draw({ id: "s", revision: 0, rootId: "n", nodes: { n: { id: "n", type, props: { data: { path: "/it" }, ...props } } } }, { it }, annotations);
const text = () => document.querySelector(".prg-x")?.textContent ?? "";
const clean = async () => expect((await axe.run(document.body, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } })).violations).toEqual([]);
const names = Object.keys(businessCatalog);

it("has an example for every card, and no card named twice", () => {
  expect(names).toHaveLength(26);
  expect(Object.keys(packExamples).sort()).toEqual([...names, "Design"].sort());
  for (const name of names) expect(Object.hasOwn({ ...defaultCatalog, ...extraCatalog }, name), name).toBe(false);
});

it.each([...names, "Design"])("%s is whole from its example, and passes axe", async (type) => {
  const { data, node } = packExamples[type]!;
  draw({ id: "s", revision: 0, rootId: "n", nodes: { n: { id: "n", ...node } } }, data);
  expect(text().length).toBeGreaterThan(20);
  expect(text()).not.toMatch(/NaN|Infinity|undefined|null|\[object|Not shown|left out/);
  await clean();
});

it.each(names)("%s says what is wrong with data it cannot use, and draws no figure", (type) => {
  for (const [it, annotations] of [[{}], [[]], [[{}]], ["text"], [null], [undefined], [packExamples[type]!.data, { "/it": "suppressed" }]] as const) {
    show(type, it, {}, annotations);
    expect(text(), `${type} ${JSON.stringify(it)}`).toMatch(/\w/);
    expect(text()).not.toMatch(/NaN|Infinity|undefined|\[object|\d/);
    cleanup();
  }
});

it.each(names)("%s may not be given a record the model wrote", (type) => {
  const { it } = packExamples[type]!.data as { it: unknown };
  show(type, undefined, { data: it });
  expect(document.querySelector(".prg-x")).toBeNull();
});

it("finds a field whatever its case, and lets fields settle any other name", () => {
  show("Product", { PRODUCT_NAME: "x", Title: "Lamp", "unit-price": 1, cost: 40 }, { fields: { price: "cost" }, unit: "USD" });
  expect(text()).toContain("Lamp");
  expect(text()).toContain("$40");
  cleanup();
  show("Product", { title: "Lamp" });
  expect(text()).toBe("Not shown: there is no price.");
});

it("does not take a field the record only inherits", () => {
  show("Product", { title: "Lamp", price: 3 }, { fields: { note: "constructor" } });
  expect(text()).not.toContain("function");
});

it("adds up a receipt, and says when the total it was given is not the sum", () => {
  const order = { items: [{ name: "A", price: 0.1 }, { name: "B", price: 0.2, quantity: 2 }], tax: 0.05, total: 9, currency: "USD" };
  show("Receipt", order);
  expect(text()).toContain("The total given was $9.00. The lines add up to $0.55.");
  cleanup();
  show("Receipt", { items: [{ name: "A", price: 5 }, { name: "B" }], total: 5 });
  expect(text()).toContain("1 line without a price, so there is no total.");
});

it("works out a flight only from times that say where they are", () => {
  const flight = { from: "LHR", to: "JFK", depart: "2026-06-12T11:20+01:00", arrive: "2026-06-12T14:15-04:00" };
  show("Flight", flight);
  expect(text()).toContain("7 h 55 min");
  cleanup();
  show("Flight", { ...flight, depart: "2026-06-12T11:20", arrive: "2026-06-13T01:15" });
  expect(text()).not.toMatch(/\d h/);
  expect(text()).toContain("+1");
});

it("never says a parcel has arrived, only what its last event says", () => {
  const events = [{ status: "Left the depot", at: "2026-06-11T18:20" }, { status: "Out for delivery", at: "2026-06-12T07:45" }];
  for (const order of [events, [...events].reverse()]) {
    show("Parcel", { from: "Leeds", to: "York", events: order });
    expect(text()).toMatch(/^Latest updateOut for delivery/);
    expect(text()).not.toContain("Arrived");
    expect(document.querySelector(".prg-parcel-way")).toBeNull();
    cleanup();
  }
  show("Parcel", { events: [...events, { status: "Delivered", done: false }] });
  expect(text()).toMatch(/^On its wayOut for delivery/);
  expect(document.querySelector(".prg-parcel-way")).not.toBeNull();
});

it("never rounds a price, or a fall, to a figure that is not so", () => {
  show("Quote", { name: "Coin", price: 0.00001234, previous: 98765.4, currency: "USD" });
  expect(text()).toContain("$0.00001234");
  expect(text()).toContain(">99.9%");
  expect(text()).not.toMatch(/\$0\.00(?!\d)|100%/);
});

it("counts nights, savings and price for each unit of area", () => {
  show("Stay", { name: "H", checkIn: "2026-02-27", checkOut: "2026-03-02", night: 100, currency: "USD" });
  expect(text()).toContain("3 nights");
  expect(text()).toContain("$300");
  cleanup();
  show("Listing", { address: "A", price: 1000, area: 0 });
  expect(text()).not.toContain("Per unit");
});

it("leaves out rows it cannot read, and counts them", () => {
  show("Ledger", [{ name: "A", amount: 5 }, { name: "B" }], {});
  expect(text()).toContain("1 row is left out");
});

it("changes a recipe with its servings, as a cook would say it", async () => {
  show("Recipe", { title: "R", serves: 2, ingredients: [{ name: "Lemon", amount: 0.5 }, { name: "Rice", amount: 160, unit: "g" }] });
  expect(text()).toContain("½");
  await userEvent.click(screen.getByRole("button", { name: "More" }));
  expect(text()).toContain("¾");
  expect(text()).toContain("240 g");
  expect(text()).toContain("3 servings");
});

it("says only where a reading lies", () => {
  show("Vitals", [{ name: "A", value: 41, low: 50, high: 125 }, { name: "B", value: 5 }]);
  expect(text()).toContain("Below the range, 50 to 125");
  expect(text()).not.toMatch(/normal|healthy|danger|deficien/i);
});

it("runs a quiz to its score by keyboard, and takes an answer as text or place", async () => {
  show("Quiz", [{ question: "One?", options: ["1", "0"], answer: 1 }, { question: "Two?", options: ["a", "b"], answer: 1 }, { question: "Broken?", options: ["a"], answer: "z" }]);
  await userEvent.click(screen.getByRole("button", { name: /^1/ }));
  expect(screen.getByRole("status").textContent).toBe("Right.");
  await userEvent.click(screen.getByRole("button", { name: "Next" }));
  await userEvent.click(screen.getByRole("button", { name: "a" }));
  expect(screen.getByRole("status").textContent).toBe("Not quite.");
  await userEvent.click(screen.getByRole("button", { name: "See how you did" }));
  expect(text()).toContain("1 of 2");
});

it("works out a fixed-rate loan, and one without interest", () => {
  show("Loan", { price: 200000, rate: 6, years: 30, currency: "USD" });
  expect(text()).toContain("$1,199");
  cleanup();
  show("Loan", { price: 12000, rate: 0, years: 1 });
  expect(text()).toContain("1,000");
});

it("adds up a shift that runs past midnight", () => {
  show("Rota", [{ name: "R", shifts: [{ day: "Mon", start: "22:00", end: "06:30" }] }]);
  expect(text()).toContain("8 h 30 min");
});

it("gives each pack its own cards and the general ones, and nothing that is not registered", () => {
  expect(Object.keys(packs)).toHaveLength(11);
  expect(new Set(Object.values(packs).flatMap((p) => p.own))).toEqual(new Set(names));
  for (const pack of Object.values(packs)) {
    for (const own of pack.own) expect(pack.catalog).toHaveProperty(own);
    expect(Object.keys(pack.catalog).length).toBeLessThan(26);
    expect(Object.values(pack.catalog).every((e) => e !== undefined)).toBe(true);
  }
});

it.each(names)("suggests %s first for its own data, from its pack, and what it suggests draws", (type) => {
  const { it: value } = packExamples[type]!.data as { it: unknown };
  const pack = Object.values(packs).find((p) => p.own.includes(type))!;
  const [first] = suggest({ it: value }, pack.catalog);
  expect(first?.type).toBe(type);
  draw(compose("s", [first!]), { it: value });
  expect(document.querySelector(`.prg-${type.toLowerCase()}`)).not.toBeNull();
});

it("suggests the same each time, copies no figure, and stays within bounds", () => {
  const data = { sales: Array.from({ length: 20 }, (_, i) => ({ date: `2026-06-${String(i + 1).padStart(2, "0")}`, sales: 7310 + i })) };
  const all = suggest(data, registry);
  expect(suggest(data, registry)).toEqual(all);
  expect(all.map((x) => x.type)).toContain("LineChart");
  expect(JSON.stringify(all.map((x) => x.node))).not.toContain("73");
  expect(suggest(null, registry)).toEqual([]);
  const round: Record<string, unknown> = {};
  round["self"] = round;
  expect(suggest(round, registry).length).toBeLessThanOrEqual(8);
});

const design = (layout: unknown, it: unknown = { name: "Lamp", price: 40, currency: "USD", parts: [{ name: "Shade" }] }, props: object = {}) => show("Design", it, { layout, ...props });

it("draws the layout it is given, from fields alone", () => {
  design([[{ title: "name" }, { figure: "price" }], { each: "parts", show: { title: "name" } }] satisfies Part);
  expect(screen.getByRole("heading", { level: 3 }).textContent).toBe("Lamp");
  expect(screen.getByRole("heading", { level: 4 }).textContent).toBe("Shade");
  expect(text()).toContain("$40");
});

it.each([
  ["a figure in a label", [{ title: "name" }, { label: "Only 12 left" }]],
  ["a figure in another script", { label: "١٢" }],
  ["a figure beside a field", { figure: "price", label: "Was 90" }],
  ["a figure as a unit", { figure: "price", unit: "000" }],
  ["an empty list", []],
  ["a part nobody knows", { html: "<b>x</b>" }],
  ["a bar of nothing", { bar: "price" }],
  ["a layout too deep", [[[[[[["name"]]]]]]]],
  ["too many parts", Array.from({ length: 80 }, () => "name")],
])("refuses %s, and says where", (_, layout) => {
  const { issues } = (designCatalog.Design.definition.props as { "~standard": { validate(v: unknown): { issues?: { message: string; path: unknown[] }[] } } })["~standard"].validate({ layout });
  expect(issues?.[0]?.path[0]).toBe("layout");
  design(layout);
  expect(document.querySelector(".prg-design")).toBeNull();
});

it("says when a field has no value, and never reaches past the record", () => {
  design([{ title: "name" }, { figure: "cost" }, { text: "constructor/name" }, { text: "parts" }]);
  expect(text()).toContain("No value");
  expect(text()).toContain("Not a single value");
  expect(text()).not.toContain("Object");
});
