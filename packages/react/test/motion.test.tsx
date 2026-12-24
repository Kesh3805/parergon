import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createEngineStore, defaultCatalog, ParergonMessage, ParergonProvider, registryFromCatalog, type StreamEvent } from "../src/index.js";

const env = { v: 1, messageId: "m", streamId: "s" } as const;
const nodes = {
  root: { id: "root", type: "Stack", props: {}, children: ["kpi", "table"] },
  kpi: { id: "kpi", type: "Kpi", props: { label: "Total", unit: "USD", value: { path: "/total" } } },
  table: { id: "table", type: "Table", props: { caption: "Rows", rows: { path: "/rows" }, rowKey: "id", columns: [{ key: "id", label: "Id" }, { key: "v", label: "V" }] } },
};
const rows = [{ id: "a", v: 1 }, { id: "b", v: 2 }];

function open(motion?: "none") {
  const store = createEngineStore({ registry: registryFromCatalog(defaultCatalog) });
  let seq = 0;
  const send = (...events: object[]) => {
    expect(store.dispatch(events.map((e) => ({ ...env, seq: seq++, ...e }) as StreamEvent)).diagnostics).toEqual([]);
  };
  send({ type: "data.patch", ops: [{ op: "add", path: "", value: { total: 480, rows } }] }, { type: "surface.snapshot", surface: { id: "q", revision: 0, rootId: "root", nodes } });
  const { container, unmount } = render(<ParergonProvider {...(motion ? { motion } : {})}><ParergonMessage store={store} messageId="m" mode="planned" /></ParergonProvider>);
  const set = (path: string, value: unknown) => act(() => send({ type: "data.patch", ops: [{ op: "replace", path, value }] }));
  return { container, unmount, set, figure: () => container.querySelector<HTMLElement>(".prg-figure")! };
}
const columns = (el: HTMLElement) => [...el.querySelectorAll<HTMLElement>(".prg-roll i")].map((i) => [i.dataset["was"] ?? "=", i.dataset["to"]].join(">"));

