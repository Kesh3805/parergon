/** A link to a heading of the answer takes the reader there. The same in Angular: packages/angular/test/places.test.ts. */
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ParergonMessage, ParergonProvider, type ParergonMessageProps } from "../src/index.js";
import { Markdown } from "../src/markdown/index.js";

const seen = vi.fn();
beforeEach(() => void (HTMLElement.prototype.scrollIntoView = function (this: HTMLElement) { seen(this.textContent); }));
afterEach(() => (cleanup(), seen.mockClear()));

const surface = { id: "s1", revision: 0, rootId: "h", nodes: { h: { id: "h", type: "Heading", props: { text: "Second" } } } };
const parts: Exclude<ParergonMessageProps["message"], string | undefined>["parts"] = [
  { type: "text", id: "t1", text: "[one](#first), [two](#second), [gone](#nowhere), [out](https://example.com/#second)\n\n## First" },
  { type: "surface", id: "s1", surface },
  { type: "text", id: "t2", text: "<details><summary>More</summary>\n\n## Second\n\n</details>" },
];
const draw = async (message: NonNullable<ParergonMessageProps["message"]>, streaming = false) => {
  const page = render(<ParergonProvider markdown={Markdown} motion="none"><ParergonMessage message={message} streaming={streaming} /></ParergonProvider>);
  await waitFor(() => expect(page.container.querySelector(".prg-markdown:not(.prg-plain)")).not.toBeNull());
  return page;
};

it("leads from one piece of the answer to a heading in another, past a card, and unfolds it", async () => {
  const { getByText, container } = await draw({ id: "m", status: "complete", parts });
  const link = getByText("two");
  expect([link.getAttribute("href"), link.getAttribute("target")]).toEqual(["#second", null]);
  expect(fireEvent.click(link)).toBe(false);
  expect(seen.mock.calls).toEqual([["Second"]]);
  expect(container.querySelector("details")!.open).toBe(true);
  expect(document.activeElement!.closest("details")).not.toBeNull();
  expect(location.hash).toBe("");
});

it("leaves words where there is no such heading, and other links as they were", async () => {
  const { getByText } = await draw({ id: "m", status: "complete", parts });
  expect(getByText("gone").className).toBe("prg-link-blocked");
  expect(getByText("out").getAttribute("target")).toBe("_blank");
  expect(fireEvent.click(getByText("two"), { ctrlKey: true })).toBe(true);
  expect(seen).not.toHaveBeenCalled();
});

it("is a link once its heading has arrived, and keeps its place on the page", async () => {
  const page = await draw("[a](#later)\n\nWords.", true);
  expect(page.getByText("a").tagName).toBe("SPAN");
  page.rerender(<ParergonProvider markdown={Markdown} motion="none"><ParergonMessage message={"[a](#later)\n\nWords.\n\n## Later"} streaming /></ParergonProvider>);
  const link = page.getByText("a");
  expect(link.tagName).toBe("A");
  page.rerender(<ParergonProvider markdown={Markdown} motion="none"><ParergonMessage message={"[a](#later)\n\nWords.\n\n## Later\n\nMore."} streaming /></ParergonProvider>);
  expect(page.getByText("a")).toBe(link);
});

it("never leads into another answer", async () => {
  await draw("## Same");
  const second = render(<ParergonProvider markdown={Markdown} motion="none"><ParergonMessage message={"[go](#same)\n\n## Same"} /></ParergonProvider>);
  await waitFor(() => expect(second.container.querySelector("a")).not.toBeNull());
  fireEvent.click(second.container.querySelector("a")!);
  expect(second.container.contains(document.activeElement)).toBe(true);
});
