/** Charts in React: one shell, two painters, readable without the picture. */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, expect, it } from "vitest";
import { ParergonChart, VizGroup, useVizHighlight, type ChartSpec } from "../src/viz/index.js";

afterEach(cleanup);
const spec: ChartSpec = {
  id: "rev",
  title: "Revenue and plan",
  mark: "line",
  x: { key: "month", label: "Month", semantic: "time" },
  series: [
    { id: "actual", key: "revenue", label: "Revenue", semantic: "money", unit: "USD" },
    { id: "plan", key: "plan", label: "Plan", semantic: "money", unit: "USD" },
  ],
};
const rows = ["2026-01", "2026-02", "2026-03"].map((month, i) => ({ month, revenue: [412000, 398000, 455000][i], plan: 400000 }));
const clean = async () => expect((await axe.run(document.body, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } })).violations).toEqual([]);

it("draws with SVG, reads row by row from the keys, and has a table with every value", async () => {
  render(<ParergonChart spec={spec} data={rows} />);
  expect(document.querySelector(".prg-viz-svg path")).toBeTruthy();
  const plot = screen.getByRole("group", { name: /Revenue and plan\. Arrow keys/ });
  plot.focus();
  fireEvent.keyDown(plot, { key: "ArrowRight" });
  expect(screen.getByRole("status").textContent).toContain("$412,000");
  fireEvent.keyDown(plot, { key: "End" });
  expect(screen.getByRole("status").textContent).toContain("$455,000");
  await clean();
  await userEvent.click(screen.getByRole("button", { name: "Table" }));
  expect(screen.getAllByRole("row")).toHaveLength(4);
  expect(screen.getByRole("cell", { name: "$398,000" })).toBeTruthy();
  await clean();
});

it("says why a chart cannot be drawn instead of drawing a wrong one", () => {
  const two = { ...spec, series: [spec.series[0]!, { id: "n", key: "n", label: "Orders", semantic: "count" as const }] };
  render(<ParergonChart spec={two} data={rows} />);
  expect(screen.getByRole("note").textContent).toContain("different units");
});

it("uses Canvas for a long line and says it was thinned", () => {
  const long = Array.from({ length: 3000 }, (_, i) => ({ month: i, revenue: i, plan: i }));
  render(<ParergonChart spec={{ ...spec, x: { key: "month", label: "Step", semantic: "count" } }} data={long} options={{ maxPoints: 1000 }} />);
  expect(document.querySelector("canvas.prg-viz-canvas")).toBeTruthy();
  expect(screen.getByText(/drawn from 1,000 of 3,000 points/)).toBeTruthy();
});

function Phrase() {
  return (
    <span tabIndex={0} {...useVizHighlight(["plan"])}>
      the plan
    </span>
  );
}

it("highlights a series by id across a group, from the prose as well as the legend", () => {
  render(
    <VizGroup>
      <Phrase />
      <ParergonChart spec={spec} data={rows} />
    </VizGroup>,
  );
  act(() => screen.getByText("the plan").focus());
  expect(document.querySelector('g[data-series="actual"]')!.getAttribute("opacity")).toBe("0.25");
  expect(document.querySelector('g[data-series="plan"]')!.getAttribute("opacity")).toBe("1");
  expect(screen.getByRole("button", { name: "Plan" }).getAttribute("aria-pressed")).toBe("true");
});
