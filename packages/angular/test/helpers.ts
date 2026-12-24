import { TestBed } from "@angular/core/testing";
import type { Diagnostic } from "@parergon/core";
import axe from "axe-core";
import { ParergonMessage } from "../src/public-api";

export interface N {
  readonly type: string;
  readonly props?: object;
  readonly children?: readonly string[];
}
export type Nodes = Record<string, N>;

/** A finished answer of one surface, whose root is the first node. */
export const message = (nodes: Nodes, rest: object = {}) => ({
  id: "m",
  status: "complete",
  parts: [{ type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: Object.keys(nodes)[0]!, nodes: Object.fromEntries(Object.entries(nodes).map(([id, n]) => [id, { id, props: {}, ...n }])) } }],
  ...rest,
});

/** Draws an answer in the page itself, where focus works. */
export async function show(inputs: Record<string, unknown>) {
  const f = TestBed.createComponent(ParergonMessage);
  const el: HTMLElement = f.nativeElement;
  document.body.append(el);
  const diagnostics: Diagnostic[] = [];
  f.componentInstance.diagnostic.subscribe((d) => diagnostics.push(d));
  for (const [k, v] of Object.entries(inputs)) f.componentRef.setInput(k, v);
  await f.whenStable();
  return { f, el, diagnostics, codes: () => diagnostics.map((d) => d.code), settle: () => f.whenStable() };
}

export const read = (el: Element | null | undefined) => el?.textContent?.replace(/\s+/g, " ").trim();
export const reads = (el: Element, sel: string) => [...el.querySelectorAll(sel)].map(read);
/** The input a label names. */
export function labelled<T extends HTMLElement = HTMLInputElement>(el: Element, name: string): T {
  const label = [...el.querySelectorAll("label")].find((l) => read(l) === name)!;
  return ((label.htmlFor ? el.querySelector(`[id="${label.htmlFor}"]`) : label.querySelector("input")) ?? label) as T;
}
export const button = (el: Element, name: string) => [...el.querySelectorAll("button")].find((b) => (b.getAttribute("aria-label") ?? read(b)) === name)!;
/** What a reader does to a field: the value changes, then the page is told. */
export function enter(field: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, value: string, kind: "input" | "change" = "input") {
  field.value = value;
  field.dispatchEvent(new Event(kind, { bubbles: true }));
}
export async function violations(el: Element) {
  const result = await axe.run(el, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
  return result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(" ")}`);
}

/** The one event a step of a test sends, as a browser would, to the first element that matches. */
export type Step = readonly [event: string, selector: string, init?: Record<string, unknown>];

/**
 * Sends the same events to React's drawing and Angular's, and compares the two after each: what a part
 * does is held to what React's does, not only how it starts.
 */
export async function inStep(react: Element, angular: Element, settle: () => Promise<unknown>, steps: readonly Step[]) {
  const same = (at: string) => vi.waitFor(() => expect({ at, drawn: outline(angular, true) }).toEqual({ at, drawn: outline(react, true) }), { timeout: 3_000, interval: 20 });
  await same("at first");
  for (const step of steps) {
    const [type, selector, { value, nth = 0, ...init } = {}] = step;
    for (const root of [react, angular]) {
      const el = root.querySelectorAll<HTMLElement>(selector)[nth as number];
      if (!el) throw new Error(`Nothing at ${selector}`);
      if (type === "focus" || type === "blur") {
        // One page has one focus: each drawing is told of its own.
        el.dispatchEvent(new FocusEvent(type));
        el.dispatchEvent(new FocusEvent(type === "focus" ? "focusin" : "focusout", { bubbles: true }));
        continue;
      }
      // Past React's own note of the value, as typing is.
      if (value !== undefined) Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!.call(el, value);
      const Kind = type.startsWith("key") ? KeyboardEvent : type === "input" || type === "change" || type === "scroll" ? Event : MouseEvent;
      el.dispatchEvent(new Kind(type, { bubbles: type !== "scroll", cancelable: true, ...init }));
    }
    await settle();
    await same(JSON.stringify(step));
  }
}

/** Elements, attributes and words, with ids numbered in the order they are met, since each renderer names its own. */
export function outline(root: Element, whole = false): string[] {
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
    if (tag === "prg-failed") return;
    const box = tag === "prg-node" || tag === "prg-markdown" || tag === "prg-plain-text" || tag.startsWith("parergon-");
    if (tag.startsWith("prg-") && !box) {
      el.childNodes.forEach((c) => visit(c, depth));
      return;
    }
    const attrs = [...el.attributes]
      .filter((a) => !/^(prg\w*|ng-.*|_ng.*|value|checked|selected|open|text|node|frame|style|mode|promotelabel)$/i.test(a.name))
      // The test bed names its own root.
      .filter((a) => a.name !== "id" || el !== root)
      .map((a) => `${a.name}=${/^(id|for|name|aria-labelledby|aria-describedby|aria-controls)$/.test(a.name) ? named(a.value) : /^c[xy]$/.test(a.name) ? Number(a.value) : a.value.trim()}`)
      .sort();
    const style = [...el.style].filter((p) => p !== "display").map((p) => `${p}:${el.style.getPropertyValue(p)}`).sort();
    const state = ["value", "checked", "open", "disabled", "tabIndex"].flatMap((k) => (k in el && tag !== "li" && tag !== "button" ? [`${k}:${(el as never as Record<string, unknown>)[k]}`] : []));
    out.push(`${pad}${box ? "div" : tag} ${[...attrs, ...style, ...state].join(" | ")}`);
    // A painter adds its picture among what the shell drew there. All of that floats over it, wherever it stands.
    const over = (c: Node) => +!/^(svg|canvas)$/i.test(c.nodeName);
    const inside = [...el.childNodes];
    if (el.classList.contains("prg-viz-plot")) inside.sort((a, b) => over(a) - over(b));
    inside.forEach((c) => visit(c, depth + 1));
  };
  if (whole) visit(root, 0);
  else root.childNodes.forEach((c) => visit(c, 0));
  return out.filter((line) => !/^ *" *"$/.test(line));
}
