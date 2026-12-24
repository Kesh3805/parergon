/** Going from one conversation to another in the same place on the page, as Next.js does from /chat/a to /chat/b. */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { createAnswer } from "../src/headless.js";
import { createEngineStore, defaultCatalog, ParergonMessage, ParergonProvider, registryFromCatalog, type NormalizedMessageInput } from "../src/index.js";

afterEach(cleanup);

const node = { id: "t", type: "Select", props: { label: "Region", stateKey: "region", options: [{ value: "north", label: "North" }, { value: "south", label: "South" }] } };
const chat = (id: string): NormalizedMessageInput => ({ id, parts: [{ type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: "t", nodes: { t: node } } }] }) as NormalizedMessageInput;
const Own = createAnswer({ components: { Table: () => null, Select: ({ props, state }) => <select aria-label={props.label} value={String(state.get(props.stateKey) ?? "")} onChange={(e) => state.set(props.stateKey, e.target.value)}><option value="" /><option value="north">North</option><option value="south">South</option></select> } });
const box = () => screen.getByRole("combobox") as HTMLSelectElement;
const picked = () => box().selectedOptions[0]!.textContent;

describe.each([["our components", ParergonMessage], ["your components", Own]] as const)("%s", (_, Draw) => {
  const page = (id: string) => <ParergonProvider><Draw message={chat(id)} /></ParergonProvider>;
  it("does not carry a choice into another conversation with the same names inside", () => {
    const { rerender } = render(page("a"));
    const before = picked();
    fireEvent.change(box(), { target: { value: [...box().options].find((o) => o.textContent === "South")!.value } });
    expect(picked()).toBe("South");
    rerender(page("a"));
    expect(picked()).toBe("South");
    rerender(page("b"));
    expect(picked()).toBe(before);
  });
});

it("keeps two streamed conversations apart, and a late event goes to its own", () => {
  const a = createEngineStore({ registry: registryFromCatalog(defaultCatalog) });
  const b = createEngineStore({ registry: registryFromCatalog(defaultCatalog) });
  const say = (store: typeof a, sequence: number, event: object) => act(() => void store.dispatch([{ v: 1, messageId: "m", streamId: "s", seq: sequence, ...event } as never]));
  for (const [store, text] of [[a, "First"], [b, "Second"]] as const) {
    say(store, 0, { type: "text.delta", partId: "p", delta: text });
  }
  const { rerender, container } = render(<ParergonMessage store={a} messageId="m" />);
  rerender(<ParergonMessage store={b} messageId="m" />);
  say(a, 1, { type: "text.delta", partId: "p", delta: " late" });
  expect(container.textContent).toContain("Second");
  expect(container.textContent).not.toMatch(/First|late/);
  rerender(<ParergonMessage store={a} messageId="m" />);
  expect(container.textContent).toContain("First late");
});
