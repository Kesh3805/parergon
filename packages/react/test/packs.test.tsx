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
  expect(text()).toBe("Not shown: there is no price that can be read.");
});

it("does not take a field the record only inherits", () => {
  show("Product", { title: "Lamp", price: 3 }, { fields: { note: "constructor" } });
  expect(text()).not.toContain("function");
});

it("adds up a receipt, and says when the total it was given is not the sum", () => {
  const order = { items: [{ name: "A", price: 0.1 }, { name: "B", price: 0.2, quantity: 2 }], tax: 0.05, total: 9, currency: "USD" };
  show("Receipt", order);
  expect(text()).toContain("The lines here add up to $0.55, not $9.00.");
  expect(text()).toContain("Added up here$0.55On the bill$9.00Too much by$8.45");
  cleanup();
  show("Receipt", { items: [{ name: "A", price: 5 }, { name: "B" }], total: 5 });
  expect(text()).toContain("1 line without a price that can be read.");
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

/* Each of these was a false figure or a false statement that a hostile review found. */

const hide = (...paths: string[]) => Object.fromEntries(paths.map((p) => [`/it${p}`, "suppressed"]));

it("trusts the total it was given, whatever the lines are made of", () => {
  show("Receipt", { items: [{ name: "A", price: 5 }, { name: "B", price: 6 }], tax: 1, total: 12 });
  expect(document.querySelector(".prg-receipt-total")!.textContent).toBe("Total Adds up12");
  cleanup();
  show("Receipt", { items: [{ name: "A", price: 5 }, { name: "B", price: 6 }] });
  expect(text()).not.toContain("Adds up");
  cleanup();
  show("Receipt", { items: [{ description: "Seats", quantity: 3, amount: 30 }], total: 30, currency: "usd" });
  expect(text()).toBe("ReceiptSeatsQuantity 3$30Total$30");
  cleanup();
  show("Receipt", { items: [{ name: "A", price: 120 }], vat: 20, total: 120 });
  expect(text()).toContain("The total is the lines without the tax.");
  expect(text()).not.toContain("add up");
  cleanup();
  show("Receipt", { items: [{ name: "A", price: "100.00" }], tax: "8.50", total: "108.50", currency: "USD" });
  expect(text()).toContain("Total Adds up$108.50");
  expect(text()).not.toContain("add up");
  cleanup();
  show("Receipt", { items: [{ name: "A", price: 100 }], tax: "about 8" });
  expect(text()).not.toContain("Total");
  cleanup();
  show("Receipt", { items: [{ name: "A", price: 1.254 }], currency: "KWD" });
  expect(text()).toMatch(/Total\D*1\.254$/);
  cleanup();
  show("Receipt", { items: [], total: 50 });
  expect(text()).toContain("Total50");
});

it("works nothing out around a value that was withheld", () => {
  const order = { items: [{ name: "A", price: 100, quantity: 3 }], tax: 20 };
  for (const path of ["/tax", "/items/0/quantity", "/items/0"]) {
    show("Receipt", order, {}, hide(path));
    expect(text(), path).not.toMatch(/Total\d|Subtotal/);
    cleanup();
  }
  show("Poll", { question: "Q", options: [{ name: "a", votes: 10 }, { name: "b", votes: 90 }] }, {}, hide("/options/1/votes"));
  expect(text()).not.toMatch(/%|10 votes/);
  cleanup();
  show("Ledger", [{ merchant: "A", amount: 5 }, { merchant: "B", amount: 7 }], {}, hide("/1/amount"));
  expect(text()).not.toMatch(/In5|Out/);
  cleanup();
  show("Product", { name: "Lamp", price: 4 }, {}, hide("/price"));
  expect(text()).toBe("Not shown: price is withheld or still loading.");
  cleanup();
  // What has no part in a sum takes nothing from it.
  show("Receipt", { ...order, number: "A-1" }, {}, hide("/number"));
  expect(text()).toContain("Total320");
});

it("never adds one currency to another", () => {
  const two = [{ currency: "USD" }, { currency: "JPY" }];
  show("Pipeline", [{ deal: "a", stage: "Won", amount: 100, ...two[0] }, { deal: "b", stage: "Won", amount: 1000000, ...two[1] }]);
  expect(text()).not.toContain("1,000,100");
  expect(text()).toContain("¥1,000,000");
  cleanup();
  show("Ledger", [{ merchant: "a", amount: 100, ...two[0] }, { merchant: "b", amount: 100, ...two[1] }]);
  expect(text()).not.toContain("200");
  expect(text()).toContain("not added up");
  cleanup();
  show("Budget", [{ category: "a", spent: 1, limit: 2, ...two[0] }, { category: "b", spent: 1, limit: 2, ...two[1] }]);
  expect(text()).toContain("$1 left");
  expect(text()).toContain("¥1 left");
  expect(text()).not.toContain("2 of 4");
});

it("drops no dose, and says nothing of how often", () => {
  show("Doses", [{ medicine: "W", times: ["08:00", "bedtime", "9:00"], dose: 15, unit: "mg", frequency: "weekly" }]);
  expect(text()).toContain("09:00");
  expect(text()).toContain("W, bedtime");
  expect(text()).toContain("15 mg. Weekly");
  expect(text()).not.toMatch(/a day|Nothing/);
});

it("adds up no hours when a shift could not be read", () => {
  show("Rota", [{ name: "R", shifts: [{ day: "Mon", start: "9:00", end: "17:00" }, { day: "Tue", start: "10:00", end: "12:00" }] }]);
  expect(text()).toContain("10 h");
  cleanup();
  show("Rota", [{ name: "R", shifts: [{ day: "Mon", start: "early", end: "17:00" }, { day: "Tue", start: "10:00", end: "12:00" }] }]);
  expect(text()).toContain("Not known");
  expect(text()).toContain("1 shift could not be read");
  expect(text()).not.toContain("2 h");
});

it("says a service is up only as far as the readings do", () => {
  for (const [days, says] of [[[100, null], "No reading for 1 service"], [[100, 99.2], "All at 99% or more"], [[99, 100], "All at 100%"], [[100, 20], "1 service below 99%"]] as const) {
    show("Uptime", [{ service: "API", days }]);
    expect(text()).toContain(says);
    cleanup();
  }
  show("Uptime", [{ service: "API", days: [...Array(30).fill(0), ...Array(90).fill(100)] }]);
  expect(text()).toContain("API100%");
});

it.each([
  ["Product", { name: "Mug", price: 8, quantity: 2 }, /left|stock/],
  ["Product", { name: "Mug", price: 5, unit: "kg" }, /kg/],
  ["Product", { name: "Mug", price: 5, stock: -3 }, /Only/],
  ["Stay", { hotel: "H", checkIn: "2026-02-27", checkOut: "2026-03-02", price: 552 }, /1,656|A night/],
  ["Loan", { amount: 1000, rate: 5, term: 360 }, /360|\d/],
  ["Nutrition", { energy: 1800, nutrients: [] }, /1,800/],
  ["Course", { course: "C", lessons: [{ name: "a", duration: 754 }] }, /12 h/],
  ["Course", { course: "C", lessons: [] }, /Finished/],
  ["Course", { course: "C", lessons: [{ name: "a", done: true }, { id: 4, done: false }] }, /Finished/],
  ["Forecast", { city: "L", temperature: 9, hourly: [{ time: "09:00", temp: 9, precipitation: 4.2, pop: 0.6 }, { time: "10:00", temp: 9 }] }, /%/],
  ["Case", { subject: "S", status: "resolved", opened: "2019-06-03T09:12" }, /Jun 3, 09:12/],
])("%s does not take %j for what it is not", (type, it, wrong) => {
  show(type, it);
  expect(text()).not.toBe("");
  expect(text()).not.toMatch(wrong);
});

it("writes a reading, a rate and a price as they were given", () => {
  show("Vitals", [{ test: "T", value: 0.0144, low: 0, high: 0.014, unit: "ng/mL" }]);
  expect(text()).toContain("0.0144 ng/mL");
  expect(text()).toContain("Above the range, 0 to 0.014");
  cleanup();
  show("Quote", { symbol: "EURUSD", price: 1.0845, dayLow: 1.0801, dayHigh: 1.0912 });
  expect(text()).toMatch(/1\.0845.*1\.0801.*1\.0912/);
  cleanup();
  show("Listing", { address: "A", rent: 900, area: 2000, currency: "USD" });
  expect(text()).toContain("$0.45");
  cleanup();
  show("Ledger", [{ merchant: "Till", amount: 900, type: "debit" }]);
  expect(text()).toContain("−900");
});

it("says the year, and when a time is in UTC", () => {
  show("Case", { subject: "S", opened: "2019-06-03T09:12Z" });
  expect(text()).toContain("Jun 3, 2019, 09:12 UTC");
  cleanup();
  show("Poll", { question: "Q", options: [{ name: "a", votes: 1 }], closes: "2020-01-01" });
  expect(text()).toContain("closes Jan 1, 2020");
  expect(text()).not.toContain("open");
});

it("takes new terms when the data changes, and survives a shorter quiz", async () => {
  const page = (type: string, it: unknown) => (
    <ParergonProvider registry={registry}>
      <ParergonMessage data={{ it } as never} message={{ id: "m", parts: [{ type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: "n", nodes: { n: { id: "n", type, props: { data: { path: "/it" } } } } } }] } as never} />
    </ParergonProvider>
  );
  const q = (question: string) => ({ question, options: ["a", "b"], answer: "a" });
  const view = render(page("Quiz", [q("One?"), q("Two?"), q("Three?")]));
  for (let i = 0; i < 2; i++) {
    await userEvent.click(screen.getByRole("button", { name: /^a/ }));
    await userEvent.click(screen.getByRole("button", { name: "Next" }));
  }
  expect(document.activeElement?.textContent).toBe("Three?");
  view.rerender(page("Quiz", [q("One?")]));
  expect(text()).toContain("Question 1 of 1");
  await userEvent.click(screen.getByRole("button", { name: /^a/ }));
  await userEvent.click(screen.getByRole("button", { name: "See how you did" }));
  expect(document.activeElement?.textContent).toBe("1 of 1right");
  view.rerender(page("Recipe", { title: "R", serves: 2, ingredients: [{ name: "Rice", amount: 50, unit: "g" }] }));
  view.rerender(page("Recipe", { title: "R", serves: 4, ingredients: [{ name: "Rice", amount: 100, unit: "g" }] }));
  expect(text()).toContain("4 servings");
  expect(text()).toContain("100 g");
});

it("refuses a name the card does not know, and a unit that is a figure", () => {
  for (const props of [{ fields: { cost: "price" } }, { fields: { price: 4 } }, { unit: "000 million" }]) {
    show("Product", { name: "Lamp", price: 5 }, props);
    expect(document.querySelector(".prg-x")).toBeNull();
    cleanup();
  }
  show("Product", { name: "Lamp", price: 5, PRICE: 99 }, { fields: null });
  expect(text()).toContain("5");
  expect(text()).not.toContain("99");
});

it("suggests by what is in the data, not by a name and a value", () => {
  const types = (data: unknown, catalog = registry) => suggest(data, catalog, 20).map((x) => x.type);
  const kpis = types({ kpis: [{ name: "Revenue", value: 100 }, { name: "Churn", value: 3 }] });
  expect(kpis).not.toContain("Vitals");
  expect(kpis).not.toContain("Ledger");
  expect(kpis).toContain("BarChart");
  expect(types({ db: { name: "db1", value: 93, last: 4 } })).not.toContain("Quote");
  const paid = suggest({ rows: [1, 2, 3].map((d) => ({ date: `2026-06-0${d}`, paid: d, orderNumber: 100 + d })) }, registry, 20);
  expect(paid.filter((x) => x.type === "LineChart").map((x) => x.node.props["y"])).toEqual([["paid"]]);
  expect(types([2023, 2024, 2025].map((year) => ({ year, revenue: year * 2 })))).toContain("LineChart");
  expect(types({ name: "Lamp", price: 4, brand: "B" })[0]).toBe("Product");
  expect(types({ it: { name: "Lamp", price: 4 } }, { Product: { ...businessCatalog["Product"]! } } as never)).toEqual(["Product"]);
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
  ["a sign that is a figure", { label: "Only ⑫ left, save ½" }],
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

it("keeps the model's own figures off a card it designs", () => {
  design([{ fact: "Only 12 left at $5" }, { bar: "Only 12", of: "price" }]);
  expect(text()).not.toMatch(/12|\$5/);
  cleanup();
  design([{ figure: "price", unit: "EUR" }]);
  expect(text()).toBe("$40");
  cleanup();
  design([{ figure: "price" }], undefined, { unit: "000" });
  expect(document.querySelector(".prg-design")).toBeNull();
  cleanup();
  design([{ text: "year" }, { text: "sku" }, { text: "order" }, { each: "tags", show: { pill: "x" } }], { year: 2024, sku: 104822, order: "2024-07", tags: ["New"] });
  expect(text()).toBe("20241048222024-07New");
});

it("says when a field has no value, and never reaches past the record", () => {
  design([{ title: "name" }, { figure: "cost" }, { text: "constructor/name" }, { text: "parts" }]);
  expect(text()).toContain("No value");
  expect(text()).toContain("Not a single value");
  expect(text()).not.toContain("Object");
});

/* The second hostile review ----------------------------------------------------------------------- */

it("does not give a withheld currency the one the model named, nor add around it", () => {
  const two = [{ name: "a", amount: 100, currency: "USD" }, { name: "b", amount: 100000, currency: "JPY" }];
  show("Ledger", two, { unit: "USD" }, { "/it/1/currency": "suppressed" });
  expect(text()).toContain("A currency here is not known");
  expect(text()).not.toMatch(/100,100|\$100,000/);
  cleanup();
  show("Product", { name: "Lamp", price: 5000, currency: "JPY" }, { unit: "USD" }, { "/it/currency": "suppressed" });
  expect(text()).toBe("Lamp5,000");
  cleanup();
  show("Design", { price: 5000, currency: "JPY" }, { layout: [{ figure: "price" }], unit: "USD" }, { "/it/currency": "suppressed" });
  expect(text()).toBe("5,000");
  cleanup();
  show("Receipt", { items: [{ name: "a", amount: 100, currency: "USD" }, { name: "b", amount: 10000, currency: "JPY" }] }, {}, { "/it/items/1/currency": "suppressed" });
  expect(text()).not.toMatch(/10,100|Total/);
});

it.each([
  [[{ what: "Picked up", done: true }, { what: "Delivered", done: 0 }], "Picked up"],
  [[{ what: "Picked up", done: "true" }, { what: "Delivered", done: "false" }], "Picked up"],
  [[{ what: "Delivered", done: false }, { what: "Out", done: false }, { what: "Picked up", done: true }], "Picked up"],
  [[{ what: "Picked up", done: true }, { what: "Customs", done: false }, { what: "Arrived", done: true }], "Arrived"],
])("says a parcel is where its last finished event was", (events, where) => {
  show("Parcel", { events });
  expect(screen.getByRole("heading").textContent).toBe(where);
});

it("does not say where a parcel is around an event that is missing here", () => {
  const events = [{ what: "Picked up", done: true }, { what: "Delivered", done: false }];
  for (const [given, annotations] of [[events, { "/it/events/1/done": "suppressed" }], [events, { "/it/events/1": "suppressed" }], [[...events, { when: "09:00" }], undefined]] as const) {
    show("Parcel", { events: given }, {}, annotations);
    expect(screen.getByRole("heading").textContent).toBe("Not known where it is");
    cleanup();
  }
});

it("takes a bill's currency from its lines, and adds nothing across two", () => {
  show("Receipt", { items: [{ name: "a", amount: 100, currency: "USD" }, { name: "b", amount: 10000, currencyCode: "JPY" }] });
  expect(text()).toContain("¥10,000");
  expect(text()).toContain("different currencies");
  expect(text()).not.toContain("Total");
  cleanup();
  show("Receipt", { items: [{ name: "a", amount: 100, currency: "USD" }] }, { unit: "usd" });
  expect(text()).toContain("Total$100");
  cleanup();
  show("Receipt", { items: [{ name: "a", amount: 100, currency: "EUR" }] });
  expect(text()).toContain("Total€100");
});

it("says when how often, or how much, to take is not there", () => {
  const rows = [{ medicine: "A", times: ["09:00"], frequency: "weekly", dose: 15, unit: "mg" }];
  show("Doses", rows, {}, { "/it/0/frequency": "suppressed" });
  expect(text()).toContain("How often not available");
  cleanup();
  show("Doses", [{ medicine: "A", times: ["09:00"] }, { medicine: "C", times: "22:00" }]);
  expect(text()).not.toMatch(/Nothing|1 dose/);
});

it("adds nothing up when a row is left out, or still loading", () => {
  show("Ledger", [{ name: "a", amount: -100 }, { name: "b", amount: "1,200.00" }], { unit: "USD" });
  expect(text()).not.toMatch(/Out/);
  cleanup();
  show("Budget", [{ name: "a", spent: 100, limit: 200 }, { name: "b", spent: "x", limit: 5 }], { unit: "USD" });
  expect(document.querySelector(".prg-budget-left")).toBeNull();
  cleanup();
  show("Pipeline", [{ name: "a", stage: "Won", amount: 100 }, { name: "b", stage: "Won", amount: "x" }], { unit: "USD" });
  expect(text()).not.toContain("$100");
  cleanup();
  show("Receipt", { items: [{ name: "a", amount: 100 }] }, { unit: "USD" }, { "/it/tax": "loading" });
  expect(text()).not.toContain("Total");
});

it("reads which way money went, and says so when that is not known", () => {
  show("Ledger", [{ name: "Rent", amount: 900, direction: "out" }, { name: "Pay", amount: 2000, direction: "in" }], { unit: "USD" });
  expect(text()).toContain("In$2,000Out$900");
  cleanup();
  show("Ledger", [{ name: "Shoes", amount: -50, type: "credit" }, { name: "Pay", amount: 80 }], { unit: "USD" });
  expect(text()).toContain("In$80Out$50");
  cleanup();
  for (const [rows, annotations] of [[[{ name: "Rent", amount: 900, direction: "transfer" }]], [[{ name: "Rent", amount: 900, direction: "debit" }], { "/it/0/direction": "suppressed" }]] as [unknown, object?][]) {
    show("Ledger", rows, { unit: "USD" }, annotations);
    expect(text()).toContain("$900");
    expect(text()).not.toMatch(/\+|In\$/);
    cleanup();
  }
});

it("puts the record's currency on money, and on nothing else", () => {
  const home = { beds: 3, rating: 4.5, pulse: 72.5, price: 465000, currency: "USD" };
  show("Design", home, { layout: [{ figure: "beds" }, { figure: "rating" }, { figure: "pulse", unit: "BPM" }, { fact: "price", label: "Asking" }] });
  expect(text()).toBe("34.572.5 BPMAsking$465,000");
});

it("does not write the noise of adding decimals", () => {
  show("Ledger", [{ name: "a", amount: 0.1 + 0.2 }, { name: "b", amount: 19.99 }], { unit: "USD" });
  expect(text()).toContain("+$0.30");
  expect(text()).not.toMatch(/0000/);
  cleanup();
  show("Receipt", { items: [{ name: "a", price: 1.1, quantity: 3 }], total: 1.1 * 3 }, { unit: "USD" });
  expect(text()).toContain("Total$3.30");
});

it("never shows another field as one that was withheld or cannot be read", () => {
  show("Product", { name: "Lamp", price: 8, amount: 24 }, {}, { "/it/price": "suppressed" });
  expect(text()).toContain("Not shown: price is withheld");
  cleanup();
  show("Product", { name: "Lamp", price: "On request", amount: 24 });
  expect(text()).toBe("Not shown: there is no price that can be read.");
  cleanup();
  // What is withheld inside a list is not what is missing above it.
  show("Case", { title: "Help", messages: [{ text: "Hi", from: "Ann" }] }, {}, { "/it/messages/0/subject": "suppressed" });
  expect(text()).toContain("Help");
});

it("holds back what a list item cannot back up", () => {
  for (const gone of ["quantity", "amount"]) {
    show("Receipt", { items: [{ name: "a", price: 10, quantity: 3, amount: gone === "amount" ? 25 : undefined }] }, {}, { [`/it/items/0/${gone}`]: "suppressed" });
    expect(text()).toContain("1 line without a price that can be read");
    expect(text()).not.toMatch(/10|30/);
    cleanup();
  }
  show("Match", { home: "A", away: "B", homeScore: 3, awayScore: 1, periods: [{ home: 1, away: 1 }, { home: 2, away: 0 }] }, {}, { "/it/periods/1": "suppressed" });
  expect(text()).not.toContain("do not add up");
  cleanup();
  show("Uptime", [{ name: "Site", days: ["100", "100"] }]);
  expect(text()).toContain("All at 100%");
  cleanup();
  show("Course", { name: "C", lessons: [{ name: "a", minutes: 5, done: 1 }, { name: "b", minutes: 10, done: "true" }] });
  expect(text()).toContain("Finished");
});

it("suggests a bill for an order, and no parcel for a calendar", () => {
  const types = (data: unknown) => suggest(data, registry, 20).map((x) => x.type);
  expect(types({ order: { id: "7", status: "Paid", date: "2026-06-03", items: [{ name: "A", price: 4 }], total: 4 } })).toContain("Receipt");
  expect(types({ events: [{ title: "Board meeting", date: "2027-01-02" }, { title: "Offsite", date: "2027-02-02" }] })).not.toContain("Parcel");
  expect(types({ up: { events: [{ title: "Board meeting", date: "2027-01-02" }] } })).not.toContain("Parcel");
  expect(types({ deals: [{ deal: "a", amount: 500, currency: "USD" }, { deal: "b", amount: 90000, currency: "JPY" }] })).not.toContain("Ranking");
});

it("counts a shift over several days, and writes figures and times as they came", () => {
  show("Rota", [{ name: "Ann", shifts: [{ day: "Fri", start: "2026-06-05T18:00", end: "2026-06-08T08:00" }] }]);
  expect(text()).toContain("62 h");
  cleanup();
  show("Loan", { price: 1500.5, rate: 5, years: 2 }, { unit: "USD" });
  expect(text()).toContain("Borrowed$1,500.50");
  cleanup();
  show("Parcel", { events: [{ what: "Sent", when: "2026-06-03T25:10" }] });
  expect(text()).toContain("2026-06-03T25:10");
});
