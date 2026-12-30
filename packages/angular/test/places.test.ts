/** A link to a heading of the answer takes the reader there. The same in React: packages/react/test/places.test.tsx. */
import { TestBed } from "@angular/core/testing";
import { ParergonMessage } from "../src/public-api";

const seen = vi.fn();
beforeEach(() => void (HTMLElement.prototype.scrollIntoView = function (this: HTMLElement) { seen(this.textContent); }));
afterEach(() => void seen.mockClear());

const surface = { id: "s1", revision: 0, rootId: "h", nodes: { h: { id: "h", type: "Heading", props: { text: "Second" } } } };
const parts = [
  { type: "text", id: "t1", text: "[one](#first), [two](#second), [gone](#nowhere), [out](https://example.com/#second)\n\n## First" },
  { type: "surface", id: "s1", surface },
  { type: "text", id: "t2", text: "<details><summary>More</summary>\n\n## Second\n\n</details>" },
];
async function draw(message: unknown, streaming = false) {
  const f = TestBed.createComponent(ParergonMessage);
  f.componentRef.setInput("message", message);
  f.componentRef.setInput("streaming", streaming);
  document.body.append(f.nativeElement);
  await f.whenStable();
  const el: HTMLElement = f.nativeElement;
  await vi.waitFor(() => expect(el.querySelector(".prg-plain")).toBeNull(), { timeout: 10_000 });
  await f.whenStable();
  return { f, el, by: (words: string) => [...el.querySelectorAll<HTMLElement>("a, .prg-link-blocked")].find((e) => e.textContent === words)! };
}
const click = (e: HTMLElement, more: MouseEventInit = {}) => e.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ...more }));

it("leads from one piece of the answer to a heading in another, past a card, and unfolds it", async () => {
  const { el, by } = await draw({ id: "m", status: "complete", parts });
  expect([by("two").getAttribute("href"), by("two").getAttribute("target")]).toEqual(["#second", null]);
  expect(click(by("two"))).toBe(false);
  expect(seen.mock.calls).toEqual([["Second"]]);
  expect(el.querySelector("details")!.open).toBe(true);
  expect(document.activeElement!.closest("details")).not.toBeNull();
});

it("leaves words where there is no such heading, and other links as they were", async () => {
  const { by } = await draw({ id: "m", status: "complete", parts });
  expect(by("gone").className).toBe("prg-link-blocked");
  expect(by("out").getAttribute("target")).toBe("_blank");
  expect(click(by("two"), { ctrlKey: true })).toBe(true);
  expect(seen).not.toHaveBeenCalled();
});

it("is a link once its heading has arrived, and keeps its place on the page", async () => {
  const { f, by } = await draw("[a](#later)\n\nWords.", true);
  expect(by("a").tagName).toBe("SPAN");
  f.componentRef.setInput("message", "[a](#later)\n\nWords.\n\n## Later");
  await f.whenStable();
  const link = by("a");
  expect(link.tagName).toBe("A");
  f.componentRef.setInput("message", "[a](#later)\n\nWords.\n\n## Later\n\nMore.");
  await f.whenStable();
  expect(by("a")).toBe(link);
});
