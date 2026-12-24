/** What a provider and a message offer in React, offered here: shared settings, brands, motion, an app's own components, and what is left when one fails. */
import { ChangeDetectionStrategy, Component, computed, inject, Injectable, input, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { createEngineStore, type Diagnostic } from "@parergon/core";
import { brands } from "../brand/index";
import { defaultCatalog, defineComponent, PrgActionFeedback, PrgChildren, provideParergon, registryFromCatalog, s, type ParergonConfig, type PrgPart } from "../src/public-api";
import { button, message, outline, read, reads, show, violations, type Nodes } from "./helpers";
import { drawnByReact } from "./react.mjs";

afterEach(() => document.body.replaceChildren());
const kpi = (label: string, path: string) => ({ type: "Kpi", props: { label, value: { path } } });

describe("shared settings", () => {
  it("reach every message, follow a signal, and give way to the message's own inputs", async () => {
    @Injectable({ providedIn: "root" })
    class Settings {
      readonly theme = signal<"light" | "dark">("dark");
    }
    const heard: Diagnostic[] = [];
    const handler = vi.fn();
    const config = () => {
      const settings = inject(Settings);
      return computed<ParergonConfig>(() => ({ theme: settings.theme(), motion: "none", actions: { save: { handler } }, urlPolicy: { protocols: ["https:"] }, cents: ["amount"], onDiagnostic: (d) => heard.push(d) }));
    };
    TestBed.configureTestingModule({ providers: [provideParergon(config)] });
    const nodes: Nodes = {
      root: { type: "Stack", children: ["b", "k", "x"] },
      b: { type: "Button", props: { label: "Save", onPress: { action: "save" } } },
      k: { type: "Kpi", props: { label: "Paid", value: { path: "/amount" }, unit: "USD/100" } },
      x: kpi("Gone", "/gone"),
    };
    const { el, f, settle, codes } = await show({ message: message(nodes), data: { amount: 1250 } });
    expect(el.getAttribute("data-parergon-theme")).toBe("dark");
    expect(el.getAttribute("data-prg-motion")).toBe("none");
    expect(reads(el, ".prg-kpi-value")[0]).toBe("$12.50");
    button(el, "Save").click();
    await vi.waitFor(() => expect(handler).toHaveBeenCalledOnce());
    expect(codes()).toEqual(["value.missing"]);
    expect(heard.map((d) => d.code)).toEqual(["value.missing"]);
    TestBed.inject(Settings).theme.set("light");
    await settle();
    expect(el.getAttribute("data-parergon-theme")).toBe("light");
    f.componentRef.setInput("theme", "system");
    await settle();
    expect(el.getAttribute("data-parergon-theme")).toBe("system");
    // The shared policy decides what a link may be.
    const links = await show({ message: message({ c: { type: "Citation", props: { label: "Mail", href: "mailto:a@example.com" } } }) });
    expect(links.el.querySelector("a")).toBeNull();
  });

  it("a brand is written as React writes it, and its name with it", async () => {
    const args = { message: message({ k: kpi("Paid", "/v") }), data: { v: 1 } };
    const want = await drawnByReact(args, { brand: brands.harbor, theme: "light" });
    const { el, f, settle } = await show({ ...args, brand: brands.harbor, theme: "light", motion: "none" });
    expect(outline(el, true)).toEqual(outline(want.host.firstElementChild!, true));
    expect(el.style.getPropertyValue("--prg-brand-l-accent")).toBe(brands.harbor.light.accent);
    expect(el.style.display).toBe("block");
    f.componentRef.setInput("brand", { name: "Bad", light: { accent: "red;background:url(x)" } });
    await settle();
    expect(el.style.getPropertyValue("--prg-brand-l-accent")).toBe("");
  });

  it("data may be loading or withheld, and plain text may still be arriving", async () => {
    const args = { message: message({ root: { type: "Row", children: ["a", "b"] }, a: kpi("A", "/a"), b: kpi("B", "/b") }), data: { a: 1, b: 2 }, annotations: { "/a": "loading", "/b": "suppressed" } };
    const want = await drawnByReact(args);
    const { el } = await show({ ...args, motion: "none" });
    expect(outline(el, true)).toEqual(outline(want.host.firstElementChild!, true));
    expect(reads(el, ".prg-value-state")).toEqual(["Withheld"]);
    expect(el.querySelector("[aria-busy=true]")).not.toBeNull();
    const text = await show({ message: "Half a", streaming: true });
    expect(text.el.getAttribute("aria-busy")).toBe("true");
    expect(text.el.getAttribute("data-status")).toBe("streaming");
  });

  it("an answer that cannot be read as one keeps its words", async () => {
    const broken = { id: "", status: "complete", parts: [{ type: "text", id: "t", text: "Still here." }] };
    const want = await drawnByReact({ message: broken });
    const { el, codes } = await show({ message: broken, motion: "none" });
    expect(outline(el, true)).toEqual(outline(want.host.firstElementChild!, true));
    expect(read(el)).toBe("Still here.");
    expect(codes().length).toBeGreaterThan(0);
  });
});

describe("where figures come from", () => {
  const from = (path: string, source: string) => ({ path, kind: "metric", provenance: { source, asOf: "2026-06-30" } });
  const nodes: Nodes = { root: { type: "Stack", children: ["card", "c"] }, card: { type: "Card", props: { title: "Both" }, children: ["a", "b"] }, a: kpi("A", "/a"), b: kpi("B", "/b"), c: kpi("C", "/c") };
  it.each([[[from("", "Ledger")]], [[from("/a", "Ledger"), from("/b", "Warehouse"), from("/c", "Ledger")]], [[]]])("is said as React says it, %#", async (descriptors) => {
    const args = { message: message(nodes), data: { a: 1, b: 2, c: 3 }, descriptors, mode: "planned" };
    const want = await drawnByReact(args);
    const { el } = await show({ ...args, motion: "none" });
    expect(outline(el, true)).toEqual(outline(want.host.firstElementChild!, true));
    expect(el.querySelectorAll(".prg-from").length > 0).toBe(descriptors.length > 0);
  });
});

@Component({
  selector: "app-seats",
  imports: [PrgChildren, PrgActionFeedback],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let p = part();
    <section [attr.aria-labelledby]="p.idPrefix + '-n'">
      <h3 [id]="p.idPrefix + '-n'">{{ p.props.label }}</h3>
      <output>{{ left() }}</output>
      <button #hold type="button" (click)="p.state.set('held', held() + 1)">Hold one</button>
      <button #book type="button" (click)="p.action('onBook').run()">Book</button>
      <prg-action-feedback [action]="p.action('onBook')" [trigger]="book" />
      <prg-children [part]="p" />
    </section>
  `,
})
class Seats {
  readonly part = input.required<PrgPart<{ label: string; free: number }>>();
  protected readonly held = computed(() => Number(this.part().state.get("held") ?? 0));
  protected readonly left = computed(() => {
    if (this.part().props.free < 0) throw new Error("No such hall");
    return this.part().props.free - this.held();
  });
}
const seats = defineComponent<{ label: string; free: number }>({
  definition: { type: "Seats", role: "data", props: s.object({ label: s.string(), free: s.number().optional(), onBook: s.any() }), bindable: ["free"], requiresBinding: ["free"], actionProps: ["onBook"], children: "any" },
  component: Seats,
  fallbackText: (p) => `${p.label}: not known`,
});
const catalog = { ...defaultCatalog, Seats: seats };
const hall: Nodes = { a: { type: "Seats", props: { label: "Hall", free: { path: "/free" }, onBook: { action: "book", payload: { held: { state: "held" } } } }, children: ["t"] }, t: { type: "Text", props: { text: "Row A" } } };

describe("components of the app's own", () => {
  it("get checked props, state, actions and children", async () => {
    const handler = vi.fn(() => ({ message: "Booked" }));
    const { el, settle, codes } = await show({ message: message(hall), data: { free: 12 }, catalog, actions: { book: { handler } } });
    expect(codes()).toEqual([]);
    expect(read(el.querySelector("output"))).toBe("12");
    expect(read(el.querySelector(".prg-text"))).toBe("Row A");
    button(el, "Hold one").click();
    await settle();
    button(el, "Hold one").click();
    await settle();
    expect(read(el.querySelector("output"))).toBe("10");
    button(el, "Book").click();
    await vi.waitFor(() => expect(read(el.querySelector(".prg-action-status"))).toBe("Booked"));
    expect(handler).toHaveBeenCalledWith({ held: 2 }, expect.objectContaining({ messageId: "m" }));
    expect(await violations(el)).toEqual([]);
  });

  it("are checked by their own definition, and unknown without their catalog", async () => {
    const typed = message({ a: { ...hall["a"]!, props: { ...hall["a"]!.props, free: 400 } }, t: hall["t"]! });
    const refused = await show({ message: typed, catalog, actions: { book: { handler: () => 0 } } });
    expect(refused.codes()).toContain("binding.required");
    expect(refused.el.querySelector("app-seats")).toBeNull();
    const unknown = await show({ message: message(hall), data: { free: 1 } });
    expect(unknown.el.querySelector("app-seats")).toBeNull();
    expect(unknown.codes().length).toBeGreaterThan(0);
  });

  it("one that throws shows its words, says so once, leaves the rest alone, and is tried again with new data", async () => {
    const store = createEngineStore({ registry: registryFromCatalog(catalog), policy: { actions: ["book"] } });
    const nodes: Nodes = { root: { type: "Stack", children: ["k", "a"] }, k: kpi("Sold", "/sold"), ...hall };
    store.setMessage({ ...message(nodes), data: { free: -1, sold: 5 } } as never);
    const { el, settle, codes } = await show({ store, messageId: "m", catalog, actions: { book: { handler: () => 0 } } });
    expect(read(el.querySelector(".prg-fallback[data-reason=error]"))).toBe("Hall: not knownThis could not be shown.");
    expect(reads(el, ".prg-kpi-value")).toEqual(["5"]);
    expect(codes()).toEqual(["render.error"]);
    store.setData("m", { free: 3, sold: 6 });
    await settle();
    expect(el.querySelector(".prg-fallback")).toBeNull();
    expect(read(el.querySelector("output"))).toBe("3");
    expect(reads(el, ".prg-kpi-value")).toEqual(["6"]);
    expect(codes()).toEqual(["render.error"]);
  });

  it("may take the place of a built-in one", async () => {
    @Component({ selector: "app-plain", template: `<b>{{ part().props["label"] }}</b>` })
    class Plain {
      readonly part = input.required<PrgPart>();
    }
    const { el } = await show({ message: message({ k: kpi("Sold", "/v") }), data: { v: 1 }, catalog: { ...defaultCatalog, Kpi: { ...defaultCatalog["Kpi"]!, component: Plain } } });
    expect(read(el.querySelector("b"))).toBe("Sold");
    expect(el.querySelector(".prg-kpi")).toBeNull();
  });
});

it("an app may draw Markdown itself, and its failure leaves the words", async () => {
  @Component({ selector: "app-words", template: `<em>{{ shown() }}</em>` })
  class Words {
    readonly text = input.required<string>();
    readonly streaming = input.required<boolean>();
    protected readonly shown = computed(() => {
      if (this.text().includes("bad")) throw new TypeError("no");
      return this.text().toUpperCase();
    });
  }
  TestBed.configureTestingModule({ providers: [provideParergon({ markdown: Words })] });
  const { el, f, settle, codes } = await show({ message: "hello" });
  expect(read(el.querySelector("em"))).toBe("HELLO");
  f.componentRef.setInput("message", "bad **words**");
  await settle();
  expect(read(el.querySelector(".prg-plain"))).toBe("bad **words**");
  expect(codes()).toEqual(["render.error"]);
  f.componentRef.setInput("message", "good again");
  await settle();
  expect(read(el.querySelector("em"))).toBe("GOOD AGAIN");
});

describe("arrival", () => {
  const nodes = (n: number): Nodes => ({ root: { type: "Stack", children: Array.from({ length: n }, (_, i) => `c${i}`) }, ...Object.fromEntries(Array.from({ length: n }, (_, i) => [`c${i}`, { type: "Card", props: {}, children: [`k${i}`] }])), ...Object.fromEntries(Array.from({ length: n }, (_, i) => [`k${i}`, kpi(`K${i}`, "/v")])) });
  const at = (n: number, status = "streaming") => ({ ...message(nodes(n)), status, data: { v: 1 } });
  const arriving = (el: Element) => [...el.querySelectorAll("[data-prg-arrive]")].map((e) => e.getAttribute("data-prg-node"));
  it("marks a block that lands in a stream as one piece, and nothing that was there", async () => {
    const store = createEngineStore({ registry: registryFromCatalog(defaultCatalog) });
    store.setMessage(at(1) as never);
    const { el, settle } = await show({ store, messageId: "m" });
    expect(arriving(el)).toEqual([]);
    const landed = { ...at(3), parts: [{ ...at(3).parts[0]!, surface: { ...at(3).parts[0]!.surface, revision: 1 } }] };
    store.setMessage(landed as never);
    await settle();
    expect(arriving(el)).toEqual(["c1", "c2"]);
    expect([...el.querySelectorAll<HTMLElement>("[data-prg-arrive]")].map((e) => e.style.getPropertyValue("--prg-step"))).toEqual(["0", "1"]);
  });
  it("marks nothing with motion off, or once the answer has ended", async () => {
    for (const [motion, status] of [["none", "streaming"], ["auto", "complete"]] as const) {
      const { el, f, settle } = await show({ message: at(1, status), motion });
      f.componentRef.setInput("message", at(3, status));
      await settle();
      expect(el.querySelectorAll(".prg-card")).toHaveLength(3);
      expect(arriving(el)).toEqual([]);
    }
  });
});
