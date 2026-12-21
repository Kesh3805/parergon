/** The workspace: pin an artifact to the dock, open it in the drawer, and always say how fresh it is. */
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, expect, it, vi } from "vitest";
import { defaultCatalog, ParergonProvider, registryFromCatalog } from "../src/index.js";
import { compileArtifact, createRunStore, exportArtifact, ParergonRun, ParergonWorkspace, useRun, type RunEvent } from "../src/runs/index.js";

afterEach(cleanup);
const registry = registryFromCatalog(defaultCatalog);
const from = { v: 1, runId: "r" } as const;
const revenue = compileArtifact("rev", { kind: "metric", label: "Revenue", path: "/total", unit: "USD" });
const hydrate = (seq: number, revision: number, total: number) =>
  ({ ...from, seq, type: "artifact.hydrated", artifactId: "rev", revision, surface: revenue, data: { total }, lineage: { source: "Finance warehouse", asOf: "2026-12-01", rowCount: 1204, query: "select sum(amount) from orders" } }) as RunEvent;

function Live({ store, history }: { store: ReturnType<typeof createRunStore>; history?: boolean }) {
  return <ParergonRun run={useRun(store)} history={history ?? false} />;
}
const story = () => {
  const store = createRunStore({ registry });
  store.push({ ...from, seq: 0, type: "run.start" } as RunEvent);
  store.push({ ...from, seq: 1, type: "artifact.reserved", artifactId: "rev", kind: "metric", title: "Revenue", layout: { minHeight: 80 } } as RunEvent);
  store.push(hydrate(2, 1, 412000));
  return store;
};
const view = (store: ReturnType<typeof createRunStore>, history = false) =>
  render(
    <ParergonProvider registry={defaultCatalog}>
      <ParergonWorkspace now={() => new Date("2026-12-21T10:00:00Z")}>
        <Live store={store} history={history} />
      </ParergonWorkspace>
    </ParergonProvider>,
  );
const dock = () => screen.queryByRole("navigation", { name: "Pinned" });
const clean = async () => expect((await axe.run(document.body, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } })).violations).toEqual([]);

it("outside a workspace an artifact is only drawn", () => {
  const store = story();
  render(
    <ParergonProvider registry={defaultCatalog}>
      <Live store={store} />
    </ParergonProvider>,
  );
  expect(screen.queryByRole("button", { name: "Pin Revenue" })).toBeNull();
});

it("pins an artifact to the dock, which says it is current, then a snapshot once a newer revision arrives", async () => {
  const store = story();
  view(store);
  expect(dock()).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Pin Revenue" }));
  expect(within(dock()!).getByRole("button", { name: /^Revenue/ }).textContent).toContain("Current");
  await clean();
  await act(async () => void store.push(hydrate(3, 2, 455000)));
  expect(within(dock()!).getByRole("button", { name: /^Revenue/ }).textContent).toContain("Revision 1; 2 is newer");
  fireEvent.click(screen.getByRole("button", { name: "Update the pinned Revenue" }));
  expect(within(dock()!).getByRole("button", { name: /^Revenue/ }).textContent).toContain("Current");
  fireEvent.click(within(dock()!).getByRole("button", { name: "Unpin Revenue" }));
  expect(dock()).toBeNull();
});

it("opens in the drawer: Explore, Data & lineage, Compare; Escape closes and goes back", async () => {
  const store = story();
  view(store);
  const open = screen.getByRole("button", { name: "Open Revenue" });
  open.focus();
  fireEvent.click(open);
  const drawer = screen.getByRole("complementary", { name: "Revenue" });
  expect(document.activeElement).toBe(within(drawer).getByRole("heading", { name: "Revenue" }));
  expect(within(drawer).getByRole("tab", { name: "Explore" }).getAttribute("aria-selected")).toBe("true");
  expect(drawer.textContent).toContain("$412,000");
  fireEvent.keyDown(within(drawer).getByRole("tab", { name: "Explore" }), { key: "ArrowRight" });
  expect(within(drawer).getByRole("tab", { name: "Data & lineage" }).getAttribute("aria-selected")).toBe("true");
  expect(drawer.textContent).toContain("Finance warehouse");
  expect(drawer.textContent).toContain("1,204");
  expect(within(drawer).getByText("select sum(amount) from orders")).toBeTruthy();
  await clean();
  fireEvent.click(within(drawer).getByRole("tab", { name: "Compare" }));
  expect(drawer.textContent).toContain("Pin another artifact");
  fireEvent.keyDown(drawer, { key: "Escape" });
  expect(screen.queryByRole("complementary")).toBeNull();
  expect(document.activeElement).toBe(open);
});

