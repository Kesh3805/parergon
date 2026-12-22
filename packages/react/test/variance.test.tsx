/** Why a total moved: what the card says, what it refuses to say, and how it is read by ear and by hand. */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import axe from "axe-core";
import { expect, it } from "vitest";
import { extraCatalog } from "../src/extras.js";
import { defaultCatalog, ParergonMessage, ParergonProvider } from "../src/index.js";
import { checkPlan, promptFor } from "../src/prompt.js";

const registry = { ...defaultCatalog, ...extraCatalog };
const at = (path: string, pipe?: object[]) => ({ path, ...(pipe ? { pipe } : {}) });
const base = { title: "Spend", data: at("/rows"), name: "n", before: "a", after: "b", unit: "USD" };
const show = (props: object, rows: unknown, annotations?: object) => {
  cleanup();
  return render(
    <ParergonProvider registry={registry}>
      <ParergonMessage data={{ rows } as never} {...(annotations ? { annotations: annotations as never } : {})} message={{ id: "m", parts: [{ type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: "n", nodes: { n: { id: "n", type: "Variance", props: { ...base, ...props } } } } }] } as never} />
    </ParergonProvider>,
  );
};
const all = (selector: string) => [...document.querySelectorAll(selector)].map((n) => n.textContent);
const text = () => document.querySelector(".prg-x")?.textContent ?? "";
const notes = () => all(".prg-x-note").join(" ");
const clean = async () => expect((await axe.run(document.body, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } })).violations).toEqual([]);
const rows = [{ n: "Ads", a: 100, b: 140 }, { n: "Tools", a: 50, b: 20 }, { n: "Rent", a: 70, b: 70 }];
const sold = [{ n: "Crew", a: 1000, b: 1800, p0: 10, v0: 100, p1: 12, v1: 150 }, { n: "Extra", s: "new", a: null, b: 40 }];
const priced = { priceBefore: "p0", priceAfter: "p1", volumeBefore: "v0", volumeAfter: "v1", status: "s" };

it("goes from the start to the end, largest first, and says so aloud", async () => {
  show({ beforeLabel: "Q1", afterLabel: "Q2" }, [...rows].reverse());
  expect(all(".prg-vary-name")).toEqual(["Q1", "Ads", "Tools", "Q2"]);
  expect(all(".prg-vary-value")).toEqual(["$220", "+$40", "−$30", "$230"]);
  expect(document.querySelector(".prg-x-read")!.textContent).toBe("+$10 Ads moved it most, +$40. From $220 for Q1 to $230 for Q2. Ads +$40, Tools −$30.");
  expect(screen.getByRole("group", { name: "Spend" }).getAttribute("aria-describedby")).toBe(document.querySelector(".prg-x-read")!.id);
  expect(text()).toContain("Up 4.5%");
  expect(text()).toContain("Together they are the whole change");
  expect(notes()).toContain("1 row did not change.");
  await clean();
});

it("is worked by keyboard, with one stop for Tab", async () => {
  const user = userEvent.setup();
  show({}, rows);
  await user.tab();
  expect(document.activeElement!.getAttribute("aria-label")).toBe("Ads: +$40. $100 to $140");
  expect(all(".prg-vary-at")).toEqual(["Ads $100 to $140"]);
  await user.keyboard("{ArrowDown}");
  expect(all(".prg-vary-at")).toEqual(["Tools $50 to $20"]);
});

it("holds the small ones together, says how many, and does not let them cancel out unseen", () => {
  show({}, Array.from({ length: 14 }, (_, i) => ({ n: `n${i}`, a: 100, b: i % 2 ? 100 + 20 * (i + 1) : 100 - 20 * (i + 1) })));
  expect(all(".prg-vary-name")).toHaveLength(11);
  expect(all(".prg-vary-name").at(-2)).toBe("6 smaller");
  expect(screen.getByRole("button", { name: "6 smaller: +$60. +$240 up and −$180 down" })).toBeTruthy();
});

