/**
 * Angular must write the markup React does, so one stylesheet serves both. The same surface is drawn
 * by both here and compared element by element. React comes from its build, which `pnpm build` makes.
 */
import { message, outline, show, type Nodes } from "./helpers";
import { drawnByReact } from "./react.mjs";

afterEach(() => document.body.replaceChildren());

const parts = [{ label: "Direct", value: 40, change: 2, note: "Up on June" }, { label: "Partners", value: 25.5, change: -1 }, { label: "Web", value: null }];
const code = "const q3 = await revenue({ by: \"region\" });\nconsole.log(q3);";
const data = { parts, photo: "https://img.example/a.png", events: [{ on: "2026-10-12", what: "Kick-off" }, { on: null, what: "Review" }, { on: 3, what: "Third" }], todo: [{ what: "Book", done: true }, { what: "Pay", done: "yes" }], rev: 420, tasks: [{ title: "Draft", status: "done" }, { title: "Review", status: "active", by: "Mina" }, { title: "Ship", status: "waiting" }, { title: "Undo", status: "failed" }] };
const url = { origins: ["https://img.example", "https://example.com"] };
const actions = { save: { handler: () => "ok", confirm: "Save it?" } };
const press = (props: object = {}) => ({ type: "Button", props: { label: "Save", onPress: { action: "save" }, ...props } });

