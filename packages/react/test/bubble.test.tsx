import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { inspectResult, ToolAnswer } from "../src/tool-answer/index.js";

import { RESULTS } from "./tool-results.js";

afterEach(cleanup);
it.each(RESULTS)("reads all there is in %s", (_, _card, result) => {
  render(<ToolAnswer result={result} />);
  expect(document.body.textContent).not.toMatch(/could not be read|Not known where/);
});
const rows = { regions: [{ region: "West", sales: 10 }, { region: "South", sales: 8 }] };
const flat = () => document.querySelector(".prg-tool-answer")!.hasAttribute("data-flat");

it("is flat when asked, and in cards when asked", () => {
  const { rerender } = render(<ToolAnswer result={rows} flat />);
  expect(flat()).toBe(true);
  rerender(<ToolAnswer result={rows} flat={false} />);
  expect(flat()).toBe(false);
});
it("keeps its cards on a page with no bubble round it", () => {
  render(<ToolAnswer result={rows} />);
  expect(flat()).toBe(false);
});
it("shows an error that came as data as one, once, over the rest", () => {
  render(<ToolAnswer result={{ error: "Unknown destination: uk", available: ["japan", "germany"] }} />);
  expect(screen.getAllByText("Unknown destination: uk")).toHaveLength(1);
  expect(inspectResult({ error: "Unknown destination: uk", available: ["japan"] }).draws[0]).toBe("Callout");
});
it("draws an error with nothing beside it", () => {
  render(<ToolAnswer result={{ error: { message: "Quota used up" } }} fallback="nothing" />);
  expect(screen.getByText("Quota used up")).toBeTruthy();
  expect(screen.queryByText("nothing")).toBeNull();
});
it("takes no notice of an empty error, nor of a status that was asked for", () => {
  expect(inspectResult({ error: null, status: "failed", job: "nightly" }).error).toBeUndefined();
});
