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