describe("Motion after arrival", () => {
  let reduce = false;
  beforeEach(() => {
    reduce = false;
    vi.useFakeTimers();
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduce") && reduce, addEventListener() {}, removeEventListener() {} }));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("rolls only the digits that changed, and the text is the new value at once", () => {
    const { set, figure } = open();
    expect(columns(figure())).toEqual([]);
    set("/total", 1522);
    expect(figure().textContent).toBe("$1,522");
    // One digit more than "$480": digit by digit it would pass through figures nobody has. It changes whole.
    expect(columns(figure())).toEqual([">$1,522"]);
    expect(figure().querySelector(".prg-roll")!.getAttribute("aria-hidden")).toBe("true");
  });

  it("leaves the page as a fresh render would have it", () => {
    const { set, figure } = open();
    set("/total", 522);
    act(() => void vi.advanceTimersByTime(300));
    expect(figure().outerHTML).toBe('<span class="prg-figure" style="--prg-chars: 4;">$522</span>');
  });

  it("replaces values at once when they change faster than they can be read", () => {
    const { set, figure } = open();
    set("/total", 500);
    set("/total", 501);
    expect(figure().outerHTML).toBe('<span class="prg-figure" style="--prg-chars: 4;">$501</span>');
    act(() => void vi.advanceTimersByTime(300));
    set("/total", 502);
    expect(columns(figure())).toEqual(["=>$", "=>5", "=>0", "1>2"]);
  });

  it("does not move for a reader who prefers less, or when the host turned motion off", () => {
    reduce = true;
    const a = open();
    a.set("/total", 522);
    expect(columns(a.figure())).toEqual([]);
    a.unmount();
    reduce = false;
    const b = open("none");
    b.set("/total", 522);
    expect(columns(b.figure())).toEqual([]);
  });

  it("stops cleanly when the figure goes", () => {
    const { set, unmount } = open();
    set("/total", 522);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("marks the cell that changed, not its row, and nothing when the whole table is another one", () => {
    const marked: string[] = [];
    const had = Element.prototype.animate;
    Element.prototype.animate = function (this: Element, frames: unknown) {
      if (JSON.stringify(frames).includes("backgroundColor")) marked.push(this.textContent ?? "");
      return {} as Animation;
    } as typeof had;
    try {
      const { set } = open();
      set("/rows", [{ id: "a", v: 1 }, { id: "b", v: 7 }]);
      expect(marked).toEqual(["7"]);
      set("/rows", [{ id: "b", v: 7 }, { id: "a", v: 1 }]);
      expect(marked).toEqual(["7"]);
      set("/rows", [{ id: "b", v: 8 }, { id: "a", v: 9 }]);
      expect(marked).toEqual(["7", "8", "9"]);
      reduce = true;
      set("/rows", [{ id: "b", v: 8 }, { id: "a", v: 3 }]);
      expect(marked).toEqual(["7", "8", "9"]);
    } finally {
      Element.prototype.animate = had;
    }
  });

  it("moves rows that join, not rows that were there or that changed place", () => {
    const moved: string[] = [];
    const animate = vi.fn(function (this: HTMLElement, frames: object) {
      if (JSON.stringify(frames).includes("transform")) moved.push(this.textContent!);
    });
    Object.defineProperty(Element.prototype, "animate", { configurable: true, value: animate });
    try {
      const { set } = open();
      expect(moved).toEqual([]);
      set("/rows", [rows[1], rows[0]]);
      set("/rows", [{ id: "a", v: 9 }, rows[1]]);
      expect(moved).toEqual([]);
      set("/rows", [{ id: "c", v: 3 }, ...rows]);
      expect(moved).toEqual(["c3"]);
    } finally {
      delete (Element.prototype as { animate?: unknown }).animate;
    }
  });
});

describe("What a figure claims", () => {
  const kpi = (props: object, data: object) =>
    render(<ParergonMessage message={{ id: "m", parts: [{ type: "surface", id: "q", surface: { id: "q", revision: 0, rootId: "k", nodes: { k: { id: "k", type: "Kpi", props: { label: "Cost", value: { path: "/v" }, delta: { path: "/d" }, ...props } } } } }], data } as never} />).container.querySelector<HTMLElement>(".prg-kpi-delta");

  it("shows a change without judging it, unless the spec says which way is good", () => {
    expect(kpi({}, { v: 5, d: 2 })!.dataset).toMatchObject({ direction: "up" });
    expect(kpi({}, { v: 5, d: 2 })!.dataset["tone"]).toBeUndefined();
    expect(kpi({ goodWhen: "down" }, { v: 5, d: 2 })!.dataset["tone"]).toBe("bad");
    expect(kpi({ goodWhen: "down" }, { v: 5, d: -2 })!.dataset["tone"]).toBe("good");
    expect(kpi({ goodWhen: "up" }, { v: 5, d: 0 })!.dataset["tone"]).toBeUndefined();
  });
});

describe("Chart readings", () => {
  const chart = (type: string, data: object[], y = ["a"]) =>
    render(<ParergonMessage message={{ id: "m", parts: [{ type: "surface", id: "q", surface: { id: "q", revision: 0, rootId: "c", nodes: { c: { id: "c", type, props: { title: "T", x: "m", y, data: { path: "/r" } } } } } }], data: { r: data } } as never} />).container;

  it("says which point it reads, and follows the pointer", () => {
    const el = chart("LineChart", [{ m: "Jan", a: 1 }, { m: "Feb", a: 2 }]);
    const reading = () => el.querySelector(".prg-read")!.textContent;
    expect(reading()).toBe("2Feb");
    const svg = screen.getByRole("img");
    svg.getBoundingClientRect = () => ({ left: 0, width: 640 }) as DOMRect;
    fireEvent.pointerMove(svg, { clientX: 0 });
    expect(reading()).toBe("1Jan");
    fireEvent.mouseLeave(svg);
    expect(reading()).toBe("2Feb");
  });

  it("keeps the reading a finger asked for, which leaves the screen as soon as it has pointed", () => {
    const el = chart("LineChart", [{ m: "Jan", a: 1 }, { m: "Feb", a: 2 }]);
    const svg = screen.getByRole("img");
    svg.getBoundingClientRect = () => ({ left: 0, width: 640 }) as DOMRect;
    fireEvent.pointerDown(svg, { clientX: 0 });
    fireEvent.pointerLeave(svg, { pointerType: "touch" });
    expect(el.querySelector(".prg-read")!.textContent).toBe("1Jan");
    // Touching something else does this, as a mouse does on its way out.
    fireEvent.mouseLeave(svg);
    expect(el.querySelector(".prg-read")!.textContent).toBe("2Feb");
  });

  it("names a bare number when the spec does", () => {
    const el = render(<ParergonMessage message={{ id: "m", parts: [{ type: "surface", id: "q", surface: { id: "q", revision: 0, rootId: "c", nodes: { c: { id: "c", type: "LineChart", props: { title: "T", x: "y", xLabel: "Year", y: ["a"], data: { path: "/r" } } } } } }], data: { r: [{ y: 1, a: 1 }, { y: 2, a: 2 }] } } as never} />).container;
    expect(el.querySelector(".prg-read-at")!.textContent).toBe("Year 2");
  });

  it("does not call a missing last value the latest one", () => {
    expect(chart("LineChart", [{ m: "Jan", a: 1 }, { m: "Feb", a: 2 }, { m: "Mar", a: null }]).querySelector(".prg-read")!.textContent).toBe("No valueMar");
  });

  it("puts the values on a few bars, and keeps the scale for many", () => {
    const few = chart("BarChart", [{ m: "N", a: 1234 }, { m: "S", a: null }]);
    expect([...few.querySelectorAll(".prg-bar-label")].map((t) => t.textContent)).toEqual(["1,234", "No value"]);
    expect(few.querySelector(".prg-read")).toBeNull();
    const many = chart("BarChart", Array.from({ length: 12 }, (_, i) => ({ m: `M${i}`, a: i })));
    expect(many.querySelectorAll(".prg-bar-label")).toHaveLength(0);
    expect(many.querySelectorAll(".prg-gridline").length).toBeGreaterThan(2);
  });
});