const surfaces: Record<string, Nodes> = {
  Select: { a: { type: "Select", props: { label: "Plan", stateKey: "k", options: ["Free", { value: 2, label: "Pro" }], defaultValue: 2 } } },
  "Select with nothing chosen": { a: { type: "Select", props: { label: "Plan", stateKey: "k", options: ["Free"] } } },
  Slider: { a: { type: "Slider", props: { label: "Seats", stateKey: "k", min: 0, max: 50, step: 5, defaultValue: 10, unit: "USD" } } },
  TextField: { a: { type: "TextField", props: { label: "Note", stateKey: "k", placeholder: "Optional", defaultValue: "Hi" } } },
  "TextField, many lines": { a: { type: "TextField", props: { label: "Note", stateKey: "k", kind: "multiline" } } },
  "TextField, a date": { a: { type: "TextField", props: { label: "Day", stateKey: "k", kind: "date", defaultValue: "2026-12-22" } } },
  Checkbox: { a: { type: "Checkbox", props: { label: "Annual", stateKey: "k", defaultValue: true } } },
  Switch: { a: { type: "Switch", props: { label: "Compare", stateKey: "k" } } },
  Segmented: { a: { type: "Segmented", props: { label: "View", stateKey: "k", options: ["Day", "Week"], defaultValue: "Week" } } },
  Stepper: { a: { type: "Stepper", props: { label: "Guests", stateKey: "k", min: 1, max: 3, unit: "people" } } },
  Choices: { a: { type: "Choices", props: { label: "Pick", stateKey: "k", options: { path: "/parts" }, valueKey: "label", amountKey: "value", detailKey: "note", unit: "USD", amountLabel: "/ month", defaultValue: "Direct" } } },
  "Choices with none": { a: { type: "Choices", props: { label: "Pick", stateKey: "k", options: { path: "/none" }, valueKey: "label" } } },
  Button: { a: press({ variant: "danger" }) },
  Form: { a: { type: "Form", props: { title: "Prefs", onSubmit: { action: "save" } }, children: ["b", "c"] }, b: { type: "Checkbox", props: { label: "Annual", stateKey: "k" } }, c: { type: "TextField", props: { label: "Note", stateKey: "n" } } },
  Tabs: { a: { type: "Tabs", props: { labels: ["A", "B"], stateKey: "t", defaultValue: 1 }, children: ["b", "c"] }, b: { type: "Text", props: { text: "One" } }, c: { type: "Text", props: { text: "Two" } } },
  Accordion: { a: { type: "Accordion", props: { title: "More", open: true }, children: ["b"] }, b: { type: "Text", props: { text: "Inside" } } },
  Ranking: { a: { type: "Ranking", props: { title: "Ranked", data: { path: "/parts" }, label: "label", value: "value", unit: "%", change: "change", selectKey: "p", defaultSelected: "Direct" } } },
  Gauge: { a: { type: "Gauge", props: { label: "Done", value: { path: "/rev" }, max: { path: "/rev" }, unit: "kg" } } },
  "Gauge without a value": { a: { type: "Gauge", props: { label: "Done", value: { path: "/none" } } } },
  CodeBlock: { a: { type: "CodeBlock", props: { code, language: "ts", title: "Fetch it" } } },
  "CodeBlock without a name": { a: { type: "CodeBlock", props: { code } } },
  Citation: { a: { type: "Citation", props: { label: "Annual report", href: "https://example.com/r", source: "Finance" } } },
  "Citation, not linked": { a: { type: "Citation", props: { label: "Annual report", source: "Finance" } } },
  Image: { a: { type: "Image", props: { src: { path: "/photo" }, alt: "The harbour", caption: "In spring", size: "small" } } },
  Checklist: { a: { type: "Checklist", props: { title: "Before we go", items: { path: "/todo" }, labelKey: "what", doneKey: "done" } } },
  "Checklist with none": { a: { type: "Checklist", props: { items: { path: "/none" }, labelKey: "what", doneKey: "done" } } },
  Timeline: { a: { type: "Timeline", props: { title: "Plan", items: { path: "/events" }, labelKey: "what", dateKey: "on" } } },
  Markdown: { a: { type: "Markdown", props: { text: "**Bold** and [a link](https://example.com).\n\n- one\n- two" } } },
  Kpi: { a: { type: "Kpi", props: { label: "Revenue", value: { path: "/rev" }, unit: "USD", delta: { path: "/parts/0/change" }, deltaLabel: "vs Q2", goodWhen: "up" } } },
  "Kpi, not there": { a: { type: "Kpi", props: { label: "Revenue", value: { path: "/none" } } } },
  Table: { a: { type: "Table", props: { caption: "Mix", rows: { path: "/parts" }, rowKey: "label", selectKey: "p", defaultSelected: "Web", columns: [{ key: "label", label: "Channel" }, { key: "value", label: "Share", unit: "%" }] } } },
  "Table with no rows": { a: { type: "Table", props: { caption: "Mix", rows: { path: "/none" }, columns: [{ key: "label", label: "Channel" }] } } },
  KeyValue: { a: { type: "KeyValue", props: { title: "First", data: { path: "/parts/0" } } } },
  Progress: { a: { type: "Progress", props: { label: "Paid", value: { path: "/parts/0/value" }, max: { path: "/rev" }, unit: "USD" } } },
  Callout: { a: { type: "Callout", props: { title: "Note", text: "Provisional", tone: "warning" } } },
  "Row, Card and Section": { a: { type: "Row", props: { justify: "between" }, children: ["b", "c"] }, b: { type: "Card", props: { title: "One" }, children: ["d"] }, c: { type: "Section", props: { title: "Two" }, children: ["e"] }, d: { type: "Heading", props: { text: "Deep", level: 4 } }, e: { type: "Divider" } },
  LineChart: { a: { type: "LineChart", props: { title: "Share", data: { path: "/parts" }, x: "label", y: ["value", "change"], unit: "%" } } },
  BarChart: { a: { type: "BarChart", props: { title: "Share", data: { path: "/parts" }, x: "label", y: ["value"], unit: "%" } } },
  DonutChart: { a: { type: "DonutChart", props: { title: "Share", data: { path: "/parts", pipe: [{ limit: 2 }] }, label: "label", value: "value" } } },
  "DonutChart that is not a whole": { a: { type: "DonutChart", props: { title: "Share", data: { path: "/parts" }, label: "label", value: "change" } } },
  "BarChart that chooses": { a: { type: "BarChart", props: { title: "Share", data: { path: "/parts" }, x: "label", y: ["value"], unit: "%", selectKey: "p", defaultSelected: "Direct" } } },
  "LineChart that chooses": { a: { type: "LineChart", props: { title: "Share", data: { path: "/parts" }, x: "label", y: ["value", "change"], labels: ["Value", "Change"], selectKey: "p" } } },
  "LineChart alone that chooses": { a: { type: "LineChart", props: { title: "Share", data: { path: "/parts" }, x: "label", y: ["value"], selectKey: "p" } } },
  "DonutChart that chooses": { a: { type: "DonutChart", props: { title: "Share", data: { path: "/parts", pipe: [{ limit: 2 }] }, label: "label", value: "value", selectKey: "p" } } },
  Sparkline: { a: { type: "Sparkline", props: { label: "Trend", data: { path: "/parts" }, y: "change" } } },
  Calculation: { a: { type: "Calculation", props: { label: "Twice", stateKey: "t", how: "add", unit: "USD", terms: [{ label: "A", value: { path: "/rev" } }, { label: "B", value: { path: "/rev" } }] } } },
  Steps: { a: { type: "Steps", props: { title: "Process", items: { path: "/tasks" }, labelKey: "title", statusKey: "status", detailKey: "by" } } },
};

