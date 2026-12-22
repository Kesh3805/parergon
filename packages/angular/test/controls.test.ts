/** The controls: each writes one value of local state, and what is bound to it follows. */
import { createEngineStore, type EngineStore } from "@parergon/core";
import { standardRegistry } from "../src/public-api";
import { button, enter, labelled, message, read, reads, show, violations, type Nodes } from "./helpers";

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.replaceChildren();
});

const rows = Array.from({ length: 21 }, (_, n) => ({ n, v: n * 10, region: n % 2 ? "North" : "South" }));
const total = (key: string) => ({ type: "Kpi", props: { label: "Sum", value: { path: "/rows", pipe: [{ filter: { field: "n", eq: { state: key } } }, { sum: "v" }] } } });
const kpi = (el: Element) => read(el.querySelector(".prg-kpi-value"));

describe("state reaches what is bound to it", () => {
  const region = (type: string): Nodes => ({
    root: { type: "Stack", children: ["c", "t", "b"] },
    c: { type, props: { label: "Region", stateKey: "r", options: ["North", { value: "South", label: "The South" }], defaultValue: "North" } },
    t: { type: "Table", props: { caption: "Rows", columns: [{ key: "region", label: "Region" }, { key: "v", label: "V" }], rows: { path: "/few", pipe: [{ filter: { field: "region", eq: { state: "r" } } }] } } },
    b: { type: "BarChart", props: { title: "V", x: "n", y: ["v"], data: { path: "/few", pipe: [{ filter: { field: "region", eq: { state: "r" } } }] } } },
  });
  const data = { few: rows.slice(0, 5) };

  it("Select filters a table and a chart", async () => {
    const { el, settle } = await show({ message: message(region("Select")), data });
    const select = labelled<HTMLSelectElement>(el, "Region");
    expect(select.selectedOptions[0]!.textContent).toBe("North");
    expect(reads(el, "select option")).toEqual(["North", "The South"]);
    expect(el.querySelectorAll(".prg-table[class] tbody th")[0]!.textContent).toContain("North");
    expect(el.querySelectorAll("rect.prg-bar")).toHaveLength(2);
    enter(select, "1", "change");
    await settle();
    expect(select.selectedOptions[0]!.textContent).toBe("The South");
    expect(el.querySelectorAll("rect.prg-bar")).toHaveLength(3);
    expect(reads(el.querySelector(".prg-scroll")!, "tbody th")).toEqual(["South", "South", "South"]);
  });

  it("Segmented filters a table and a chart, as native radios in one group", async () => {
    const { el, settle } = await show({ message: message(region("Segmented")), data });
    const radios = [...el.querySelectorAll<HTMLInputElement>("[role=radiogroup] input")];
    expect(new Set(radios.map((r) => r.name)).size).toBe(1);
    expect(radios.map((r) => r.checked)).toEqual([true, false]);
    radios[1]!.click();
    await settle();
    expect(radios.map((r) => r.checked)).toEqual([false, true]);
    expect(el.querySelectorAll("rect.prg-bar")).toHaveLength(3);
  });

  it("two controls on one key move together", async () => {
    const nodes = region("Select");
    const { el, settle } = await show({ message: message({ ...nodes, root: { type: "Stack", children: ["c", "d", "t", "b"] }, d: { type: "Segmented", props: nodes["c"]!.props! } }), data });
    el.querySelectorAll<HTMLInputElement>("input[type=radio]")[1]!.click();
    await settle();
    expect(el.querySelector("select")!.selectedOptions[0]!.textContent).toBe("The South");
    enter(el.querySelector("select")!, "0", "change");
    await settle();
    expect([...el.querySelectorAll<HTMLInputElement>("input[type=radio]")].map((r) => r.checked)).toEqual([true, false]);
  });
});

