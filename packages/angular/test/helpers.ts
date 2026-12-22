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
