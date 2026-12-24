/** Tables that are read as well as looked up: words wrap, shared values head their rows, a total stands apart (ADR-057). */
import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { ParergonMessage, ParergonProvider } from "../src/index.js";

const draw = (props: object, rows: readonly object[]) =>
  render(
    <ParergonProvider>
      <ParergonMessage message={{ id: "m", parts: [{ type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: "n", nodes: { n: { id: "n", type: "Table", props: { caption: "Plan", rows: { path: "/rows" }, ...props } } } } }] } as never} data={{ rows }} />
    </ParergonProvider>,
  );
const columns = [{ key: "day", label: "Day" }, { key: "time", label: "Time" }, { key: "what", label: "What" }];
const rows = [
  { day: "2026-05-01", time: "09:00", what: "The garden, before the crowds come in from the station" },
  { day: "2026-05-01", time: "12:00", what: "Lunch" },
  { day: "2026-05-02", time: "10:00", what: "The market" },
];

it("a shared value heads its rows once, and leaves the columns", () => {
  const { container } = draw({ columns, groupBy: "day" }, rows);
  expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Time", "What", "May 1, 2026", "May 2, 2026"]);
  expect([...container.querySelectorAll("tbody tr")].map((r) => r.className || "row")).toEqual(["prg-group", "row", "row", "prg-group", "row"]);
  // What is left names its row.
  expect(within(container.querySelector("tbody")!).getAllByRole("rowheader").map((h) => h.textContent)).toEqual(["09:00", "12:00", "10:00"]);
});

it("a group that is not a column, or the only one, changes nothing", () => {
  const plain = draw({ columns, groupBy: "nope" }, rows);
  expect(plain.container.querySelector(".prg-group")).toBeNull();
  plain.unmount();
  expect(draw({ columns: columns.slice(0, 1), groupBy: "day" }, rows).container.querySelector(".prg-group")).toBeNull();
});

it("marks words to be read, and a last row that is a total", () => {
  const { container } = draw({ columns: [{ key: "a", label: "A" }, { key: "b", label: "B" }] }, [{ a: "Total", b: 1 }, { a: "Rent", b: rows[0]!.what }, { a: "Total", b: 2 }]);
  expect([...container.querySelectorAll("[data-long]")].map((c) => c.textContent)).toEqual([rows[0]!.what]);
  expect([...container.querySelectorAll("tbody tr")].map((r) => r.hasAttribute("data-total"))).toEqual([false, false, true]);
});

it("no rows, and no columns, still draw", () => {
  expect(draw({ columns, groupBy: "day" }, []).container.textContent).toContain("No rows");
  expect(draw({ columns: [] }, rows).container.querySelector("table")).not.toBeNull();
});