it("a calculation follows a slider, a stepper, a switch and a choice", async () => {
  const { el, settle } = await show({
    message: message({
      root: { type: "Stack", children: ["days", "people", "ins", "plan", "a", "b", "c"] },
      days: { type: "Slider", props: { label: "Days", stateKey: "days", min: 1, max: 14, defaultValue: 3 } },
      people: { type: "Stepper", props: { label: "People", stateKey: "people", min: 1, max: 4, defaultValue: 2 } },
      ins: { type: "Switch", props: { label: "Insurance", stateKey: "ins" } },
      plan: { type: "Choices", props: { label: "Hotel", stateKey: "rate", valueKey: "price", labelKey: "name", options: { path: "/hotels" }, defaultValue: { path: "/hotels/0/price" } } },
      a: { type: "Calculation", props: { label: "Stay", stateKey: "stay", how: "multiply", unit: "USD", terms: [{ label: "Days", value: { state: "days" } }, { label: "Rate", value: { state: "rate" }, unit: "USD" }, { label: "People", value: { state: "people" } }] } },
      b: { type: "Calculation", props: { label: "Cover", stateKey: "cover", how: "multiply", unit: "USD", terms: [{ label: "Insurance", value: { state: "ins" } }, { label: "Premium", value: { path: "/premium" }, unit: "USD" }] } },
      c: { type: "Calculation", props: { label: "Total", stateKey: "total", how: "add", unit: "USD", terms: [{ label: "Stay", value: { state: "stay" } }, { label: "Cover", value: { state: "cover" } }] } },
    }),
    data: { hotels: [{ name: "Inn", price: 100 }, { name: "Grand", price: 250 }], premium: 40 },
  });
  const answer = () => reads(el, ".prg-calculation-said").at(-1);
  expect(answer()).toBe("$600");
  labelled(el, "Insurance").click();
  await settle();
  expect(answer()).toBe("$640");
  enter(labelled(el, "Days"), "5");
  await settle();
  expect(answer()).toBe("$1,040");
  button(el, "Increase People").click();
  await settle();
  expect(answer()).toBe("$1,540");
  el.querySelectorAll<HTMLInputElement>(".prg-choice input")[1]!.click();
  await settle();
  expect(answer()).toBe("$3,790");
  labelled(el, "Insurance").click();
  await settle();
  expect(answer()).toBe("$3,750");
});

describe("Select", () => {
  it("asks for a choice while there is none, and only then", async () => {
    const { el, settle } = await show({ message: message({ a: { type: "Select", props: { label: "A", stateKey: "a", options: [1, 2] } } }) });
    const select = labelled<HTMLSelectElement>(el, "A");
    expect([select.value, select.options[0]!.text]).toEqual(["", "Choose…"]);
    enter(select, "1", "change");
    await settle();
    expect([select.value, reads(el, "option")]).toEqual(["1", ["1", "2"]]);
  });
});

