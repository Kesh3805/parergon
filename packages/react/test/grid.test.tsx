/** The workspace in React: a grid that shows a window of a large table, and Brush-to-Ask. */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, expect, it, vi } from "vitest";
import { ParergonGrid, type AskContext, type FieldSpec } from "../src/grid/index.js";
import { ParergonChart, type ChartSpec } from "../src/viz/index.js";

afterEach(cleanup);
const fields: FieldSpec[] = [
  { key: "store", label: "Store", semantic: "category" },
  { key: "revenue", label: "Revenue", semantic: "money", unit: "USD" },
  { key: "margin", label: "Margin", semantic: "percent" },
];
const many = Array.from({ length: 50_000 }, (_, i) => ({ store: `Store ${i + 1}`, revenue: (i * 37) % 9000, margin: (i % 40) + 0.5 }));
const clean = async () => expect((await axe.run(document.body, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } })).violations).toEqual([]);

it("puts only a window of fifty thousand rows in the page, and says how many there are", async () => {
  render(<ParergonGrid id="stores" title="Stores" fields={fields} data={many} height={360} />);
  expect(screen.getByRole("grid").getAttribute("aria-rowcount")).toBe("50001");
  expect(screen.getAllByRole("row").length).toBeLessThan(30);
  expect(screen.getByText("50,000 rows")).toBeTruthy();
  await clean();
});

it("sorts from the header, says so, and moves by keys", async () => {
  render(<ParergonGrid id="stores" title="Stores" fields={fields} data={many.slice(0, 20)} />);
  await userEvent.click(screen.getByRole("button", { name: "Revenue" }));
  const header = screen.getByRole("columnheader", { name: "Revenue" });
  expect(header.getAttribute("aria-sort")).toBe("descending");
  const cells = () => screen.getAllByRole("gridcell");
  expect(cells()[1]!.textContent).toBe("$703");
  const first = cells()[0]!;
  first.focus();
  fireEvent.keyDown(first, { key: "ArrowRight" });
  fireEvent.keyDown(first, { key: "ArrowDown" });
  expect(cells().find((c) => c.tabIndex === 0)!.getAttribute("data-cell")).toBe("1:1");
});

it("selects rows with Shift, totals what adds up, and asks without figures by default", async () => {
  const onAsk = vi.fn<(a: AskContext) => void>();
  render(<ParergonGrid id="stores" title="Stores" fields={fields} data={many.slice(0, 5)} onAsk={onAsk} />);
  const cells = screen.getAllByRole("gridcell");
  await userEvent.click(cells[0]!);
  fireEvent.keyDown(cells[0]!, { key: "ArrowDown", shiftKey: true });
  fireEvent.keyDown(cells[0]!, { key: "ArrowDown", shiftKey: true });
  expect(screen.getAllByRole("row", { selected: true })).toHaveLength(3);
  // Revenue adds up; a margin is averaged, never summed.
  expect(screen.getByText("Revenue, total $111")).toBeTruthy();
  expect(screen.getByText("Margin, average 1.5%")).toBeTruthy();
  await userEvent.click(screen.getByRole("button", { name: "Ask about these rows" }));
  const ask = onAsk.mock.calls[0]![0];
  expect(ask.draft).toBe("What explains Revenue and Margin over 3 rows, from Store 1 to Store 3?");
  expect(ask.context).not.toContain("$111");
  await clean();
});

it("refuses a table whose figures are not numbers", () => {
  render(<ParergonGrid id="t" title="Stores" fields={fields} data={[{ store: "A", revenue: "12,000", margin: 1 }]} />);
  expect(screen.getByRole("note").textContent).toContain("Revenue that is not a number");
});

const spec: ChartSpec = { id: "rev", title: "Revenue", mark: "line", x: { key: "month", label: "Month", semantic: "time" }, series: [{ id: "actual", key: "revenue", label: "Revenue", semantic: "money", unit: "USD" }] };
const months = ["2026-01", "2026-02", "2026-03", "2026-04"].map((month, i) => ({ month, revenue: [400, 420, 410, 470][i] }));

it("brushes a span on a chart with Shift and the arrows, and asks about it", async () => {
  const onAsk = vi.fn<(a: AskContext) => void>();
  render(<ParergonChart spec={spec} data={months} onAsk={onAsk} includeFigures />);
  const plot = screen.getByRole("group", { name: /Shift with an arrow selects a span/ });
  plot.focus();
  fireEvent.keyDown(plot, { key: "ArrowRight" });
  fireEvent.keyDown(plot, { key: "ArrowRight", shiftKey: true });
  fireEvent.keyDown(plot, { key: "ArrowRight", shiftKey: true });
  expect(screen.getByText("January 2026 to March 2026")).toBeTruthy();
  await userEvent.click(screen.getByRole("button", { name: "Ask about this span" }));
  expect(onAsk.mock.calls[0]![0].context).toContain("Revenue: $400 to $410");
  await userEvent.click(screen.getByRole("button", { name: "Clear" }));
  expect(screen.queryByRole("button", { name: "Ask about this span" })).toBeNull();
});
