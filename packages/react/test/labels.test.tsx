import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ParergonMessage } from "../src/index.js";

const message = (props: Record<string, unknown>) => ({
  id: "m",
  status: "complete" as const,
  parts: [{ type: "surface" as const, id: "s", surface: { id: "s", revision: 0, rootId: "c", nodes: { c: { id: "c", type: "LineChart", props: { title: "Balance", x: "year", y: ["compound", "simple"], data: { path: "/rows" }, ...props } } } } }],
});
const data = { rows: [{ year: 0, compound: 1000, simple: 1000 }, { year: 1, compound: 1050, simple: 1050 }, { year: 2, compound: 1103, simple: 1100 }] };

describe("chart series labels", () => {
  it("names series in the legend, the summary and the data table", () => {
    const { container } = render(<ParergonMessage mode="planned" data={data} message={message({ labels: ["With compounding", "Simple interest"], xLabel: "Year" })} />);
    const legend = screen.getByRole("list", { name: "Legend" });
    expect(within(legend).getByText("With compounding")).toBeTruthy();
    expect(within(legend).getByText("Simple interest")).toBeTruthy();
    const headers = [...container.querySelectorAll("thead th")].map((th) => th.textContent);
    expect(headers).toEqual(["Year", "With compounding", "Simple interest"]);
    expect(container.querySelector("svg[role=img]")!.getAttribute("aria-label")).toContain("With compounding from");
  });

  it("falls back to field names without labels", () => {
    const { container } = render(<ParergonMessage mode="planned" data={data} message={message({})} />);
    expect([...container.querySelectorAll("thead th")].map((th) => th.textContent)).toEqual(["year", "compound", "simple"]);
  });
});