describe("Slider", () => {
  const nodes: Nodes = { root: { type: "Stack", children: ["a", "b"] }, a: { type: "Slider", props: { label: "N", stateKey: "n", min: 0, max: 20, step: 5, defaultValue: 10, unit: "kg" } }, b: total("n") };
  const motion = (reduce: boolean) => vi.stubGlobal("matchMedia", (q: string) => ({ matches: reduce && q.includes("reduce"), addEventListener() {}, removeEventListener() {} }));

  it("starts at its default, says its value, and draws how full it is", async () => {
    const { el } = await show({ message: message(nodes), data: { rows } });
    const input = labelled(el, "N");
    expect([input.value, input.min, input.max, input.step, input.getAttribute("aria-valuetext")]).toEqual(["10", "0", "20", "5", "10 kg"]);
    expect(input.style.getPropertyValue("--prg-fill")).toBe("50%");
    expect(read(el.querySelector("output"))).toBe("10 kg");
  });

  it("follows the finger between steps, reports only steps, and rests on one", async () => {
    motion(true);
    const { el, settle } = await show({ message: message(nodes), data: { rows } });
    const input = labelled(el, "N");
    input.dispatchEvent(new Event("pointerdown"));
    expect(input.step).toBe("any");
    enter(input, "11.2");
    await settle();
    expect([input.value, kpi(el), input.getAttribute("aria-valuetext")]).toEqual(["11.2", "100", "10 kg"]);
    enter(input, "13.9");
    await settle();
    expect([input.value, kpi(el), input.getAttribute("aria-valuetext")]).toEqual(["13.9", "150", "15 kg"]);
    window.dispatchEvent(new Event("pointerup"));
    expect([input.value, input.step]).toEqual(["15", "5"]);
  });

  it("glides to a step it is given and shows no figure in between; with less motion it is there at once", async () => {
    for (const reduce of [false, true]) {
      motion(reduce);
      const { el, settle } = await show({ message: message(nodes), data: { rows } });
      const input = labelled(el, "N");
      enter(input, "20");
      await settle();
      expect(kpi(el)).toBe("200");
      if (!reduce) expect(Number(input.value)).toBeLessThan(20);
      await vi.waitFor(() => expect([input.value, input.step]).toEqual(["20", "5"]), { timeout: reduce ? 1 : 2000 });
      el.remove();
    }
  });

  it("never reports a value past the last whole step", async () => {
    const { el, settle } = await show({ message: message({ ...nodes, a: { type: "Slider", props: { ...nodes["a"]!.props, max: 18 } } }), data: { rows } });
    const input = labelled(el, "N");
    input.dispatchEvent(new Event("pointerdown"));
    enter(input, "18");
    await settle();
    expect(kpi(el)).toBe("150");
  });
});

describe("TextField", () => {
  it("draws each kind, and keeps what was typed as text", async () => {
    const kinds = ["text", "multiline", "number", "date", "time", "datetime-local"];
    const { el, settle } = await show({
      message: message({ root: { type: "Stack", children: [...kinds, "again"] }, ...Object.fromEntries(kinds.map((kind) => [kind, { type: "TextField", props: { label: kind, stateKey: kind, kind, placeholder: "Here" } }])), again: { type: "TextField", props: { label: "again", stateKey: "text" } } }),
    });
    expect(kinds.map((k) => labelled(el, k).type)).toEqual(["text", "textarea", "number", "date", "time", "datetime-local"]);
    enter(labelled(el, "text"), "Two nights");
    await settle();
    expect(labelled(el, "again").value).toBe("Two nights");
  });

  it("a password kind is refused", async () => {
    const { el } = await show({ message: message({ a: { type: "TextField", props: { label: "A", stateKey: "a", kind: "password" } } }) });
    expect(el.querySelector("input")).toBeNull();
  });

  it("goes back to what the state holds when a store will not take what was typed", async () => {
    const store = createEngineStore({ registry: standardRegistry, limits: { maxStringLength: 200 } });
    store.setMessage(message({ a: { type: "TextField", props: { label: "A", stateKey: "a", defaultValue: "ok" } } }));
    const { el, settle } = await show({ store, messageId: "m" });
    const field = labelled(el, "A");
    enter(field, "x".repeat(201));
    await settle();
    expect(field.value).toBe("ok");
  });
});

it("Checkbox and Switch are native, named and share state", async () => {
  const { el, settle } = await show({
    message: message({ root: { type: "Stack", children: ["a", "b", "c"] }, a: { type: "Checkbox", props: { label: "A", stateKey: "k", defaultValue: true } }, b: { type: "Switch", props: { label: "B", stateKey: "k" } }, c: { type: "Checkbox", props: { label: "C", stateKey: "other" } } }),
  });
  const [a, b, c] = ["A", "B", "C"].map((n) => labelled(el, n)) as [HTMLInputElement, HTMLInputElement, HTMLInputElement];
  expect([a.checked, b.checked, c.checked, b.getAttribute("role")]).toEqual([true, true, false, "switch"]);
  b.click();
  await settle();
  expect([a.checked, b.checked, c.checked]).toEqual([false, false, false]);
});

