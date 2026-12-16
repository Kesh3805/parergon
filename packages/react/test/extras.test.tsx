/** A total that comes apart: every figure shown is a sum of the host's rows. */
import { act, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import axe from "axe-core";
import { expect, it } from "vitest";
import { defaultCatalog, ParergonMessage, ParergonProvider } from "../src/index.js";
import { extraCatalog } from "../src/extras.js";

const months = [{ month: "2026-04", revenue: 471000 }, { month: "2026-05", revenue: 489000 }, { month: "2026-06", revenue: 522000 }];
const show = (rows: unknown, annotations?: object, parts: unknown = { path: "/rows" }) =>
  render(
    <ParergonProvider registry={{ ...defaultCatalog, ...extraCatalog }}>
      <ParergonMessage data={{ rows } as never} annotations={annotations as never} message={{ id: "m", parts: [{ type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: "n", nodes: { n: { id: "n", type: "Total", props: { label: "Revenue", parts, name: "month", value: "revenue", unit: "USD", partWord: "month" } } } } }] } as never} />
    </ParergonProvider>,
  );
const figure = () => document.querySelector(".prg-total .prg-figure")!.textContent;
const part = (name: RegExp) => screen.getByRole("button", { name });

it("opens into its rows, and is what the rest add up to", async () => {
  const user = userEvent.setup();
  show(months);
  expect(figure()).toBe("$1,482,000");
  await user.click(part(/3 months/));
  expect(screen.getAllByRole("listitem").map((l) => l.textContent)).toEqual(["Apr 2026$471,000", "May 2026$489,000", "Jun 2026$522,000"]);
  await user.click(part(/Jun/));
  expect(part(/Jun/).getAttribute("aria-pressed")).toBe("false");
  expect(figure()).toBe("$960,000");
  expect(screen.getByRole("status").textContent).toBe("$960,000 without Jun 2026");
  expect((await axe.run(document.body, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } })).violations).toEqual([]);
  await user.click(part(/Jun/));
  expect(figure()).toBe("$1,482,000");
});

it("works from the keyboard, and Escape puts everything back", async () => {
  const user = userEvent.setup();
  show(months);
  await user.tab();
  await user.keyboard("{Enter}{Tab}{ArrowRight}{Enter}");
  expect(figure()).toBe("$993,000");
  await user.keyboard("{End} ");
  expect(figure()).toBe("$471,000");
  await user.keyboard("{Escape}");
  expect(figure()).toBe("$1,482,000");
  expect(document.activeElement).toBe(part(/3 months/));
});

it("answers while a part is in the hand, and only once it is away", () => {
  Element.prototype.setPointerCapture ??= () => {};
  show(months);
  fireEvent.click(part(/3 months/));
  const jun = part(/Jun/);
  const at = (type: "pointerDown" | "pointerMove" | "pointerUp", x: number) => act(() => void fireEvent[type](jun, { pointerId: 1, button: 0, clientX: x, clientY: 0 }));
  at("pointerDown", 0);
  at("pointerMove", 20);
  expect(figure()).toBe("$1,482,000");
  at("pointerMove", 90);
  expect(figure()).toBe("$960,000");
  at("pointerMove", 10);
  expect(figure()).toBe("$1,482,000");
  at("pointerMove", 90);
  at("pointerUp", 90);
  fireEvent.click(jun); // the click a browser sends after a drag
  expect(figure()).toBe("$960,000");
});

it("holds many small rows together as one, without losing a cent", () => {
  show(Array.from({ length: 40 }, (_, i) => ({ month: `Shop ${i}`, revenue: 0.1 * (i + 1) })));
  fireEvent.click(part(/12 months/));
  expect(screen.getAllByRole("listitem")).toHaveLength(12);
  expect(screen.getAllByRole("listitem")[11]!.textContent).toMatch(/^29 smaller/);
  expect(figure()).toBe("$82"); // 0.1 + 0.2 + ... + 4.0
});

it("says nothing about a withheld row", () => {
  show(months, { "/rows/1/revenue": "suppressed" });
  fireEvent.click(part(/2 months/));
  expect(document.body.textContent).not.toMatch(/489|1,482/);
  expect(document.body.textContent).toMatch(/1 without a value is not counted/);
});

it("takes its parts only from the host", () => {
  const { container } = show(months, undefined, [{ month: "May", revenue: 9 }]);
  expect(container.textContent).toBe("Part of this answer could not be shown.");
});

it("keeps figures in a sentence tied to the data", () => {
  const ui = (values: object) => (
    <ParergonProvider registry={{ ...defaultCatalog, ...extraCatalog }}>
      <ParergonMessage data={{ total: 1482000, best: "2026-06-01" }} message={{ id: "m", parts: [{ type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: "n", nodes: { n: { id: "n", type: "Statement", props: { text: "Revenue came to {total}, best on {best}. {gone}", values, units: { total: "USD" } } } } } }] } as never} />
    </ParergonProvider>
  );
  const { container, rerender } = render(ui({ total: { path: "/total" }, best: { path: "/best" } }));
  expect(container.textContent).toBe("Revenue came to $1,482,000, best on Jun 1, 2026. Not available");
  rerender(ui({ total: 99 }));
  expect(container.textContent).toBe("Part of this answer could not be shown.");
});
