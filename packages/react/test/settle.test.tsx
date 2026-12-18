/** Streaming to settled: finished blocks keep their nodes, new ones fade in once, settling moves nothing. */
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { createEngineStore, defaultCatalog, ParergonMessage, ParergonProvider, registryFromCatalog } from "../src/index.js";
import { Markdown } from "../src/markdown/index.js";

afterEach(cleanup);
const from = { v: 1, messageId: "m", streamId: "s" } as const;

it("keeps every finished block in place while streaming, and settles without touching what was read", () => {
  const store = createEngineStore({ registry: registryFromCatalog(defaultCatalog) });
  const { container } = render(
    <ParergonProvider theme="light" markdown={Markdown}>
      <ParergonMessage store={store} messageId="m" />
    </ParergonProvider>,
  );
  act(() => {
    store.dispatch([
      { ...from, type: "message.start", seq: 0, data: {} },
      { ...from, type: "text.delta", seq: 1, partId: "t", delta: "First paragraph.\n\nSecond " },
    ]);
  });
  const box = container.querySelector<HTMLElement>(".prg-markdown")!;
  const [first, second] = box.querySelectorAll("p");
  expect(box.hasAttribute("data-streaming")).toBe(true);

  act(() => {
    store.dispatch([{ ...from, type: "text.delta", seq: 2, partId: "t", delta: "grows.\n\nThird." }]);
  });
  const [a, b, c] = box.querySelectorAll("p");
  expect(a).toBe(first);
  expect(b).toBe(second);
  // A block that grows is the same node: nothing inserts it again, so it does not fade again.

  act(() => {
    store.dispatch([{ ...from, type: "message.end", seq: 3 }]);
  });
  expect(box.hasAttribute("data-streaming")).toBe(false);
  expect([...box.querySelectorAll("p")]).toEqual([a, b, c]);
});

it("never fades a message drawn from history", () => {
  const { container } = render(
    <ParergonProvider theme="light" markdown={Markdown}>
      <ParergonMessage message={"One.\n\nTwo."} mode="markdown" />
    </ParergonProvider>,
  );
  expect(container.querySelectorAll(".prg-markdown p")).toHaveLength(2);
  expect(container.querySelector("[data-streaming]")).toBeNull();
});