describe("Stepper", () => {
  it("moves a step at a time, stops at its ends and keeps its buttons focusable there", async () => {
    const { el, settle } = await show({ message: message({ a: { type: "Stepper", props: { label: "A", stateKey: "a", min: 0, max: 0.3, step: 0.1, defaultValue: 0.1 } } }) });
    expect(el.querySelector("[role=group]")!.getAttribute("aria-labelledby")).toBe(el.querySelector(".prg-field-name")!.id);
    const up = button(el, "Increase A");
    up.focus();
    for (const want of ["0.2", "0.3", "0.3"]) {
      up.click();
      await settle();
      expect(read(el.querySelector("output"))).toBe(want);
    }
    expect([up.getAttribute("aria-disabled"), up.disabled, document.activeElement === up]).toEqual(["true", false, true]);
  });

  it("counts every press, however quickly they come", async () => {
    const { el, settle } = await show({ message: message({ a: { type: "Stepper", props: { label: "A", stateKey: "a", min: 0, max: 9 } } }) });
    for (let i = 0; i < 3; i++) button(el, "Increase A").click();
    await settle();
    expect(read(el.querySelector("output"))).toBe("3");
  });

  it("a value outside its range comes back to the edge, and large numbers keep every digit", async () => {
    const big = 1234567890123;
    const { el, settle } = await show({
      message: message({ root: { type: "Stack", children: ["a", "b"] }, a: { type: "Stepper", props: { label: "A", stateKey: "a", min: 0, max: 3, defaultValue: 10 } }, b: { type: "Stepper", props: { label: "B", stateKey: "b", min: 0, max: big * 2, defaultValue: big } } }),
    });
    expect(button(el, "Increase A").getAttribute("aria-disabled")).toBe("true");
    button(el, "Decrease A").click();
    button(el, "Increase B").click();
    await settle();
    expect(reads(el, "output")).toEqual(["3", "1,234,567,890,124"]);
  });
});

it("Choices shows the host's figures, says when there is none, and refuses typed ones", async () => {
  const choices = (options: unknown) => message({ a: { type: "Choices", props: { label: "Plan", stateKey: "p", valueKey: "id", amountKey: "price", amountLabel: "/ month", detailKey: "note", unit: "USD", options, defaultValue: "b" } } });
  const { el } = await show({ message: choices({ path: "/plans" }), data: { plans: [{ id: "a", price: 8 }, { id: "b", price: 14, note: "Best" }, { id: "c", price: null }, { price: 3 }] } });
  expect(reads(el, ".prg-choice")).toEqual(["a$8 / month", "b$14 / monthBest", "cNo value"]);
  expect(el.querySelector<HTMLInputElement>("input:checked")!.closest("label")!.textContent).toContain("$14");
  expect(read(el.querySelector("legend"))).toBe("Plan");
  const typed = await show({ message: choices([{ id: "a", price: 1 }]) });
  expect(typed.el.querySelector(".prg-choice")).toBeNull();
  const none = await show({ message: choices({ path: "/none" }), data: {} });
  expect(read(none.el.querySelector(".prg-value-state"))).toBe("Not available");
});

it("one bad option never takes the others with it", async () => {
  const { el } = await show({ message: message({ a: { type: "Segmented", props: { label: "A", stateKey: "a", options: [null, { label: {}, value: "x" }, { label: "No value" }, "y"] } } }) });
  expect(reads(el, ".prg-segmented label")).toEqual(["x", "y"]);
});

it("one answer shown twice on a page keeps its radios and labels apart", async () => {
  const nodes = { a: { type: "Segmented", props: { label: "A", stateKey: "a", options: ["x", "y"], defaultValue: "x" } } };
  const one = await show({ message: message(nodes) });
  const two = await show({ message: message(nodes) });
  one.el.querySelectorAll("input")[1]!.click();
  await one.settle();
  const checked = (el: Element) => [...el.querySelectorAll("input")].map((r) => r.checked);
  expect([checked(one.el), checked(two.el)]).toEqual([[false, true], [true, false]]);
  const ids = [...document.querySelectorAll("[id]")].map((e) => e.id);
  expect(new Set(ids).size).toBe(ids.length);
});

