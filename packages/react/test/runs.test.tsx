/** Runs in React: held places at their final size, the work while it runs, one line when it is done. */
import { act, cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import axe from "axe-core";
import { afterEach, expect, it, vi } from "vitest";
import { defaultCatalog, ParergonProvider, registryFromCatalog } from "../src/index.js";
import { compileArtifact, createRunStore, ParergonRun, useRun, type RunStore } from "../src/runs/index.js";

afterEach(cleanup);
const config = { registry: registryFromCatalog(defaultCatalog) };
const e = (seq: number, type: string, body: Record<string, unknown> = {}) => ({ v: 1, runId: "r", seq, type, ...body });
const total = compileArtifact("total", { kind: "metric", label: "Revenue", path: "/total", unit: "USD" });
const TEXT = "Revenue came in above plan. [[artifact:total]] The chart is below.";

function Live({ store, text = TEXT }: { store: RunStore; text?: string | undefined }) {
  return <ParergonRun run={useRun(store)} text={text} />;
}
const app = (store: RunStore, text?: string) =>
  render(
    <ParergonProvider registry={defaultCatalog}>
      <Live store={store} text={text} />
    </ParergonProvider>,
  );
const clean = async () => expect((await axe.run(document.body, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } })).violations).toEqual([]);

it("holds each place at the size it will have, then draws the artifact where the prose put it", async () => {
  // React says so when a place that fills in calls its hooks in another order.
  const errors = vi.spyOn(console, "error");
  const store = createRunStore(config);
  app(store);
  act(() => {
    store.push(e(0, "run.start"));
    store.push(e(1, "artifact.reserved", { artifactId: "total", kind: "figure", title: "Revenue", layout: { minHeight: 120 } }));
    store.push(e(2, "artifact.reserved", { artifactId: "trend", kind: "chart", layout: { minHeight: 280, aspectRatio: 1.6 } }));
    store.push(e(3, "step.attempt", { stepId: "q", attempt: 1, label: "Read revenue", status: "running" }));
  });
  const held = document.querySelector<HTMLElement>('[data-state="reserved"]')!;
  expect(held.style.minHeight).toBe("120px");
  expect(held.getAttribute("aria-busy")).toBe("true");
  expect(screen.getByText("Getting Revenue")).toBeTruthy();
  expect(screen.getByRole("status", { name: "Working" }).textContent).toContain("Read revenue");
  // The place for the figure stands between the two sentences, as the prose has it.
  const order = [...document.querySelectorAll(".prg-run > *")].map((n) => n.className);
  expect(order.slice(1, 4)).toEqual(["prg-message", "prg-run-place", "prg-message"].map((c) => expect.stringContaining(c)) as never);
  await clean();

  act(() => {
    store.push(e(4, "step.attempt", { stepId: "q", attempt: 1, status: "failed" }));
    store.push(e(5, "step.attempt", { stepId: "q", attempt: 2, status: "done", meta: { durationMs: 1200, source: "Finance warehouse" } }));
    store.push(e(6, "artifact.hydrated", { artifactId: "total", revision: 1, surface: total, data: { total: 2747000 }, lineage: { source: "Finance warehouse", asOf: "2026-06-30", rowCount: 6 } }));
    store.push(e(7, "run.end", { status: "complete" }));
  });
  expect(errors).not.toHaveBeenCalled();
  errors.mockRestore();
  const drawn = document.querySelector<HTMLElement>('[data-state="hydrated"]')!;
  expect(drawn.textContent).toContain("$2,747,000");
  expect(drawn.style.minHeight).toBe("120px");
  expect(drawn.querySelector("figcaption")!.textContent).toBe("Finance warehouse, as of 30 Jun 2026, 6 rows");
  // A place that never got its data says so, and the work folds into one line that keeps the retry.
  expect(screen.getByRole("note").textContent).toBe("The chart never arrived.");
  expect(screen.queryByRole("status", { name: "Working" })).toBeNull();
  const line = document.querySelector(".prg-run-sum > summary")!;
  expect(line.textContent).toBe("1 source, 6 rows, 1.2 sOne step worked on a second try");
  await userEvent.click(line);
  expect(document.querySelector(".prg-run-step")!.textContent).toContain("Done on a later try");
  await clean();
});

it("never draws an artifact whose figure the plan typed itself", () => {
  const store = createRunStore(config);
  app(store);
  const typed = { ...total, nodes: { root: { ...total.nodes.root!, props: { label: "Revenue", value: 9000000 } } } };
  act(() => {
    store.push(e(0, "run.start"));
    store.push(e(1, "artifact.hydrated", { artifactId: "total", revision: 1, surface: typed, data: {} }));
  });
  expect(document.body.textContent).not.toContain("9,000,000");
  expect(screen.getByRole("note").textContent).toBe("The part could not be shown.");
});

it("holds back a half-written anchor, and leaves out an anchor to nothing", () => {
  const store = createRunStore(config);
  act(() => void store.push(e(0, "run.start")));
  app(store, "Revenue rose. [[artifact:nowhere]] Then [[artif");
  // Spacing between the parts depends on whether Markdown has loaded yet; the words do not.
  const text = document.body.textContent!.replace(/\s+/g, " ").trim();
  expect(text).toMatch(/^Revenue rose\. ?Then$/);
});

it("says when an answer did not finish, and keeps what arrived", () => {
  const store = createRunStore(config);
  app(store, "Revenue rose.");
  act(() => {
    store.push(e(0, "run.start"));
    store.push(e(1, "run.end", { status: "incomplete" }));
  });
  expect(screen.getByRole("note").textContent).toBe("This answer did not finish. What arrived is shown.");
  expect(document.body.textContent).toContain("Revenue rose.");
});
