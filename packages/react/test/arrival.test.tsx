import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createEngineStore, defaultCatalog, ParergonMessage, ParergonProvider, registryFromCatalog, type StreamEvent } from "../src/index.js";
import { Markdown } from "../src/markdown/index.js";

const env = { v: 1, messageId: "m", streamId: "s" } as const;
const opening: StreamEvent[] = [
  { ...env, seq: 0, type: "text.delta", partId: "t", delta: "Revenue grew." },
  { ...env, seq: 1, type: "data.patch", ops: [{ op: "add", path: "", value: { total: 5, rows: [{ m: "Jan", v: 1 }, { m: "Feb", v: 2 }] } }] },
  {
    ...env, seq: 2, type: "surface.snapshot",
    surface: {
      id: "q", revision: 0, rootId: "root",
      nodes: {
        root: { id: "root", type: "Stack", props: {}, children: ["card", "chart"] },
        card: { id: "card", type: "Card", props: { title: "Total" }, children: ["kpi"] },
        kpi: { id: "kpi", type: "Kpi", props: { label: "Total", value: { path: "/total" } } },
        chart: { id: "chart", type: "LineChart", props: { title: "Trend", x: "m", y: ["v"], data: { path: "/rows" } } },
      },
    },
  } as StreamEvent,
];
const append: StreamEvent = {
  ...env, seq: 3, type: "surface.patch", surfaceId: "q", baseRevision: 0,
  ops: [
    { op: "upsert", node: { id: "late", type: "Kpi", props: { label: "Late", value: { path: "/total" } } } },
    { op: "upsert", node: { id: "root", type: "Stack", props: {}, children: ["card", "chart", "late"] } },
  ],
};

const registry = registryFromCatalog(defaultCatalog);
const open = (events: readonly StreamEvent[] = []) => {
  const store = createEngineStore({ registry });
  expect(store.dispatch(events).diagnostics).toEqual([]);
  return store;
};
const show = (store: ReturnType<typeof open>, motion?: "none") =>
  render(<ParergonProvider markdown={Markdown} {...(motion ? { motion } : {})}><ParergonMessage store={store} messageId="m" mode="planned" /></ParergonProvider>).container;
const arrived = (el: HTMLElement) => [...el.querySelectorAll<HTMLElement>("[data-prg-arrive]")].map((n) => `${n.dataset["prgNode"]}@${n.style.getPropertyValue("--prg-step")}`);

describe("Arrival motion", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("brings streamed blocks in one after another, a card and its contents as one piece", () => {
    const store = open();
    const el = show(store);
    act(() => void store.dispatch(opening));
    expect(arrived(el)).toEqual(["card@0", "chart@1"]);
  });

  it("marks only what is new, and clears marks once they have played", () => {
    const store = open();
    const el = show(store);
    act(() => void store.dispatch(opening));
    act(() => void vi.advanceTimersByTime(2000));
    expect(arrived(el)).toEqual([]);
    expect(el.innerHTML).not.toContain("--prg-step");
    act(() => {
      const result = store.dispatch([append]);
      expect(result.diagnostics).toEqual([]);
    });
    expect(arrived(el)).toEqual(["late@0"]);
  });

  it("leaves what was already there alone", () => {
    expect(arrived(show(open(opening)))).toEqual([]);
    const { container } = render(<ParergonMessage message={{ id: "m", parts: [{ type: "surface", id: "q", surface: (opening[2] as never as { surface: never }).surface }], data: { total: 5, rows: [] } } as never} />);
    expect(arrived(container)).toEqual([]);
  });

  it('motion="none" turns it off', () => {
    const store = open();
    const el = show(store, "none");
    act(() => void store.dispatch(opening));
    expect(el.querySelector(".prg-kpi")).not.toBeNull();
    expect(arrived(el)).toEqual([]);
  });
});
