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
  expect(document.body.textContent).toMatch(/1 month without a value is not counted/);
  fireEvent.click(part(/Put back/)); // said while closed too: the figure alone would pass for the whole
  expect(document.body.textContent).toMatch(/1 month without a value is not counted/);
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

const drawn = (node: object, data: object, more: object = {}) => (
  <ParergonProvider registry={{ ...defaultCatalog, ...extraCatalog }}>
    <ParergonMessage data={data} {...more} message={{ id: "m", parts: [{ type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: "n", nodes: { n: { id: "n", ...node } } } }] } as never} />
  </ParergonProvider>
);

it("tells how a figure in a sentence was made, and where it came from", () => {
  const node = { type: "Statement", props: { text: "It came to {r}, in {none}.", units: { r: "USD" }, values: { r: { path: "/months", pipe: [{ filter: { field: "quarterName", eq: "Q2" } }, { sum: "revenue" }] }, none: { path: "/gone" } } } };
  const data = { months: [{ quarterName: "Q2", revenue: 5 }, { quarterName: "Q1", revenue: 9 }] };
  const descriptors = [{ path: "/months", kind: "table", provenance: { source: "Billing", asOf: "2026-06-30" } }];
  const { container, rerender } = render(drawn(node, data, { descriptors }));
  const figure = screen.getByRole("button", { name: "$5" }); // the only one: what is missing cannot be asked about
  fireEvent.click(figure);
  expect(screen.getByText("Sum of revenue in months, where quarter name is Q2")).toBeTruthy();
  expect(screen.getByText("Billing, as of Jun 30, 2026")).toBeTruthy();
  rerender(drawn(node, data));
  expect(container.textContent).toContain("Not named by this app"); // never guessed
  fireEvent.keyDown(figure, { key: "Escape" });
  expect(figure.getAttribute("aria-expanded")).toBe("false");
  expect(container.textContent).toBe("It came to $5, in Not available.");
});

const phones = [{ model: "Aero", weight: 250 }, { model: "Bass", weight: 310 }, { model: "Calm", weight: 254.5 }, { model: "Dusk" }];
const lightest = { type: "Verdict", props: { label: "Lightest", name: "model", by: "weight", pick: "min", unit: "g", data: { path: "/phones" } } };

it("gives a label to whoever the data says has earned it", () => {
  const { container, rerender } = render(drawn(lightest, { phones }));
  expect(container.textContent).toBe("LightestAero250 gLowest weight, 3 compared. 1 without a value is not2 others");
  fireEvent.click(screen.getByRole("button", { name: "2 others" }));
  expect(screen.getAllByRole("listitem").map((li) => li.textContent)).toEqual(["Calm254.5 g+4.5 g", "Bass310 g+60 g"]);
  rerender(drawn(lightest, { phones: [...phones, { model: "Edge", weight: 250 }] }));
  expect(container.textContent).toMatch(/^Lightest, 2 tiedAero, Edge/);
  rerender(drawn({ ...lightest, props: { ...lightest.props, pick: "max" } }, { phones }));
  expect(container.textContent).toMatch(/Bass310 gHighest weight/);
  expect(screen.getAllByRole("listitem")[0]!.textContent).toBe("Calm254.5 g\u221255.5 g");
  rerender(drawn(lightest, { phones: [] }));
  expect(container.textContent).toBe("LightestNothing to compare");
  rerender(drawn({ ...lightest, props: { ...lightest.props, data: phones } }, {}));
  expect(container.textContent).toBe("Part of this answer could not be shown.");
});

it("does not name a withheld row, or crown it", () => {
  const { container } = render(drawn(lightest, { phones }, { annotations: { "/phones/0/weight": "suppressed" } }));
  expect(container.textContent).toMatch(/^LightestCalm/);
  expect(container.textContent).toMatch(/2 without a value are not/);
  expect(container.textContent).not.toMatch(/Aero|250/);
});

const total = { type: "Total", props: { label: "Revenue", name: "month", value: "revenue", unit: "USD", partWord: "month", parts: { path: "/rows" } } };

it("keeps a part taken away when rows arrive around it, and says when a whole row is withheld", () => {
  const rows = [{ month: "Apr", revenue: 1 }, { month: "May", revenue: 2 }, { month: "Jun", revenue: 4 }];
  const { container, rerender } = render(drawn(total, { rows }));
  fireEvent.click(part(/3 months/));
  fireEvent.click(part(/^Jun/));
  rerender(drawn(total, { rows: [{ month: "Mar", revenue: 8 }, ...rows] }));
  expect(container.textContent).toMatch(/^Revenue without Jun\$11/);
  rerender(drawn(total, { rows }, { annotations: { "/rows/0": "suppressed" } }));
  expect(container.textContent).toMatch(/1 month without a value is not counted/);
});

it("gives the reason a figure is absent from a sentence, and never another field's figure", () => {
  const node = { type: "Statement", props: { text: "Revenue {a}.", values: { a: { path: "/rows", pipe: [{ select: ["revenue", "cost"] }] } } } };
  const rows = [{ revenue: 5, cost: 71 }];
  const { container, rerender } = render(drawn(node, { rows }, { annotations: { "/rows/0/revenue": "suppressed" } }));
  expect(container.textContent).not.toContain("71");
  const plain = { type: "Statement", props: { text: "Revenue {a}.", values: { a: { path: "/a" } } } };
  rerender(drawn(plain, { a: 5 }, { annotations: { "/a": "suppressed" } }));
  expect(container.textContent).toBe("Revenue Suppressed.");
  rerender(drawn(plain, { a: 5 }, { annotations: { "/a": "loading" } }));
  expect(container.textContent).not.toContain("{");
});
