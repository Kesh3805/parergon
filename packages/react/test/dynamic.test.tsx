import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ParergonMessage, ParergonProvider } from "../src/index.js";

type Nodes = Record<string, { type: string; props: object; children?: string[] }>;
function show(nodes: Nodes, data: object = {}) {
  const message = { id: "m", status: "complete", parts: [{ type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: "root", nodes: Object.fromEntries(Object.entries(nodes).map(([id, n]) => [id, { id, ...n }])) } }] };
  return render(<ParergonProvider><ParergonMessage message={message as never} data={data as never} mode="planned" /></ParergonProvider>).container;
}
const sum = { type: "Kpi", props: { label: "Sum", value: { path: "/rows", pipe: [{ filter: { field: "n", eq: { state: "n" } } }, { sum: "v" }] } } };
const rows = Array.from({ length: 21 }, (_, n) => ({ n, v: n * 10 }));

const motion = (reduce: boolean) => vi.stubGlobal("matchMedia", (q: string) => ({ matches: reduce && q.includes("reduce"), addEventListener() {}, removeEventListener() {} }));
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Slider", () => {
  const slider = { type: "Slider", props: { label: "N", stateKey: "n", min: 0, max: 20, step: 5, defaultValue: 10 } };
  const nodes: Nodes = { root: { type: "Stack", props: {}, children: ["a", "b"] }, a: slider, b: sum };

  it("follows the finger between steps, reports only steps, and rests on one", () => {
    motion(true);
    const c = show(nodes, { rows });
    const input = screen.getByLabelText<HTMLInputElement>("N");
    const figure = () => c.querySelector(".prg-kpi-value")!.textContent;
    fireEvent.pointerDown(input);
    expect(input.step).toBe("any");
    fireEvent.change(input, { target: { value: "11.2" } });
    expect([input.value, figure(), input.getAttribute("aria-valuetext")]).toEqual(["11.2", "100", "10"]);
    fireEvent.change(input, { target: { value: "13.9" } });
    expect([input.value, figure(), input.getAttribute("aria-valuetext")]).toEqual(["13.9", "150", "15"]);
    fireEvent.pointerUp(window);
    expect([input.value, input.step, figure()]).toEqual(["15", "5", "150"]);
  });

  it("glides to a step it is given, and shows no figure in between", () => {
    motion(false);
    vi.useFakeTimers();
    const c = show(nodes, { rows });
    const input = screen.getByLabelText<HTMLInputElement>("N");
    fireEvent.change(input, { target: { value: "20" } });
    expect(c.querySelector(".prg-kpi-value .prg-figure")!.firstChild!.textContent).toBe("200");
    act(() => void vi.advanceTimersByTime(64));
    expect(Number(input.value)).toBeGreaterThan(10);
    expect(Number(input.value)).toBeLessThan(20);
    act(() => void vi.advanceTimersByTime(400));
    expect([input.value, input.step]).toEqual(["20", "5"]);
  });

  it("never reports a value past the last whole step", () => {
    const c = show({ ...nodes, a: { ...slider, props: { ...slider.props, max: 18 } } }, { rows });
    const input = screen.getByLabelText<HTMLInputElement>("N");
    fireEvent.pointerDown(input);
    fireEvent.change(input, { target: { value: "18" } });
    expect(c.querySelector(".prg-kpi-value")!.textContent).toBe("150");
  });
});

it("Segmented, Switch and Stepper write state that other nodes read", () => {
  const c = show({
    root: { type: "Stack", props: {}, children: ["seg", "step", "sw", "sum"] },
    seg: { type: "Segmented", props: { label: "Pick", stateKey: "n", options: [1, { label: "Two", value: 2 }], defaultValue: 1 } },
    step: { type: "Stepper", props: { label: "Count", stateKey: "n", min: 1, max: 3 } },
    sw: { type: "Switch", props: { label: "On", stateKey: "on" } },
    sum,
  }, { rows });
  const figure = () => c.querySelector(".prg-kpi-value")!.textContent;
  expect(within(screen.getByRole("radiogroup", { name: "Pick" })).getAllByRole("radio")).toHaveLength(2);
  fireEvent.click(screen.getByRole("radio", { name: "Two" }));
  expect(figure()).toBe("20");
  fireEvent.click(screen.getByRole("button", { name: "Increase Count" }));
  expect(figure()).toBe("30");
  fireEvent.click(screen.getByRole("button", { name: "Increase Count" }));
  expect(figure()).toBe("30");
  fireEvent.click(screen.getByRole("switch", { name: "On" }));
  expect(screen.getByRole<HTMLInputElement>("switch", { name: "On" }).checked).toBe(true);
});

