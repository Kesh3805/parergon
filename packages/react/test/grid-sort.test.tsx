/** Sorting the grid by several columns: from the headers with a modifier, or from the Sort button. */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, expect, it } from "vitest";
import { ParergonGrid, type FieldSpec } from "../src/grid/index.js";

afterEach(cleanup);
const fields: FieldSpec[] = [
  { key: "id", label: "Id", semantic: "category" },
  { key: "region", label: "Region", semantic: "category" },
  { key: "revenue", label: "Revenue", semantic: "money", unit: "USD" },
  { key: "opened", label: "Opened", semantic: "time" },
];
const rows = [
  { id: "a", region: "South", revenue: 10, opened: "2026-01-01" },
  { id: "b", region: "North", revenue: null, opened: "2026-02-01" },
  { id: "c", region: "North", revenue: 20, opened: "2026-03-01" },
  { id: "d", region: null, revenue: 90, opened: "2026-01-01" },
  { id: "e", region: "South", revenue: 30, opened: "2026-02-01" },
  { id: "f", region: "North", revenue: 20, opened: "2026-01-01" },
];
const show = () => render(<ParergonGrid id="s" title="Stores" fields={fields} data={rows} />);
const ids = () => [...document.querySelectorAll('[role="gridcell"][aria-colindex="1"]')].map((c) => c.textContent).join("");
const head = (name: string) => screen.getByRole("columnheader", { name });
const button = (name: string) => within(head(name)).getByRole("button", { name });
const press = (name: string, how: object = {}) => fireEvent.click(button(name), how);
const sorts = () => ["Id", "Region", "Revenue", "Opened"].map((n) => head(n).getAttribute("aria-sort"));
const said = () => screen.getByRole("status").textContent;
const clean = async () => expect((await axe.run(document.body, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } })).violations).toEqual([]);

it("a plain press sorts by that column alone: one way, the other, then not at all", () => {
  show();
  expect(said()).toBe("");
  press("Revenue");
  expect(ids()).toBe("decfab");
  press("Revenue");
  expect(ids()).toBe("acfedb");
  press("Revenue");
  expect(ids()).toBe("abcdef");
  expect(said()).toBe("Not sorted");
  press("Region");
  press("Revenue");
  expect(sorts()).toEqual(["none", "none", "descending", "none"]);
});

it("a press with Shift sorts within the columns before it, stably, with empty cells last", async () => {
  show();
  press("Region");
  press("Revenue", { shiftKey: true });
  // North: c and f tie and keep their order, b has no figure. Then South. d has no region.
  expect(ids()).toBe("cfbead");
  press("Revenue", { shiftKey: true });
  expect(ids()).toBe("cfbaed");
  expect(said()).toBe("Sorted by Region, A to Z; then Revenue, smallest first");
  // One header says it is sorted; the next says its place in words, and its name stays its name.
  expect(sorts()).toEqual(["none", "ascending", null, "none"]);
  expect(document.getElementById(button("Revenue").getAttribute("aria-describedby")!)!.textContent).toBe("Sort key 2 of 2, smallest first");
  expect([...document.querySelectorAll(".prg-dgrid-columns .prg-dgrid-nth")].map((n) => n.textContent)).toEqual(["1", "2"]);
  await clean();
  press("Revenue", { ctrlKey: true });
  expect(said()).toBe("Sorted by Region, A to Z");
  expect(document.querySelector(".prg-dgrid-columns .prg-dgrid-nth")).toBeNull();
});

it("taking the first key away makes the next one first", () => {
  show();
  press("Region");
  press("Opened", { metaKey: true });
  press("Region", { shiftKey: true });
  press("Region", { shiftKey: true });
  expect(said()).toBe("Sorted by Opened, newest first");
  expect(sorts()).toEqual(["none", "none", "none", "descending"]);
});

it("the Sort button does the same with no modifier: add, turn around, remove", async () => {
  show();
  const open = screen.getByRole("button", { name: "Sort" });
  expect(open.getAttribute("aria-expanded")).toBe("false");
  await userEvent.click(open);
  expect(open.getAttribute("aria-expanded")).toBe("true");
  const panel = within(screen.getByRole("group", { name: "Sort Stores" }));
  await userEvent.selectOptions(panel.getByRole("combobox", { name: "Sort by" }), "Region");
  await userEvent.selectOptions(panel.getByRole("combobox", { name: "Then sort by" }), "Revenue");
  expect(ids()).toBe("cfbead");
  // A column already in the sort is not offered again.
  expect(panel.getAllByRole("option").map((o) => o.textContent)).toEqual(["Then by", "Id", "Opened"]);
  await userEvent.click(panel.getByRole("button", { name: "Region, A to Z. Turn around" }));
  expect(ids()).toBe("eacfbd");
  expect(said()).toBe("Sorted by Region, Z to A; then Revenue, largest first");
  await clean();
  await userEvent.click(panel.getByRole("button", { name: "Stop sorting by Region" }));
  await new Promise((r) => requestAnimationFrame(r));
  expect(document.activeElement).toBe(panel.getByRole("button", { name: "Stop sorting by Revenue" }));
  await userEvent.keyboard("{Enter}");
  await new Promise((r) => requestAnimationFrame(r));
  expect(document.activeElement).toBe(panel.getByRole("combobox", { name: "Sort by" }));
  expect(ids()).toBe("abcdef");
});
