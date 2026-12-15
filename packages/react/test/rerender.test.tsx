import { act, fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { createEngineStore, defaultCatalog, ParergonMessage, ParergonProvider, registryFromCatalog, type Catalog } from "../src/index.js";

/** The built-in catalog with each component recording the ids it renders. */
let rendered: string[] = [];
const catalog: Catalog = Object.fromEntries(
  Object.entries(defaultCatalog).map(([type, entry]) => {
    const Impl = entry.component as unknown as (p: { node: { id: string } }) => React.ReactNode;
    const Counted = (p: { node: { id: string } }) => {
      rendered.push(p.node.id);
      return <Impl {...p} />;
    };
    return [type, { ...entry, component: Counted as never }];
  }),
);
const env = { v: 1 as const, messageId: "m", streamId: "s" };

function setup() {
  const store = createEngineStore({ registry: registryFromCatalog(catalog) });
  store.dispatch([
    { ...env, seq: 0, type: "message.start", data: { a: 1, b: 2, rows: [{ r: "North", v: 10 }, { r: "South", v: 20 }] } },
    {
      ...env,
      seq: 1,
      type: "surface.snapshot",
      surface: {
        id: "s",
        revision: 0,
        rootId: "root",
        nodes: {
          root: { id: "root", type: "Stack", props: {}, children: ["pick", "left", "right"] },
          pick: { id: "pick", type: "Select", props: { label: "Region", stateKey: "r", options: ["North", "South"], defaultValue: "North" } },
          left: { id: "left", type: "Stack", props: {}, children: ["a", "note"] },
          right: { id: "right", type: "Stack", props: {}, children: ["b", "sum"] },
          a: { id: "a", type: "Kpi", props: { label: "A", value: { path: "/a" } } },
          b: { id: "b", type: "Kpi", props: { label: "B", value: { path: "/b" } } },
          note: { id: "note", type: "Text", props: { text: "Static" } },
          sum: { id: "sum", type: "Kpi", props: { label: "Sum", value: { path: "/rows", pipe: [{ filter: { field: "r", eq: { state: "r" } } }, { sum: "v" }] } } },
        },
      },
    },
  ]);
  render(
    <ParergonProvider registry={catalog}>
      <ParergonMessage store={store} messageId="m" mode="planned" />
    </ParergonProvider>,
  );
  rendered = [];
  return (event: object) => act(() => void store.dispatch(event));
}

describe("streamed updates re-render only what changed", () => {
  it("text that arrives renders no surface component", () => {
    const send = setup();
    send({ ...env, seq: 2, type: "text.delta", partId: "t", delta: "More" });
    expect(rendered).toEqual([]);
  });

  it("a data change renders the bound node and its ancestors", () => {
    const send = setup();
    send({ ...env, seq: 2, type: "data.patch", ops: [{ op: "replace", path: "/a", value: 99 }] });
    expect(screen.getByText("99")).toBeTruthy();
    expect([...rendered].sort()).toEqual(["a", "left", "root"]);
  });

  it("a data change nothing displays renders nothing", () => {
    const send = setup();
    send({ ...env, seq: 2, type: "data.patch", ops: [{ op: "add", path: "/unused", value: 1 }] });
    expect(rendered).toEqual([]);
  });

  it("a patched node, a late child and a removed value all reach the page", () => {
    const send = setup();
    send({ ...env, seq: 2, type: "surface.patch", surfaceId: "s", baseRevision: 0, ops: [{ op: "upsert", node: { id: "note", type: "Text", props: { text: "Changed" } } }] });
    expect(screen.getByText("Changed")).toBeTruthy();
    send({ ...env, seq: 3, type: "surface.patch", surfaceId: "s", baseRevision: 1, ops: [{ op: "upsert", node: { id: "late", type: "Text", props: { text: "Late" } } }, { op: "upsert", node: { id: "right", type: "Stack", props: {}, children: ["b", "sum", "late"] } }] });
    expect(screen.getByText("Late")).toBeTruthy();
    send({ ...env, seq: 4, type: "data.patch", ops: [{ op: "remove", path: "/b" }] });
    expect(screen.getByText("Loading")).toBeTruthy(); // It may still arrive while the message streams.
    send({ ...env, seq: 5, type: "message.end" });
    expect(screen.getByText("Not available")).toBeTruthy();
  });

  it("a control still updates everything that reads it after unrelated updates were skipped", () => {
    const send = setup();
    send({ ...env, seq: 2, type: "text.delta", partId: "t", delta: "More" });
    fireEvent.change(screen.getByLabelText("Region"), { target: { value: "1" } });
    expect(screen.getByText("20")).toBeTruthy();
    expect((screen.getByLabelText("Region") as HTMLSelectElement).value).toBe("1");
  });
});
