/** Tabs, Accordion, Ranking, Gauge and Steps. */
import { button, message, read, reads, show, violations } from "./helpers";

afterEach(() => document.body.replaceChildren());

const text = (t: string) => ({ type: "Text", props: { text: t } });

describe("Tabs", () => {
  const nodes = (props: object = {}) => ({ root: { type: "Tabs", props: { labels: ["One", "Two", "Three"], ...props }, children: ["a", "b", "c"] }, a: text("Panel one"), b: text("Panel two"), c: text("Panel three") });
  const tabs = (el: Element) => [...el.querySelectorAll<HTMLButtonElement>("[role=tab]")];
  const open = (el: Element) => reads(el, "[role=tabpanel]:not([hidden])");
  const press = (key: string) => document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));

  it("follow the WAI-ARIA keyboard pattern, with or without a state key", async () => {
    for (const props of [{}, { stateKey: "tab" }]) {
      const { el, settle } = await show({ message: message(nodes(props)) });
      expect(open(el)).toEqual(["Panel one"]);
      expect(tabs(el).map((t) => t.tabIndex)).toEqual([0, -1, -1]);
      tabs(el)[0]!.focus();
      for (const [key, name, panel] of [["ArrowRight", "Two", "Panel two"], ["End", "Three", "Panel three"], ["ArrowRight", "One", "Panel one"], ["ArrowLeft", "Three", "Panel three"], ["Home", "One", "Panel one"]] as const) {
        press(key);
        await settle();
        expect([read(document.activeElement), open(el)]).toEqual([name, [panel]]);
      }
      tabs(el)[1]!.click();
      await settle();
      expect(tabs(el).map((t) => t.getAttribute("aria-selected"))).toEqual(["false", "true", "false"]);
      expect(await violations(el)).toEqual([]);
      el.remove();
    }
  });

  it("a fractional or impossible default still shows a panel, and there is a tab only for a panel", async () => {
    for (const [defaultValue, panel] of [[0.5, "Panel one"], [9, "Panel three"], [-1, "Panel one"]] as const) {
      expect(open((await show({ message: message(nodes({ defaultValue })) })).el)).toEqual([panel]);
    }
    expect(tabs((await show({ message: message(nodes({ labels: ["One"] })) })).el)).toHaveLength(1);
  });
});

it("Accordion is a native disclosure", async () => {
  const { el } = await show({ message: message({ root: { type: "Stack", children: ["a", "b"] }, a: { type: "Accordion", props: { title: "More" }, children: ["t"] }, b: { type: "Accordion", props: { title: "Open", open: true } }, t: text("Inside") }) });
  const [a, b] = [...el.querySelectorAll("details")] as [HTMLDetailsElement, HTMLDetailsElement];
  expect([a.open, b.open, read(a.querySelector("summary")), read(a.querySelector(".prg-accordion-body"))]).toEqual([false, true, "More", "Inside"]);
});

describe("Ranking", () => {
  const rank = (props: object = {}) => ({ type: "Ranking", props: { title: "R", label: "k", value: "v", change: "d", changeUnit: "%", data: { path: "/r" }, ...props } });

  it("sorts by value, keeps missing values last and says so", async () => {
    const { el } = await show({ message: message({ a: rank() }), data: { r: [{ k: "x", v: 1, d: -2 }, { k: "y" }, { k: "z", v: 3 }] } });
    expect([...el.querySelectorAll("li")].map((li) => li.textContent)).toEqual(["z3", "xdown 2%1", "yNo value"]);
  });

  it("a long one is a sorted table that keeps each column's unit", async () => {
    const rows = Array.from({ length: 21 }, (_, n) => ({ n, v: n * 10 }));
    const { el } = await show({ message: message({ a: rank({ label: "n", unit: "USD", change: "n" }) }), data: { r: rows } });
    expect(read(el.querySelector("tbody tr"))).toBe("20$20020%");
  });

  it("picks a row that a chart with the same key marks, and lets it go", async () => {
    const { el, settle } = await show({
      message: message({ root: { type: "Stack", children: ["a", "b"] }, a: rank({ selectKey: "sel" }), b: { type: "BarChart", props: { title: "B", x: "k", y: ["v"], data: { path: "/r" }, selectKey: "sel" } } }),
      data: { r: [{ k: "x", v: 1 }, { k: "z", v: 3 }] },
    });
    button(el, "z").click();
    await settle();
    expect(button(el, "z").getAttribute("aria-pressed")).toBe("true");
    expect(reads(el, "li[data-picked] .prg-ranking-name")).toEqual(["z"]);
    expect([...el.querySelectorAll("rect.prg-bar")].map((r) => r.hasAttribute("data-picked"))).toEqual([false, true]);
    button(el, "z").click();
    await settle();
    expect(el.querySelector("[data-picked], [data-picking]")).toBeNull();
  });

  it("a row keeps its element when the order changes", async () => {
    const { f, el, settle } = await show({ message: message({ a: rank() }), data: { r: [{ k: "x", v: 1 }, { k: "z", v: 3 }] } });
    const z = el.querySelector("li")!;
    f.componentRef.setInput("data", { r: [{ k: "x", v: 9 }, { k: "z", v: 3 }] });
    await settle();
    expect(reads(el, ".prg-ranking-name")).toEqual(["x", "z"]);
    expect(el.querySelectorAll("li")[1]).toBe(z);
  });
});

it("a Gauge measures only against a figure it was given", async () => {
  const gauge = (props: object) => ({ a: { type: "Gauge", props: { label: "G", value: { path: "/v" }, ...props } } });
  const data = { v: 5, m: 0, full: 20 };
  const none = await show({ message: message(gauge({ max: { path: "/m" } })), data });
  expect(read(none.el)).toBe("5G");
  expect(none.el.querySelector("[data-empty]")).not.toBeNull();
  const some = await show({ message: message(gauge({ max: { path: "/full" }, unit: "kg" })), data });
  expect(read(some.el.querySelector(".prg-gauge-max"))).toBe("of 20 kg");
  expect(some.el.querySelectorAll<SVGPathElement>(".prg-gauge-dial path")[1]!.getAttribute("style")).toContain("75");
});

it("Gauge and Steps state what they show in words", async () => {
  const { el } = await show({
    message: message({ root: { type: "Stack", children: ["g", "e", "s"] }, g: { type: "Gauge", props: { label: "Ready", unit: "%", value: { path: "/v" } } }, e: { type: "Gauge", props: { label: "Unknown", value: { path: "/none" } } }, s: { type: "Steps", props: { title: "Launch", items: { path: "/s" }, labelKey: "n", statusKey: "s" } } }),
    data: { v: 40, s: [{ n: "A", s: "done" }, { n: "B", s: "active" }, { n: "C", s: "constructor" }, { n: "D", s: "todo" }, { n: "E" }] },
  });
  expect(reads(el, ".prg-gauge-value")).toEqual(["40%", "Not available"]);
  expect(reads(el, "li")).toEqual(["A (done)", "B (in progress)", "C (constructor)", "D (not started)", "E"]);
  expect(read(el.querySelector("[aria-current=step] .prg-step-label"))).toBe("B (in progress)");
  expect(await violations(el)).toEqual([]);
});
