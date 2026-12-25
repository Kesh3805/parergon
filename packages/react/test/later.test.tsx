import { act, cleanup, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

// A fresh copy of the package each time: the part that draws these has not been asked for yet.
beforeEach(() => vi.resetModules());
afterEach(cleanup);

const nodes = {
  root: { id: "root", type: "Stack", props: {}, children: ["name", "seats", "save"] },
  name: { id: "name", type: "TextField", props: { label: "Name", stateKey: "name" } },
  seats: { id: "seats", type: "Slider", props: { label: "Seats", stateKey: "seats", min: 0, max: 10 } },
  save: { id: "save", type: "Button", props: { label: "Save", onPress: { action: "save" } } },
};
const message = { id: "m", status: "complete", parts: [{ type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: "root", nodes } }] };

async function answer() {
  const { ParergonMessage, ParergonProvider } = await import("../src/index.js");
  return (
    <ParergonProvider actions={{ save: { handler: () => undefined } }}>
      <ParergonMessage message={message as never} mode="planned" />
    </ParergonProvider>
  );
}

it("ordinary controls are there on the first draw, and on a server", async () => {
  const ui = await answer();
  const html = renderToString(ui);
  expect(html).toMatch(/<input[^>]*type="text"/);
  expect(html).toContain("Save</button>");
  expect(html).toContain("Seats");
  render(ui);
  screen.getByRole("textbox", { name: "Name" });
  screen.getByRole("button", { name: "Save" });
});

it("a control drawn late keeps its element, and so its focus, when the answer next changes", async () => {
  const { fireEvent } = await import("@testing-library/react");
  const { container } = render(await answer());
  expect(container.querySelector<HTMLInputElement>("[data-prg-shape] input")!.disabled).toBe(true);
  // Where it stands is not known yet, so nothing may read a position out.
  expect(screen.queryByRole("slider")).toBeNull();
  const slider = await screen.findByRole("slider", { name: "Seats" });
  expect(container.querySelector("[data-prg-shape]")).toBeNull();
  slider.focus();
  await act(async () => void fireEvent.change(slider, { target: { value: "4" } }));
  expect(screen.getByRole("slider", { name: "Seats" })).toBe(slider);
  expect(document.activeElement).toBe(slider);
});

async function chartUi(type: string, props: object, rows: readonly object[]) {
  const { ParergonMessage, ParergonProvider } = await import("../src/index.js");
  const surface = { id: "s", revision: 0, rootId: "root", nodes: { root: { id: "root", type, props: { title: "Sales", data: { path: "/rows" }, ...props } } } };
  const message = { id: "m", status: "complete", data: { rows }, parts: [{ type: "surface", id: "s", surface }] };
  return (
    <ParergonProvider>
      <ParergonMessage message={message as never} mode="planned" />
    </ParergonProvider>
  );
}
const chart = async (...of: Parameters<typeof chartUi>) => render(await chartUi(...of)).container;

it("a chart has its marks, its reading and its figures from the first draw, and only its axes come later", async () => {
  const container = await chart("LineChart", { x: "month", y: ["revenue"] }, [1, 2, 3].map((n) => ({ month: `2026-0${n}`, revenue: n * 100 })));
  const plot = container.querySelector(".prg-plot svg")!;
  const line = plot.querySelector("path")!;
  const size = plot.getAttribute("viewBox");
  expect(plot.querySelector(".prg-axes")).toBeNull();
  expect(container.querySelector(".prg-read")!.textContent).toContain("300");
  expect(container.querySelectorAll("tbody tr")).toHaveLength(3);
  await vi.waitFor(() => expect(plot.querySelector(".prg-axes")!.textContent).toContain("Jan"));
  expect(plot.querySelector("path")).toBe(line);
  expect(plot.getAttribute("viewBox")).toBe(size);
});

it("a chart whose axes cannot be loaded is still a chart", async () => {
  vi.doMock("../src/catalog/dynamic-parts.js", () => {
    throw new Error("offline");
  });
  const container = await chart("BarChart", { x: "who", y: ["n"] }, [{ who: "Ana", n: 3 }, { who: "Bo", n: 5 }]);
  await act(() => new Promise((done) => setTimeout(done, 100)));
  expect(container.querySelectorAll(".prg-bar")).toHaveLength(2);
  expect(container.querySelector(".prg-axes")).toBeNull();
  vi.doUnmock("../src/catalog/dynamic-parts.js");
});

it("a page that takes over a server's chart keeps the axes it was sent", async () => {
  const args = ["BarChart", { x: "who", y: ["n"] }, [{ who: "Ana", n: 3 }, { who: "Bo", n: 5 }]] as const;
  await (await import("../src/catalog/later.js")).loadDynamicParts();
  const sent = renderToString(await chartUi(...args));
  expect(sent).toContain("prg-axes");
  // The reader's copy has not loaded them yet.
  vi.resetModules();
  const container = document.body.appendChild(document.createElement("div"));
  container.innerHTML = sent;
  const axes = container.querySelector(".prg-axes");
  const wrong: unknown[] = [];
  const said = vi.spyOn(console, "error").mockImplementation((...e) => void wrong.push(e));
  const { hydrateRoot } = await import("react-dom/client");
  const ui = await chartUi(...args);
  const root = await act(async () => hydrateRoot(container, ui, { onRecoverableError: (e) => void wrong.push(e) }));
  await act(() => new Promise((done) => setTimeout(done, 50)));
  expect(container.querySelector(".prg-axes")).toBe(axes);
  expect(wrong).toEqual([]);
  said.mockRestore();
  await act(async () => root.unmount());
  container.remove();
});