it("compares a pinned revision with the one the conversation now has", async () => {
  const store = story();
  view(store);
  fireEvent.click(screen.getByRole("button", { name: "Pin Revenue" }));
  await act(async () => void store.push(hydrate(3, 2, 455000)));
  fireEvent.click(screen.getByRole("button", { name: "Open Revenue" }));
  const drawer = screen.getByRole("complementary", { name: "Revenue" });
  expect(drawer.textContent).toContain("The conversation has a newer revision");
  fireEvent.click(within(drawer).getByRole("tab", { name: "Compare" }));
  expect(drawer.textContent).toContain("revision 2 beside the pinned revision 1");
  expect(drawer.textContent).toContain("$455,000");
  expect(drawer.textContent).toContain("$412,000");
});

it("the drawer's edge is a separator the keys can move, within bounds", () => {
  view(story());
  fireEvent.click(screen.getByRole("button", { name: "Open Revenue" }));
  const edge = screen.getByRole("separator", { name: "Drawer width" });
  expect(edge.getAttribute("aria-valuenow")).toBe("440");
  fireEvent.keyDown(edge, { key: "ArrowLeft" });
  expect(edge.getAttribute("aria-valuenow")).toBe("464");
  fireEvent.keyDown(edge, { key: "End" });
  fireEvent.keyDown(edge, { key: "ArrowLeft" });
  expect(edge.getAttribute("aria-valuenow")).toBe("760");
  expect((document.querySelector(".prg-ws") as HTMLElement).style.getPropertyValue("--prg-drawer-w")).toBe("760px");
});

it("a pin from a restored conversation is historical, never current", () => {
  view(story(), true);
  fireEvent.click(screen.getByRole("button", { name: "Pin Revenue" }));
  expect(within(dock()!).getByRole("button", { name: /^Revenue/ }).textContent).toContain("As of Dec 1, 2026");
});

it("exports an artifact as data with its lineage, and promotes it only when the app says what that means", () => {
  const onPromote = vi.fn();
  const store = story();
  render(
    <ParergonProvider registry={defaultCatalog}>
      <ParergonWorkspace onPromote={onPromote} promoteLabel="Add to report">
        <Live store={store} />
      </ParergonWorkspace>
    </ParergonProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Open Revenue" }));
  fireEvent.click(screen.getByRole("button", { name: "Add to report" }));
  expect(onPromote.mock.calls[0]![0]).toMatchObject({ runId: "r", artifactId: "rev", revision: 1, data: { total: 412000 }, lineage: { source: "Finance warehouse" } });
  const file = JSON.parse(exportArtifact(onPromote.mock.calls[0]![0]));
  expect(file).toMatchObject({ parergon: "artifact", v: 1, artifactId: "rev", data: { total: 412000 }, lineage: { asOf: "2026-12-01" } });
  expect(file.key).toBeUndefined();
});

it("has no promote button unless the app asks for one", () => {
  view(story());
  fireEvent.click(screen.getByRole("button", { name: "Open Revenue" }));
  expect(screen.queryByRole("button", { name: "Promote" })).toBeNull();
  fireEvent.click(screen.getByRole("tab", { name: "Data & lineage" }));
  expect(screen.getByRole("button", { name: "Download JSON" })).toBeTruthy();
});
