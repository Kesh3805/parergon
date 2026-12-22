/**
 * Angular must write the markup React does, so one stylesheet serves both. The same surface is drawn
 * by both here and compared element by element. React comes from its build, which `pnpm build` makes.
 */
import { message, show, type Nodes } from "./helpers";
import { drawnByReact } from "./react.mjs";

afterEach(() => document.body.replaceChildren());

/** Elements, attributes and words, with ids numbered in the order they are met, since each renderer names its own. */
function outline(root: Element): string[] {
  const ids = new Map<string, string>();
  const named = (v: string) => v.split(" ").map((id) => ids.get(id) ?? (ids.set(id, `#${ids.size}`), ids.get(id)!)).join(" ");
  const out: string[] = [];
  const visit = (n: Node, depth: number) => {
    const pad = "  ".repeat(depth);
    if (n.nodeType === Node.TEXT_NODE) {
      // Neighbouring text is one text: the two split it differently.
      const last = out.at(-1);
      const words = n.textContent!.replace(/\s+/g, " ");
      if (last?.startsWith(`${pad}"`)) out[out.length - 1] = `${last.slice(0, -1)}${words}"`;
      else out.push(`${pad}"${words}"`);
      return;
    }
    if (n.nodeType !== Node.ELEMENT_NODE) return;
    const el = n as HTMLElement;
    const tag = el.localName;
    // Angular's own elements are not in the layout; what they hold is.
    if (tag.startsWith("prg-") && tag !== "prg-node") {
      el.childNodes.forEach((c) => visit(c, depth));
      return;
    }
    const attrs = [...el.attributes]
      .filter((a) => !/^(prg\w*|ng-.*|_ng.*|value|checked|selected|open|text|node|frame|style)$/i.test(a.name))
      .map((a) => `${a.name}=${/^(id|for|name|aria-labelledby|aria-controls)$/.test(a.name) ? named(a.value) : a.value.trim()}`)
      .sort();
    const style = [...el.style].filter((p) => p !== "display").map((p) => `${p}:${el.style.getPropertyValue(p)}`).sort();
    const state = ["value", "checked", "open", "disabled", "tabIndex"].flatMap((k) => (k in el && tag !== "li" && tag !== "button" ? [`${k}:${(el as never as Record<string, unknown>)[k]}`] : []));
    out.push(`${pad}${tag === "prg-node" ? "div" : tag} ${[...attrs, ...style, ...state].join(" | ")}`);
    el.childNodes.forEach((c) => visit(c, depth + 1));
  };
  root.childNodes.forEach((c) => visit(c, 0));
  return out.filter((line) => !/^ *" *"$/.test(line));
}

const parts = [{ label: "Direct", value: 40, change: 2, note: "Up on June" }, { label: "Partners", value: 25.5, change: -1 }, { label: "Web", value: null }];
const data = { parts, rev: 420, tasks: [{ title: "Draft", status: "done" }, { title: "Review", status: "active", by: "Mina" }, { title: "Ship", status: "waiting" }, { title: "Undo", status: "failed" }] };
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
  Steps: { a: { type: "Steps", props: { title: "Process", items: { path: "/tasks" }, labelKey: "title", statusKey: "status", detailKey: "by" } } },
};

/** React's drawing, once its parts that load on demand are here. */
async function drawn(nodes: Nodes) {
  const { host, unmount } = await drawnByReact(message(nodes), data, actions);
  // Until the part is here, a component's name holds its place.
  await vi.waitFor(() => expect(host.querySelector(".prg-node > .prg-value-state")).toBeNull(), { timeout: 10_000 });
  return { el: host.querySelector(".prg-surface")!, unmount };
}

it.each(Object.entries(surfaces))("%s", async (_, nodes) => {
  const want = await drawn(nodes);
  const { el, codes } = await show({ message: message(nodes), data, actions });
  expect(codes().filter((c) => c !== "value.missing")).toEqual([]);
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