/** React's drawing, once its parts that load on demand are here. */
async function drawn(nodes: Nodes) {
  const { host, unmount } = await drawnByReact({ message: message(nodes), data, mode: "planned" }, { actions, url });
  // Until the part is here, a component's shape holds its place.
  await vi.waitFor(() => expect(host.querySelector("[data-prg-shape]")).toBeNull(), { timeout: 10_000 });
  // Choosing in a chart loads on demand too. Slices are chosen from the legend, so they add nothing to see.
  if (Object.values(nodes).some((n) => /^(Bar|Line)Chart$/.test(n.type) && "selectKey" in (n.props ?? {})) && !host.querySelector(".prg-legend button")) await vi.waitFor(() => expect(host.querySelector(".prg-picks")).not.toBeNull(), { timeout: 10_000 });
  if (host.querySelector(".prg-markdown")) await vi.waitFor(() => expect(host.querySelector(".prg-plain")).toBeNull(), { timeout: 10_000 });
  return { el: host.querySelector(".prg-surface")!, unmount };
}

it.each(Object.entries(surfaces))("%s", async (name, nodes) => {
  const want = await drawn(nodes);
  const { el, codes } = await show({ message: message(nodes), data, actions, urlPolicy: url });
  if (el.querySelector(".prg-markdown")) await vi.waitFor(() => expect(el.querySelector(".prg-plain")).toBeNull(), { timeout: 10_000 });
  // Two frames after it is drawn, a chart starts to glide.
  const steady = (root: Element) => root.querySelectorAll(".prg-plot svg:not([data-steady])").length === 0;
  await vi.waitFor(() => expect([steady(want.el), steady(el)]).toEqual([true, true]));
  // A list that is not there is refused, in both, and its name stands in.
  expect(codes().filter((c) => c !== "value.missing")).toEqual(name === "Checklist with none" ? ["props.invalid"] : []);
  expect(outline(el.querySelector(".prg-surface")!)).toEqual(outline(want.el));
  want.unmount();
});

it("a question, and what is said when it is answered", async () => {
  const want = await drawn({ a: press() });
  const { el, settle } = await show({ message: message({ a: press() }), actions });
  const both = () => {
    expect(outline(el.querySelector(".prg-surface")!)).toEqual(outline(want.el));
  };
  for (const words of ["Save", "Confirm"]) {
    for (const root of [want.el, el]) [...root.querySelectorAll("button")].find((b) => b.textContent!.trim() === words)!.click();
    await settle();
    if (words === "Save") {
      await vi.waitFor(() => expect(want.el.querySelector("[role=alertdialog]")).not.toBeNull());
      both();
    }
  }
  await vi.waitFor(() => {
    expect(want.el.querySelector("[data-status=success]")).not.toBeNull();
    expect(el.querySelector("[data-status=success]")).not.toBeNull();
  });
  both();
  want.unmount();
});
