/** Faults found by the 16 Dec 2026 review, each as a reader or a developer would meet it. */
import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { createEngineStore, defaultCatalog, ParergonMessage, ParergonProvider, registryFromCatalog, type Diagnostic } from "../src/index.js";

const show = (type: string, props: object, data: object) => {
  const problems: Diagnostic[] = [];
  const ui = render(
    <ParergonProvider onDiagnostic={(d) => problems.push(d)}>
      <ParergonMessage message={{ id: "m", parts: [{ type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: "n", nodes: { n: { id: "n", type, props } } } }] } as never} data={data} />
    </ParergonProvider>,
  );
  return { ...ui, problems };
};

it("tells the provider about a streamed refusal", () => {
  const onDiagnostic = vi.fn();
  const registry = registryFromCatalog(defaultCatalog);
  const store = createEngineStore({ registry, policy: { actions: [] } });
  const event = (seq: number, type: string, rest: object = {}) => ({ v: 1, messageId: "m", streamId: "s", seq, type, ...rest });
  store.dispatch([event(0, "message.start"), event(1, "surface.snapshot", { surface: { id: "s", revision: 0, rootId: "n", nodes: { n: { id: "n", type: "Kpi", props: { label: "Revenue", value: 9 } } } } })]);
  render(<ParergonProvider onDiagnostic={onDiagnostic}><ParergonMessage store={store} messageId="m" /></ParergonProvider>);
  expect(onDiagnostic.mock.calls.map(([d]) => (d as Diagnostic).code)).toContain("binding.required");
});

it("names the prop that is wrong, and never shows the word undefined", () => {
  const { container, problems } = show("Kpi", { title: "Revenue", value: { path: "/n" } }, { n: 5 });
  expect(container.textContent).not.toMatch(/undefined/);
  expect(problems.map((d) => d.message).join()).toMatch(/label/);
});

it("writes dates out, and leaves what only looks like one alone", () => {
  const rows = [{ day: "2026-03-05", ref: "2026-03", odd: "2026-02-31" }];
  show("Table", { caption: "Orders", rows: { path: "/rows" }, columns: [{ key: "day", label: "Day" }, { key: "ref", label: "Ref" }, { key: "odd", label: "Odd" }] }, { rows });
  expect([...document.querySelectorAll("tbody :is(th, td)")].map((c) => c.textContent)).toEqual(["Mar 5, 2026", "2026-03", "2026-02-31"]);
});

it("says why a chart is a table", () => {
  show("LineChart", { title: "Revenue", data: { path: "/rows" }, x: "month", y: ["v"] }, { rows: [{ month: "2026-03", v: 1 }] });
  expect(screen.getByText("A table, because a line needs two points.")).toBeTruthy();
  expect(screen.getByRole("rowheader", { name: "Mar 2026" })).toBeTruthy();
});

it("names every bar, however long the names are", () => {
  const rows = ["Northwind Industrial Holdings", "Contoso International Logistics", "Fabrikam", "Adventure Works Cycles"].map((name, i) => ({ name, v: i + 1 }));
  const { container } = show("BarChart", { title: "Sales", data: { path: "/rows" }, x: "name", y: ["v"] }, { rows });
  expect([...container.querySelectorAll(".prg-axes text.prg-tick")].map((t) => t.textContent!.slice(0, 5))).toEqual(["North", "Conto", "Fabri", "Adven"]);
});

it("opens with the answer in a sentence, then the figures, then the rest of the words", () => {
  const { container } = render(<ParergonProvider><ParergonMessage message={{ id: "m", parts: [{ type: "text", id: "t", text: "Three are late.\n\nThe oldest is a week over." }] }} data={{ late: 3 }} descriptors={[{ path: "/late", kind: "metric", label: "Late orders" }]} /></ParergonProvider>);
  const at = ["Three are late.", "Late orders", "The oldest is"].map((words) => container.textContent!.indexOf(words));
  expect(at).toEqual([...at].sort((a, b) => a - b));
  expect(at[0]).toBeGreaterThanOrEqual(0);
});
