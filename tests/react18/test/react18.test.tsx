/**
 * PRD P12: the built @parergon/react package (dist, as a consumer installs it) under React 18.
 * The vitest config aliases every React import to React 18.3.1, the SDK's included.
 */
import { createEngineStore, type JsonValue } from "@parergon/core";
import { defaultCatalog, ParergonMessage, ParergonProvider, registryFromCatalog, type Catalog, type HostAction } from "@parergon/react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { version, type ReactNode } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => cleanup());

const wrap = (ui: ReactNode, extra: { actions?: Record<string, HostAction>; registry?: Catalog } = {}) =>
  render(
    <ParergonProvider theme="light" {...extra}>
      {ui}
    </ParergonProvider>,
  );

const monthly = [
  { month: "2026-01", region: "North", revenue: 120 },
  { month: "2026-02", region: "North", revenue: 80 },
  { month: "2026-01", region: "South", revenue: 50 },
];

const dashboard = {
  id: "m",
  status: "complete",
  parts: [
    {
      type: "surface",
      id: "s",
      surface: {
        id: "s",
        revision: 0,
        rootId: "root",
        nodes: {
          root: { id: "root", type: "Stack", props: {}, children: ["region", "sum"] },
          region: { id: "region", type: "Select", props: { label: "Region", stateKey: "region", options: ["North", "South"], defaultValue: "North" } },
          sum: { id: "sum", type: "Kpi", props: { label: "Revenue", value: { path: "/monthly", pipe: [{ filter: { field: "region", eq: { state: "region" } } }, { sum: "revenue" }] } } },
        },
      },
    },
  ],
} as const;

const kpi = (container: HTMLElement) => container.querySelector(".prg-kpi")?.textContent ?? "";

describe("React 18 smoke (P12)", () => {
  it("runs on React 18", () => {
    expect(version).toMatch(/^18\./);
  });

  // Controls are drawn by a part the provider loads as it mounts, so they appear a moment after the first render.
  it("renders a planned surface with bound data and keeps local state", async () => {
    const { container } = wrap(<ParergonMessage message={dashboard as never} data={{ monthly } as JsonValue} mode="planned" />);
    expect(kpi(container)).toContain("200");
    // Option values are indexes; "1" is South.
    fireEvent.change(await screen.findByLabelText("Region"), { target: { value: "1" } });
    expect(kpi(container)).toContain("50");
  });

  it("streams text and a surface from a store, then a data patch fills the value", () => {
    const store = createEngineStore({ registry: registryFromCatalog(defaultCatalog) });
    const { container } = wrap(<ParergonMessage store={store} messageId="m" />);
    act(() => {
      store.dispatch([
        { v: 1, type: "message.start", messageId: "m", streamId: "s", seq: 0, data: { rev: null }, annotations: { "/rev": "loading" } },
        { v: 1, type: "text.delta", messageId: "m", streamId: "s", seq: 1, partId: "t", delta: "Checking revenue." },
        { v: 1, type: "surface.snapshot", messageId: "m", streamId: "s", seq: 2, surface: { id: "k", revision: 0, rootId: "r", nodes: { r: { id: "r", type: "Kpi", props: { label: "Revenue", value: { path: "/rev" } } } } } },
      ]);
    });
    expect(container.textContent).toContain("Checking revenue.");
    expect(container.querySelector(".prg-message")?.getAttribute("aria-busy")).toBe("true");
    act(() => {
      store.dispatch([
        { v: 1, type: "data.patch", messageId: "m", streamId: "s", seq: 3, ops: [{ op: "replace", path: "/rev", value: 4321 }] },
        { v: 1, type: "message.end", messageId: "m", streamId: "s", seq: 4 },
      ] as never);
    });
    expect(kpi(container)).toContain("4,321");
    expect(container.querySelector(".prg-message")?.hasAttribute("aria-busy")).toBe(false);
  });

  it("isolates a component that throws and shows its text fallback", () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const registry: Catalog = {
      ...defaultCatalog,
      Boom: {
        definition: { type: "Boom", role: "text" },
        component: (() => {
          throw new Error("boom");
        }) as never,
        fallbackText: (() => "Boom fallback") as never,
      },
    };
    const msg = { id: "m", status: "complete", parts: [{ type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: "r", nodes: { r: { id: "r", type: "Stack", props: {}, children: ["b", "t"] }, b: { id: "b", type: "Boom", props: {} }, t: { id: "t", type: "Text", props: { text: "Still here" } } } } }] };
    const { container } = wrap(<ParergonMessage message={msg as never} mode="planned" />, { registry });
    quiet.mockRestore();
    expect(container.textContent).toContain("Boom fallback");
    expect(container.textContent).toContain("Still here");
  });

  it("runs a host action through its states", async () => {
    const handler = vi.fn(() => Promise.resolve());
    const msg = { id: "m", status: "complete", parts: [{ type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: "r", nodes: { r: { id: "r", type: "Button", props: { label: "Export", onPress: { action: "export", payload: { format: "csv" } } } } } } }] };
    wrap(<ParergonMessage message={msg as never} mode="planned" />, { actions: { export: { handler } } });
    fireEvent.click(await screen.findByRole("button", { name: "Export" }));
    await waitFor(() => expect(handler).toHaveBeenCalledTimes(1));
    expect(handler.mock.calls[0]).toBeDefined();
  });

  it("server-renders and hydrates without mismatch warnings", async () => {
    const ui = (
      <ParergonProvider theme="light">
        <ParergonMessage message={dashboard as never} data={{ monthly } as JsonValue} mode="planned" />
      </ParergonProvider>
    );
    const html = renderToString(ui);
    expect(html).toContain("prg-kpi");
    const host = document.createElement("div");
    host.innerHTML = html;
    document.body.appendChild(host);
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await act(async () => {
      hydrateRoot(host, ui);
    });
    const logged = errors.mock.calls.map((c) => String(c[0]));
    errors.mockRestore();
    expect(logged).toEqual([]);
    expect(kpi(host)).toContain("200");
    host.remove();
  });
});