it("a new message starts from its defaults; more of the same message keeps what was chosen", async () => {
  const nodes = { root: { type: "Stack", children: ["a"] }, a: { type: "TextField", props: { label: "A", stateKey: "a", defaultValue: "start" } } };
  const { f, el, settle } = await show({ message: message(nodes) });
  enter(labelled(el, "A"), "mine");
  await settle();
  f.componentRef.setInput("message", message(nodes));
  await settle();
  expect(labelled(el, "A").value).toBe("mine");
  f.componentRef.setInput("message", message(nodes, { id: "m2" }));
  await settle();
  expect(labelled(el, "A").value).toBe("start");
});

describe("while an answer streams", () => {
  const envelope = { v: 1, messageId: "m", streamId: "x" };
  let store: EngineStore;
  let seq = 0;
  const send = (type: string, rest: object = {}) => void store.dispatch({ ...envelope, seq: seq++, type, ...rest });
  const node = (id: string, type: string, props: object = {}, children?: string[]) => ({ id, type, props, ...(children ? { children } : {}) });

  it("a field keeps its focus, its caret and what is half typed", async () => {
    store = createEngineStore({ registry: standardRegistry });
    seq = 0;
    send("message.start");
    send("surface.snapshot", { surface: { id: "s", revision: 0, rootId: "root", nodes: { root: node("root", "Stack", {}, ["a", "seg"]), a: node("a", "TextField", { label: "A", stateKey: "a" }), seg: node("seg", "Segmented", { label: "S", stateKey: "s", options: ["x", "y"] }) } } });
    const { el, settle } = await show({ store, messageId: "m" });
    const field = labelled(el, "A");
    field.focus();
    enter(field, "hello");
    field.setSelectionRange(2, 2);
    send("surface.patch", { surfaceId: "s", baseRevision: 0, ops: [{ op: "upsert", node: node("t", "Text", { text: "More" }) }, { op: "upsert", node: node("root", "Stack", {}, ["t", "a", "seg"]) }] });
    send("text.delta", { partId: "p", delta: "And more." });
    await settle();
    expect(read(el.querySelector(".prg-text"))).toBe("More");
    expect(labelled(el, "A")).toBe(field);
    expect([document.activeElement === field, field.value, field.selectionStart]).toEqual([true, "hello", 2]);
    send("message.end");
    await settle();
    expect(document.activeElement).toBe(field);
  });
});

it("every control has a name, and nothing breaks accessibility", async () => {
  const { el, diagnostics } = await show({
    message: message({
      form: { type: "Form", props: { title: "Trip", onSubmit: { action: "save" } }, children: ["sel", "sl", "tf", "ta", "cb", "sw", "seg", "st", "ch"] },
      sel: { type: "Select", props: { label: "Plan", stateKey: "plan", options: ["Free", "Pro"] } },
      sl: { type: "Slider", props: { label: "Seats", min: 1, max: 50, stateKey: "seats" } },
      tf: { type: "TextField", props: { label: "Note", stateKey: "note", placeholder: "Optional" } },
      ta: { type: "TextField", props: { label: "Long", stateKey: "long", kind: "multiline" } },
      cb: { type: "Checkbox", props: { label: "Annual", stateKey: "annual" } },
      sw: { type: "Switch", props: { label: "Compare", stateKey: "compare" } },
      seg: { type: "Segmented", props: { label: "View", stateKey: "view", options: ["Day", "Week"] } },
      st: { type: "Stepper", props: { label: "Guests", stateKey: "guests", min: 1, max: 3 } },
      ch: { type: "Choices", props: { label: "Pick", stateKey: "pick", options: { path: "/parts" }, valueKey: "label", amountKey: "value" } },
    }),
    data: { parts: [{ label: "A", value: 1 }] },
    actions: { save: { handler: () => undefined } },
  });
  expect(diagnostics).toEqual([]);
  expect(await violations(el)).toEqual([]);
});
