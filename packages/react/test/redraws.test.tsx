/** A long conversation stays quick: what arrives for one message is work for that message alone. */
import { createEngineStore, type EngineStore } from "@parergon/core";
import { act, cleanup, render } from "@testing-library/react";
import { Profiler, useState } from "react";
import { afterEach, expect, it } from "vitest";
import { defaultCatalog, ParergonMessage, ParergonProvider, registryFromCatalog, type MarkdownRenderer } from "../src/index.js";

afterEach(cleanup);

const Plain: MarkdownRenderer = ({ text }) => <p>{text}</p>;
const surface = { id: "s", revision: 0, rootId: "k", nodes: { k: { id: "k", type: "Kpi", props: { label: "Paid", value: { path: "/paid" } } } } };
const start = (store: EngineStore, id: string) =>
  store.dispatch([
    { v: 1, messageId: id, streamId: "s", seq: 0, type: "message.start", data: { paid: 12 } },
    { v: 1, messageId: id, streamId: "s", seq: 1, type: "surface.snapshot", surface },
    { v: 1, messageId: id, streamId: "s", seq: 2, type: "text.delta", partId: "t", delta: `${id}:` },
  ]);
const say = (store: EngineStore, id: string, seq: number, delta: string) => store.dispatch({ v: 1, messageId: id, streamId: "s", seq, type: "text.delta", partId: "t", delta });

/** Twenty messages of one store, and how often React did any work inside each. */
function chat(props: object = {}, registry = true) {
  const store = createEngineStore(registry ? { registry: registryFromCatalog(defaultCatalog) } : {});
  const ids = Array.from({ length: 20 }, (_, i) => `m${i}`);
  for (const id of ids) start(store, id);
  const renders: Record<string, number> = {};
  const page = render(
    <ParergonProvider markdown={Plain}>
      {ids.map((id) => (
        <Profiler key={id} id={id} onRender={() => (renders[id] = (renders[id] ?? 0) + 1)}>
          <ParergonMessage store={store} messageId={id} {...props} />
        </Profiler>
      ))}
    </ParergonProvider>,
  );
  const reset = () => ids.forEach((id) => (renders[id] = 0));
  const others = () => ids.slice(0, -1).reduce((n, id) => n + renders[id]!, 0);
  reset();
  return { store, page, renders, reset, others, text: (id: string) => page.container.querySelectorAll(".prg-message")[ids.indexOf(id)]!.textContent };
}

it.each([
  ["a store that shares the registry", {}, true],
  ["a store with none, checked here", {}, false],
  ["the app's own data laid over it", { data: { paid: 9 } }, true],
])("a token redraws its own message and no other: %s", (_, props, registry) => {
  const c = chat(props, registry);
  for (let i = 0; i < 10; i++) act(() => void say(c.store, "m19", 3 + i, ` w${i}`));
  expect(c.text("m19")).toContain("m19: w0 w1 w2 w3 w4 w5 w6 w7 w8 w9");
  expect(c.renders["m19"]).toBe(10);
  expect(c.others()).toBe(0);
});

it("still redraws a message for its own data, state, refusal, end and removal", () => {
  const c = chat();
  const changes = (what: () => unknown) => {
    c.reset();
    act(() => void what());
    expect(c.others(), String(what)).toBe(0);
    expect(c.renders["m19"], String(what)).toBeGreaterThan(0);
  };
  changes(() => c.store.setData("m19", { paid: 77 }));
  expect(c.text("m19")).toContain("77");
  changes(() => c.store.setLocalState("m19", "s", "pick", "a"));
  changes(() => c.store.dispatch({ v: 1, messageId: "m19", streamId: "s", seq: 3, type: "surface.snapshot", surface: { ...surface, id: "bad", rootId: "gone" } }));
  changes(() => c.store.dispatch({ v: 1, messageId: "m19", streamId: "s", seq: 4, type: "message.end" }));
  changes(() => c.store.remove("m19"));
  expect(c.text("m19")).toBe("");
  // Its id used again is a new message, however the counts fall.
  changes(() => start(c.store, "m19"));
  expect(c.text("m19")).toContain("12");
});

it("says what was refused in one message only there", () => {
  const seen: string[] = [];
  const store = createEngineStore({ registry: registryFromCatalog(defaultCatalog) });
  for (const id of ["a", "b"]) start(store, id);
  render(
    <ParergonProvider markdown={Plain}>
      {["a", "b"].map((id) => <ParergonMessage key={id} store={store} messageId={id} onDiagnostic={(d) => seen.push(`${id} ${d.messageId}`)} />)}
    </ParergonProvider>,
  );
  act(() => void store.dispatch({ v: 1, messageId: "a", streamId: "s", seq: 3, type: "surface.snapshot", surface: { ...surface, id: "bad", rootId: "gone" } }));
  expect(new Set(seen)).toEqual(new Set(["a a"]));
});

it("a host that redraws its whole list for a token redraws only the message that changed", () => {
  const old = Array.from({ length: 20 }, (_, i) => ({ id: `m${i}`, parts: [{ type: "text", id: "t", text: `old ${i}` }] }));
  let renders = 0;
  // Written out each time a message is drawn. A Profiler would count its own redraw by the host too.
  const counted = { toString: () => ((renders += 1), "old") } as unknown as string;
  let add!: (word: string) => void;
  function Chat() {
    const [text, setText] = useState("new");
    add = (word) => setText((t) => t + word);
    return (
      <ParergonProvider markdown={Plain}>
        {old.map((m) => <ParergonMessage key={m.id} className={counted} message={m as never} />)}
        <ParergonMessage message={text} streaming />
      </ParergonProvider>
    );
  }
  const page = render(<Chat />);
  expect(renders).toBeGreaterThan(0);
  renders = 0;
  for (let i = 0; i < 5; i++) act(() => add(` ${i}`));
  expect(page.container.textContent).toContain("new 0 1 2 3 4");
  expect(renders).toBe(0);
});

it("the provider's cents reach what it checks", () => {
  const message = { id: "m", data: { amount: 1250 }, parts: [{ type: "surface", id: "s", surface: { ...surface, nodes: { k: { id: "k", type: "Kpi", props: { label: "Paid", value: { path: "/amount" }, unit: "USD/100" } } } } }] };
  const draw = (props: object) => render(<ParergonProvider markdown={Plain} {...props}><ParergonMessage message={message as never} /></ParergonProvider>).container.textContent;
  expect(draw({})).toContain("could not be shown");
  cleanup();
  expect(draw({ cents: ["amount"] })).toContain("$12.50");
});