it("A Stepper that starts outside its range comes back to the edge, and large numbers keep every digit", () => {
  const big = 1234567890123;
  show({
    root: { type: "Stack", props: {}, children: ["a", "b"] },
    a: { type: "Stepper", props: { label: "A", stateKey: "a", min: 0, max: 3, defaultValue: 10 } },
    b: { type: "Stepper", props: { label: "B", stateKey: "b", min: 0, max: big * 2, defaultValue: big } },
  });
  const read = (label: string) => screen.getByRole("group", { name: label }).querySelector(".prg-figure")!.firstChild!.textContent;
  expect(screen.getByRole("button", { name: "Increase A" }).getAttribute("aria-disabled")).toBe("true");
  fireEvent.click(screen.getByRole("button", { name: "Decrease A" }));
  expect(read("A")).toBe("3");
  fireEvent.click(screen.getByRole("button", { name: "Increase B" }));
  expect(read("B")).toBe("1,234,567,890,124");
});

it("One bad option never takes the others with it", () => {
  const c = show({
    root: { type: "Stack", props: {}, children: ["a", "b"] },
    a: { type: "Segmented", props: { label: "A", stateKey: "a", options: [null, { label: {}, value: "x" }, { label: "No value" }, "y"] } },
    b: { type: "Choices", props: { label: "B", stateKey: "b", valueKey: "id", amountKey: "v", options: { path: "/o" } } },
  }, { o: [{ id: "p", v: null }, { v: 2 }] });
  expect([...c.querySelectorAll(".prg-segmented label")].map((l) => l.textContent)).toEqual(["x", "y"]);
  expect([...c.querySelectorAll(".prg-choice")].map((l) => l.textContent)).toEqual(["pNo value"]);
  expect(c.querySelector("input:checked")).toBeNull();
});

it("Choices shows the host's figures and refuses typed ones", () => {
  const choices = (options: unknown) => ({ root: { type: "Choices", props: { label: "Plan", stateKey: "p", valueKey: "id", amountKey: "price", unit: "USD", options, defaultValue: "b" } } });
  const c = show(choices({ path: "/plans" }), { plans: [{ id: "a", price: 8 }, { id: "b", price: 14 }] });
  expect(screen.getByRole<HTMLInputElement>("radio", { name: /b.*\$14/ }).checked).toBe(true);
  expect(c.querySelectorAll(".prg-choice")).toHaveLength(2);
  expect(show(choices([{ id: "a", price: 1 }])).querySelector(".prg-choice")).toBeNull();
});

it("Ranking sorts by value, keeps missing values last and says so", () => {
  const c = show({ root: { type: "Ranking", props: { title: "R", label: "k", value: "v", change: "d", changeUnit: "%", data: { path: "/r" } } } }, { r: [{ k: "x", v: 1, d: -2 }, { k: "y" }, { k: "z", v: 3 }] });
  expect([...c.querySelectorAll("li")].map((li) => li.textContent)).toEqual(["z3", "xdown 2%1", "yNo value"]);
});

it("A long Ranking is a sorted table that keeps each column's unit", () => {
  const c = show({ root: { type: "Ranking", props: { title: "R", label: "n", value: "v", unit: "USD", change: "n", changeUnit: "%", data: { path: "/rows" } } } }, { rows });
  expect(c.querySelector("tbody tr")!.textContent).toBe("20$20020%");
});

it("A Gauge measures only against a figure it was given", () => {
  const c = show({ root: { type: "Gauge", props: { label: "G", value: { path: "/v" }, max: { path: "/m" } } } }, { v: 5, m: 0 });
  expect(c.textContent).not.toContain("of");
  expect(c.querySelector("[data-empty]")).not.toBeNull();
});

it("Gauge and Steps state what they show in words", () => {
  const c = show({
    root: { type: "Stack", props: {}, children: ["g", "e", "s"] },
    g: { type: "Gauge", props: { label: "Ready", unit: "%", value: { path: "/v" } } },
    e: { type: "Gauge", props: { label: "Unknown", value: { path: "/none" } } },
    s: { type: "Steps", props: { items: { path: "/s" }, labelKey: "n", statusKey: "s" } },
  }, { v: 40, s: [{ n: "A", s: "done" }, { n: "B", s: "active" }, { n: "C", s: "constructor" }, { n: "D", s: "todo" }, { n: "E" }] });
  expect(screen.getByRole("group", { name: "Ready" }).textContent).toContain("40%");
  expect(screen.getByRole("group", { name: "Unknown" }).textContent).toContain("Not available");
  expect([...c.querySelectorAll("li")].map((li) => li.textContent)).toEqual(["A (done)", "B (in progress)", "C (constructor)", "D (not started)", "E"]);
  expect(c.querySelector('[aria-current="step"]')!.textContent).toContain("B");
});

it("numbered positions are marked at round numbers", () => {
  const c = show({ root: { type: "LineChart", props: { title: "T", x: "n", y: ["v"], data: { path: "/rows" } } } }, { rows });
  expect([...c.querySelectorAll(".prg-axes > text")].map((t) => t.textContent)).toEqual(["0", "5", "10", "15", "20"]);
});

it("positions that are hardly ever round still get labels", () => {
  const odd = Array.from({ length: 8 }, (_, i) => ({ n: 2001 + i * 2, v: i }));
  const c = show({ root: { type: "LineChart", props: { title: "T", x: "n", y: ["v"], data: { path: "/odd" } } } }, { odd });
  expect([...c.querySelectorAll(".prg-axes > text")].at(-1)!.textContent).toBe("2015");
});