it("splits into price and volume, and says how what both made is given out", async () => {
  const split = (joint?: string) => {
    show({ ...priced, by: "effect", ...(joint ? { joint } : {}) }, sold);
    return all(".prg-vary-row").slice(1, -1);
  };
  expect(split()).toEqual(["Volume+$550", "Price+$250", "New rows+$40"]);
  expect(text()).toContain("shared half and half between them");
  expect(split("price")).toEqual(["Volume+$500", "Price+$300", "New rows+$40"]);
  expect(text()).toContain("is counted as price");
  expect(split("separate")).toEqual(["Volume+$500", "Price+$200", "Price and volume together+$100", "New rows+$40"]);
  expect(text()).toContain("is shown on its own");
  fireEvent.click(screen.getByRole("button", { name: "By name" }));
  expect(all(".prg-vary-name")).toEqual(["Before", "Crew", "Extra new", "After"]);
  expect(screen.getByRole("button", { name: "Crew: +$800. $1,000 to $1,800, Price +$200, Volume +$500, Both together +$100" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Extra new: +$40. not there before, $40 after" })).toBeTruthy();
  await clean();
  show({ ...priced }, [{ ...sold[0], p0: 1000 }]);
  expect(notes()).toContain("1 row has a value that is not price times volume. Its change is counted, and not split.");
  show({ priceBefore: "p0", volumeBefore: "v0" }, sold);
  expect(notes()).toContain("Price and volume are both needed at both ends");
});

it("opens as a table of every row, whose columns add up", async () => {
  show({ ...priced }, sold);
  expect(document.querySelector("table")).toBeNull();
  const details = document.querySelector<HTMLDetailsElement>(".prg-vary-table")!;
  details.open = true;
  fireEvent(details, new Event("toggle"));
  expect(all("thead th")).toEqual(["Name", "Before", "After", "Change", "From price", "From volume", "Not split"]);
  expect(all("tbody tr")).toEqual(["Crew$1,000$1,800$800$250$550$0", "ExtraNot there$40$40——$40", "Total$1,000$1,840$840$250$550$40"]);
  await clean();
});

it("takes nothing missing for 0, and gives no total without it", () => {
  const known = [{ n: "Ads", a: 100, b: 140 }, { n: "Tools", a: 50, b: null }];
  show({}, known);
  expect(all(".prg-vary-row")).toEqual(["Ads+$40"]);
  expect(notes()).toBe("Tools has no value at one end or both. A value that is not known is not 0, so there is no start, end or total.");
  expect(text()).toMatch(/No total/);
  show({}, [rows[0], { n: "Tools", a: 50, b: "20" }, 7]);
  expect(notes()).toContain("1 row has no value at one end or both. Tools has a value that is not a number.");
});

it("does not show or let on what is withheld, and waits for what is loading", () => {
  const secret = [rows[0], { n: "Tools", a: 50, b: 98765 }];
  for (const state of ["suppressed", "loading"]) {
    show({}, secret, { "/rows/1/b": state });
    expect(notes()).toContain("Tools is withheld or still loading");
    expect(document.body.innerHTML).not.toMatch(/98,?7|98,?8/);
    show({}, secret, { "/rows/1": state });
    expect(notes()).toContain("1 row is withheld or still loading");
    // A pipe could drop the row before anyone knew that it was there.
    show({ data: at("/rows", [{ filter: { field: "n", ne: "Rent" } }]) }, secret, { "/rows/1": state });
    expect(text()).toContain("nothing is worked out");
  }
  // Withheld, but nothing here rests on it.
  show({}, secret.map((r) => ({ ...r, note: "x" })), { "/rows/1/note": "suppressed" });
  expect(all(".prg-vary-row")).toHaveLength(4);
});

it("refuses what cannot be added up, in words", () => {
  const said = (props: object, given: unknown) => {
    show(props, given);
    expect(document.querySelector(".prg-vary-rows")).toBeNull();
    return all(".prg-value-state")[0];
  };
  const two = (x: string | null, y: string | null, key = "currency") => [{ n: "a", a: 1, b: 2, [key]: x }, { n: "b", a: 1, b: 2, [key]: y }];
  expect(said({}, [rows[0], rows[0]])).toBe("“Ads” is in more than one row. Adding them up could count one twice, so nothing is worked out.");
  expect(said({}, two("EUR", "USD"))).toBe("These rows are in EUR and USD, which cannot be added up.");
  expect(said({ unitKey: "u", unit: undefined }, two("kg", "lb", "u"))).toBe("These rows are in kg and lb, which cannot be added up.");
  expect(said({}, two("USD", null))).toBe("1 row does not say what unit it is in, so the rows cannot be added up.");
  expect(said({}, two("EUR", "EUR"))).toBe("These rows are in EUR, not USD, so nothing is shown.");
  expect(said({}, [{ n: "a", a: 1.7e308, b: 0 }, { n: "b", a: 1.7e308, b: 0 }])).toBe("These figures are too large to add up.");
  // Counts of things may be added up across currencies; with no unit it cannot be told, and says so.
  show({ unit: "orders" }, two("EUR", "USD"));
  expect(all(".prg-vary-value")[0]).toBe("2 orders");
  show({ unit: undefined }, two("EUR", "USD"));
  expect(notes()).toContain("If they are money, they do not add up.");
  show({ unit: undefined, unitKey: "currency" }, two("EUR", "EUR"));
  expect(all(".prg-vary-value")[0]).toBe("€2");
  const inCents = two("EUR", "EUR").map(({ a, b, ...r }: Record<string, unknown>) => ({ ...r, aCents: a, bCents: b }));
  show({ unit: "/100", before: "aCents", after: "bCents" }, inCents);
  expect(all(".prg-vary-value")[0]).toBe("€0.02");
});

it("judges up and down only when the plan says which is better", () => {
  const tones = () => [...document.querySelectorAll(".prg-vary-row")].map((n) => n.getAttribute("data-tone"));
  show({}, rows);
  expect(tones()).toEqual([null, null, null, null]);
  expect(text()).not.toMatch(/better|worse/i);
  show({ goodWhen: "down" }, rows);
  expect(tones()).toEqual([null, "bad", "good", null]);
  expect(screen.getByRole("button", { name: /^Ads: \+\$40, for the worse/ })).toBeTruthy();
});

it("says when the bars do not start at 0, and holds where nothing changed", () => {
  show({}, [{ n: "a", a: 1_000_000, b: 1_010_000 }]);
  expect(notes()).toContain("the bars start at $990,000 and not at 0");
  show({}, [{ n: "a", a: -1_000_000, b: -1_010_000 }]);
  expect(notes()).toContain("the bars start at −$990,000 and not at 0");
  show({}, [{ n: "a", a: 100, b: 200 }]);
  expect(notes()).not.toContain("not at 0");
  show({}, [{ n: "a", a: 0, b: 0 }]);
  expect(text()).toContain("No change Each row came to the same at both ends");
  expect(document.body.innerHTML).not.toMatch(/NaN|Infinity/);
});

it("takes figures only from the host, and a plan is checked before it is drawn", () => {
  show({ data: rows }, []);
  expect(document.querySelector(".prg-x")).toBeNull();
  expect(promptFor(registry)).toContain("- Variance { title: string, data: DATA, name: FIELD, before: FIELD, after: FIELD");
  const problems = (props: object, data: unknown) => checkPlan({ id: "s", revision: 0, rootId: "n", nodes: { n: { id: "n", type: "Variance", props: { ...base, ...props } } } } as never, registry, { data: { rows: data } as never });
  expect(problems({}, rows)).toEqual([]);
  expect(problems({ after: "zz" }, rows).join()).toContain("zz");
  expect(problems({}, [rows[0], rows[0]]).join()).toContain("more than one row has the same");
  expect(problems({ before: "margin_pct", after: "margin_pct", unit: "%" }, [{ n: "a", margin_pct: 1 }]).join()).toContain("adding those up means nothing");
});
