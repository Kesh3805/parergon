/** What a reader sees when a plan tries to pass its own figures off as the app's, or a press goes too far. */
import { cleanup, render, screen, act, fireEvent } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ParergonMessage, ParergonProvider } from "../src/index.js";

afterEach(cleanup);
type Nodes = Record<string, { type: string; props: object }>;
const show = (nodes: Nodes, { data = {}, ...provider }: { data?: object; actions?: object; onDiagnostic?: (d: unknown) => void } = {}) => {
  const all = { root: { type: "Stack", props: {}, children: Object.keys(nodes) }, ...nodes };
  const message = { id: "m", status: "complete", parts: [{ type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: "root", nodes: Object.fromEntries(Object.entries(all).map(([id, n]) => [id, { id, ...n }])) } }] };
  return render(<ParergonProvider motion="none" {...(provider as object)}><ParergonMessage message={message as never} data={data as never} mode="planned" /></ParergonProvider>).container;
};

it("a calculation says which of its figures are only suggested, until the reader sets them", async () => {
  const slider = (key: string) => ({ type: "Slider", props: { label: key, min: 0, max: 9_000_000, stateKey: key, defaultValue: 4_200_000 } });
  show({ Q1: slider("Q1"), Q2: slider("Q2"), r: { type: "Calculation", props: { label: "Revenue", stateKey: "r", how: "max", unit: "USD", terms: ["Q1", "Q2"].map((k) => ({ label: k, value: { state: k } })) } } });
  const card = await screen.findByRole("region", { name: "Revenue" });
  const origin = () => card.querySelector(".prg-calculation-given")?.textContent;
  expect(origin()).toBe("Rests on suggested values: Q1, Q2");
  expect(card.querySelector("[role=status]")!.textContent).toContain("Rests on suggested values: Q1, Q2");
  fireEvent.change(screen.getByLabelText("Q1"), { target: { value: "100" } });
  expect(origin()).toBe("Rests on suggested values: Q2");
  fireEvent.change(screen.getByLabelText("Q2"), { target: { value: "200" } });
  expect(origin()).toBe("Rests on values you set: Q1, Q2");
});

describe("a question before an action", () => {
  const button = (payload?: object) => ({ b: { type: "Button", props: { label: "Keep my plan", onPress: { action: "change", ...(payload && { payload }) } } } });

  it("is not answered by the press that opened it, held or repeated", async () => {
    const user = userEvent.setup();
    const handler = vi.fn();
    show(button(), { actions: { change: { handler, confirm: "Change plan?" } } });
    (await screen.findByRole("button", { name: "Keep my plan" })).focus();
    await user.keyboard("{Enter}{Enter}{Enter} ");
    expect(handler).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByRole("alertdialog"));
    await user.keyboard("{Tab}{Enter}");
    expect(handler).toHaveBeenCalledTimes(1);
  });
  it("shows what will be sent when the app's words are fixed, and not when they were written from it", async () => {
    const payload = { plan: "enterprise", seats: 5 };
    const text = async (confirm: unknown) => {
      show(button(payload), { actions: { change: { handler: vi.fn(), confirm } } });
      fireEvent.click(await screen.findByRole("button", { name: "Keep my plan" }));
      const said = (await screen.findByRole("alertdialog")).textContent;
      cleanup();
      return said;
    };
    expect(await text("Switch to Pro?")).toContain("plan: enterprise, seats: 5");
    expect(await text((p: { plan: string }) => `Change to ${p.plan}?`)).not.toContain("seats");
  });
  it("is not asked, and nothing is sent, when a value it points at is not there", async () => {
    const handler = vi.fn();
    const seen: unknown[] = [];
    const c = show(button({ id: { path: "/order/id" } }), { data: {}, actions: { change: { handler } }, onDiagnostic: (d) => seen.push((d as { code: string }).code) });
    fireEvent.click(await screen.findByRole("button", { name: "Keep my plan" }));
    await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
    expect(handler).not.toHaveBeenCalled();
    expect(c.textContent).toContain("This action could not be sent.");
    expect(seen).toContain("action.rejected");
  });
});
