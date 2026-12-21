/** Chart and table are two views of the same observations: the reader's row and span go with them. */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, expect, it, vi } from "vitest";
import { ParergonExperience } from "../src/experience/index.js";
import { ParergonChart, type ChartSpec } from "../src/viz/index.js";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});
const spec: ChartSpec = {
  id: "orders",
  title: "Orders by month",
  mark: "bar",
  x: { key: "month", label: "Month", semantic: "category" },
  series: [{ id: "orders", key: "orders", label: "Orders", semantic: "count" }],
  datum: { key: "id" },
};
const months = ["Jan", "Feb", "Mar", "Apr"];
const rows = months.map((month, i) => ({ id: month.toLowerCase(), month, orders: [120, 140, 95, 160][i] }));
const plot = () => screen.getByRole("group", { name: /Orders by month\. Arrow keys/ });
const current = () => document.querySelector('tr[aria-current="true"]')?.getAttribute("data-datum");
const selected = () => [...document.querySelectorAll("tr[data-selected]")].map((r) => r.getAttribute("data-datum"));

it("the row read in the chart is the row the table is on, and back", () => {
  render(<ParergonChart spec={spec} data={rows} />);
  fireEvent.keyDown(plot(), { key: "ArrowRight" });
  fireEvent.keyDown(plot(), { key: "ArrowRight" });
  fireEvent.blur(plot());
  fireEvent.click(screen.getByRole("button", { name: "Table" }));
  expect(current()).toBe("feb");
  // Arrow keys move through rows in the table too, and the chart picks up there.
  fireEvent.keyDown(screen.getByRole("region"), { key: "ArrowDown" });
  expect(current()).toBe("mar");
  fireEvent.click(screen.getByRole("button", { name: "Chart" }));
  expect(screen.getByRole("status").textContent).toContain("Mar");
});

it("a span picked in the table is the span to ask about in the chart", async () => {
  const onAsk = vi.fn();
  render(<ParergonChart spec={spec} data={rows} onAsk={onAsk} />);
  fireEvent.click(screen.getByRole("button", { name: "Table" }));
  fireEvent.click(screen.getByRole("rowheader", { name: "Feb" }));
  fireEvent.click(screen.getByRole("rowheader", { name: "Apr" }), { shiftKey: true });
  expect(selected()).toEqual(["feb", "mar", "apr"]);
  expect(screen.getByText("Feb to Apr")).toBeTruthy();
  expect((await axe.run(document.body, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } })).violations).toEqual([]);
  fireEvent.click(screen.getByRole("button", { name: "Chart" }));
  expect(document.querySelector(".prg-viz-band")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Ask about this span" }));
  expect(onAsk).toHaveBeenCalledOnce();
});

it("new data keeps picked rows by their ids, and lets go of rows that are gone", () => {
  const { rerender } = render(<ParergonChart spec={spec} data={rows} onAsk={() => {}} />);
  fireEvent.click(screen.getByRole("button", { name: "Table" }));
  fireEvent.click(screen.getByRole("rowheader", { name: "Mar" }));
  // Mar is still there, one row earlier: the reader is still on Mar, not on whatever took its place.
  rerender(<ParergonChart spec={spec} data={rows.filter((r) => r.id !== "jan")} onAsk={() => {}} />);
  expect(current()).toBe("mar");
  rerender(<ParergonChart spec={spec} data={rows.filter((r) => r.id !== "mar")} onAsk={() => {}} />);
  expect(current()).toBeUndefined();
});

it("without ids, picked rows stay only while the x values do", () => {
  const { datum: _, ...plain } = spec;
  const { rerender } = render(<ParergonChart spec={plain} data={rows} />);
  fireEvent.click(screen.getByRole("button", { name: "Table" }));
  fireEvent.click(screen.getByRole("rowheader", { name: "Feb" }));
  rerender(<ParergonChart spec={plain} data={rows.map((r) => ({ ...r, orders: (r.orders ?? 0) + 1 }))} />);
  expect(document.querySelector('tr[aria-current="true"] th')?.textContent).toBe("Feb");
  rerender(<ParergonChart spec={plain} data={rows.slice(1)} />);
  expect(document.querySelector('tr[aria-current="true"]')).toBeNull();
});

it("the new view fades in where the experience allows it, and not where it is quiet", () => {
  const animate = vi.fn(() => ({ finish() {}, onfinish: null, oncancel: null }) as unknown as Animation);
  HTMLElement.prototype.animate = animate as never;
  const { unmount } = render(
    <ParergonExperience profile="balanced">
      <ParergonChart spec={spec} data={rows} />
    </ParergonExperience>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Table" }));
  expect(document.querySelector(".prg-viz-view")?.getAttribute("data-view-transition")).toBe("crossfade");
  expect(animate).toHaveBeenCalledWith([{ opacity: 0 }, { opacity: 1 }], expect.objectContaining({ duration: 200 }));
  unmount();
  animate.mockClear();
  render(
    <ParergonExperience profile="quiet">
      <ParergonChart spec={spec} data={rows} />
    </ParergonExperience>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Table" }));
  expect(animate).not.toHaveBeenCalled();
});
