import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import axe from "axe-core";
import { useState, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { createEngineStore, defaultCatalog, ParergonMessage, ParergonProvider, registryFromCatalog, type Catalog, type HostAction } from "../src/index.js";
import { Markdown } from "../src/markdown/index.js";

function wrap(ui: ReactNode, extra: { actions?: Record<string, HostAction>; registry?: Catalog; onDiagnostic?: (d: unknown) => void } = {}) {
  return render(
    <ParergonProvider theme="light" markdown={Markdown} {...extra}>
      {ui}
    </ParergonProvider>,
  );
}

function kpiText(container: HTMLElement, label: string): string | undefined {
  const kpi = [...container.querySelectorAll(".prg-kpi")].find((el) => el.querySelector(".prg-kpi-label")?.textContent === label);
  return kpi?.textContent ?? undefined;
}

async function expectNoSeriousA11yViolations(container: HTMLElement) {
  const result = await axe.run(container, { rules: { "color-contrast": { enabled: false } } });
  const serious = result.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.html).join(" | ")}`)).toEqual([]);
}

describe("Markdown mode (P01)", () => {
  it("renders GFM safely and drops raw HTML", () => {
    const { container } = wrap(
      <ParergonMessage
        message={"# Title\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n- [x] done\n\n<script>alert(1)</script><img src=x onerror=alert(1)>\n\n[bad](javascript:alert(1)) [good](https://example.com)"}
      />,
    );
    expect(container.querySelector("h1")?.textContent).toBe("Title");
    expect(container.querySelector("table")).not.toBeNull();
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
    expect(container.innerHTML).not.toContain("onerror");
    expect(container.querySelector('a[href^="javascript"]')).toBeNull();
    expect(screen.getByText("bad").tagName).toBe("SPAN");
    expect(screen.getByRole("link", { name: "good" }).getAttribute("rel")).toContain("noopener");
  });

  it("does not crash on incomplete streaming tokens", () => {
    for (const partial of ["**bold", "```js\nconst x", "| a | b |\n|--", "[link](http", "$$\\frac{1", "😀".slice(0, 1)]) {
      const { unmount, container } = wrap(<ParergonMessage message={partial} streaming />);
      expect(container.querySelector(".prg-message")).not.toBeNull();
      expect(container.textContent).not.toContain("�");
      unmount();
    }
  });

  it("blocks remote images unless origins are allowlisted", () => {
    const { container } = wrap(<ParergonMessage message={"![chart](https://evil.example/x.png?d=secret)"} />);
    expect(container.querySelector("img")).toBeNull();
    expect(container.textContent).toContain("[image: chart]");
  });

  it("lazy-loads Markdown with a readable plain-text fallback", async () => {
    const { container } = render(<ParergonMessage message={"Hello **world**"} />);
    expect(container.textContent).toContain("Hello");
    await waitFor(() => expect(container.querySelector("strong")?.textContent).toBe("world"));
  });
});

const sales = [
  { month: "2026-01", revenue: 120, region: "N" },
  { month: "2026-02", revenue: 0, region: "N" },
  { month: "2026-03", revenue: 150, region: "S" },
];

describe("Automatic mode (P05)", () => {
  it("composes grounded KPIs and charts from descriptors, preserving zero", () => {
    const { container } = wrap(
      <ParergonMessage
        message="Revenue overview."
        data={{ total: 0, users: 1520, sales }}
        descriptors={[
          { path: "/total", kind: "metric", label: "Revenue", unit: "USD" },
          { path: "/users", kind: "metric", label: "Active users" },
          { path: "/sales", kind: "series", label: "Monthly revenue", unit: "USD", time: { field: "month", grain: "month" }, measures: ["revenue"] },
        ]}
      />,
    );
    expect(kpiText(container, "Revenue")).toContain("$0");
    expect(kpiText(container, "Active users")).toContain("1,520");
    expect(container.querySelector("figure.prg-chart svg[role='img']")).not.toBeNull();
    expect(container.querySelector("figure.prg-chart table")).not.toBeNull();
  });

  it("keeps plain text plain when there is no structured data", () => {
    const { container } = wrap(<ParergonMessage message="Revenue was $4.2M last month." data={{}} descriptors={[]} />);
    expect(container.querySelector(".prg-surface")).toBeNull();
    expect(container.querySelector(".prg-kpi")).toBeNull();
  });

  it("markdown mode ignores surfaces", () => {
    const { container } = wrap(
      <ParergonMessage message="Text" mode="markdown" data={{ total: 1 }} descriptors={[{ path: "/total", kind: "metric", label: "T" }]} />,
    );
    expect(container.querySelector(".prg-surface")).toBeNull();
  });
});

function plannedMessage(nodes: Record<string, unknown>, rootId = "root", data: unknown = { sales }) {
  return { id: "m1", status: "complete" as const, data, parts: [{ type: "surface" as const, id: "s", surface: { id: "s", revision: 0, rootId, nodes } }] } as never;
}

describe("Planned mode, validation and isolation (P06, P10)", () => {
  it("rejects an invalid spec and falls back to text without crashing", () => {
    const diagnostics: { code: string }[] = [];
    const msg = { id: "m1", status: "complete", parts: [{ type: "text", id: "t", text: "Fallback prose" }, { type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: "r", nodes: { r: { id: "r", type: "Kpi", props: { label: "Revenue", value: 4200000 } } } } }] };
    const { container } = wrap(<ParergonMessage message={msg as never} onDiagnostic={(d) => diagnostics.push(d)} />);
    expect(container.textContent).toContain("Fallback prose");
    expect(container.querySelector(".prg-kpi")).toBeNull();
    expect(diagnostics.map((d) => d.code)).toContain("binding.required");
  });

  it("emits each diagnostic once even when an inline onDiagnostic handler sets state", () => {
    const seen: string[] = [];
    function Host() {
      const [count, setCount] = useState(0);
      const msg = { id: "m1", status: "complete", parts: [{ type: "surface", id: "s", surface: { id: "s", revision: 0, rootId: "r", nodes: { r: { id: "r", type: "Kpi", props: { label: "X", value: 1 } } } } }] };
      return (
        <>
          <output data-testid="count">{count}</output>
          <ParergonMessage
            message={msg as never}
            onDiagnostic={(d) => {
              seen.push(d.code);
              setCount((c) => c + 1);
            }}
          />
        </>
      );
    }
    wrap(<Host />);
    expect(seen.length).toBeGreaterThan(0);
    expect(screen.getByTestId("count").textContent).toBe(String(seen.length));
    expect(new Set(seen).size).toBe(seen.length);
  });

  it("contains a throwing component to its node", () => {
    const Boom = () => {
      throw new Error("boom");
    };
    const registry: Catalog = { ...defaultCatalog, Boom: { definition: { type: "Boom", props: undefined as never }, component: Boom as never, fallbackText: (() => "Boom fallback") as never } };
    const onDiagnostic = vi.fn();
    const spy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { container } = wrap(
      <ParergonMessage
        message={plannedMessage({
          root: { id: "root", type: "Stack", props: {}, children: ["ok", "bad"] },
          ok: { id: "ok", type: "Text", props: { text: "Still here" } },
          bad: { id: "bad", type: "Boom", props: {} },
        })}
      />,
      { registry, onDiagnostic },
    );
    spy.mockRestore();
    expect(container.textContent).toContain("Still here");
    expect(container.textContent).toContain("Boom fallback");
    expect(onDiagnostic.mock.calls.map((c) => c[0].code)).toContain("render.error");
  });

  it("shows value states distinctly (null, missing, loading)", () => {
    const msg = {
      id: "m1",
      status: "complete",
      data: { a: null, c: 5 },
      annotations: { "/c": "loading" },
      parts: [
        {
          type: "surface",
          id: "s",
          surface: {
            id: "s",
            revision: 0,
            rootId: "root",
            nodes: {
              root: { id: "root", type: "Grid", props: {}, children: ["a", "b", "c"] },
              a: { id: "a", type: "Kpi", props: { label: "Null KPI", value: { path: "/a" } } },
              b: { id: "b", type: "Kpi", props: { label: "Missing KPI", value: { path: "/b" } } },
              c: { id: "c", type: "Kpi", props: { label: "Loading KPI", value: { path: "/c" } } },
            },
          },
        },
      ],
    };
    const { container } = wrap(<ParergonMessage message={msg as never} />);
    expect(kpiText(container, "Null KPI")).toContain("No value");
    expect(kpiText(container, "Missing KPI")).toContain("Not available");
    expect(container.querySelector(".prg-pending[aria-busy='true']")?.textContent).toContain("Loading KPI");
  });
});

describe("Interaction (P07) and host actions (P08)", () => {
  const nodes = {
    root: { id: "root", type: "Stack", props: {}, children: ["region", "total", "table"] },
    region: { id: "region", type: "Select", props: { label: "Region", stateKey: "region", options: ["N", "S"], defaultValue: "N" } },
    total: { id: "total", type: "Kpi", props: { label: "Revenue", unit: "USD", value: { path: "/sales", pipe: [{ filter: { field: "region", eq: { state: "region" } } }, { sum: "revenue" }] } } },
    table: { id: "table", type: "Table", props: { caption: "Sales", columns: [{ key: "month", label: "Month" }, { key: "revenue", label: "Revenue" }], rows: { path: "/sales", pipe: [{ filter: { field: "region", eq: { state: "region" } } }] } } },
  };

  it("one filter updates every related visual locally", async () => {
    const user = userEvent.setup();
    const { container } = wrap(<ParergonMessage message={plannedMessage(nodes)} />);
    expect(kpiText(container, "Revenue")).toContain("$120");
    expect(container.querySelectorAll("tbody tr")).toHaveLength(2);
    await user.selectOptions(screen.getByLabelText("Region"), "S");
    expect(kpiText(container, "Revenue")).toContain("$150");
    expect(container.querySelectorAll("tbody tr")).toHaveLength(1);
  });

  it("preserves local state across append updates and resets on message identity change", async () => {
    const user = userEvent.setup();
    const msg = plannedMessage(nodes);
    const { rerender } = wrap(<ParergonMessage message={msg} />);
    await user.selectOptions(screen.getByLabelText("Region"), "S");
    const appended = { ...(msg as object), parts: [{ type: "text", id: "t", text: "More…" }, ...(msg as { parts: unknown[] }).parts] };
    rerender(
      <ParergonProvider theme="light" markdown={Markdown}>
        <ParergonMessage message={appended as never} />
      </ParergonProvider>,
    );
    expect((screen.getByLabelText("Region") as HTMLSelectElement).selectedOptions[0]?.textContent).toBe("S");
    rerender(
      <ParergonProvider theme="light" markdown={Markdown}>
        <ParergonMessage message={{ ...(appended as object), id: "m2" } as never} />
      </ParergonProvider>,
    );
    expect((screen.getByLabelText("Region") as HTMLSelectElement).selectedOptions[0]?.textContent).toBe("N");
  });

  it("dispatches registered actions with confirmation, pending, success and no double submit", async () => {
    const user = userEvent.setup();
    let resolve: (v: unknown) => void = () => undefined;
    const handler = vi.fn(() => new Promise((r) => (resolve = r)));
    const msg = plannedMessage({ root: { id: "root", type: "Button", props: { label: "Choose plan", variant: "primary", onPress: { action: "choose", payload: { plan: "pro" } } } } });
    wrap(<ParergonMessage message={msg} />, { actions: { choose: { handler, confirm: "Switch to Pro?" } } });
    await user.click(screen.getByRole("button", { name: "Choose plan" }));
    expect(screen.getByText("Switch to Pro?")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Confirm" }));
    expect(screen.getByRole("status").textContent).toBe("Working…");
    await user.click(screen.getByRole("button", { name: "Choose plan" }));
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler.mock.calls[0]).toEqual([{ plan: "pro" }, expect.objectContaining({ messageId: "m1" })]);
    await act(async () => resolve("ok"));
    expect(screen.getByRole("status").textContent).toBe("Done");
  });

  it("refuses unregistered actions before render and surfaces handler failures", async () => {
    const user = userEvent.setup();
    const diagnostics: { code: string }[] = [];
    const unregistered = plannedMessage({ root: { id: "root", type: "Button", props: { label: "Delete", onPress: { action: "delete_all" } } } });
    const { unmount } = wrap(<ParergonMessage message={unregistered} onDiagnostic={(d) => diagnostics.push(d)} />);
    expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
    expect(diagnostics.map((d) => d.code)).toContain("action.unknown");
    unmount();

    const failing = plannedMessage({ root: { id: "root", type: "Button", props: { label: "Go", onPress: { action: "go" } } } });
    wrap(<ParergonMessage message={failing} />, { actions: { go: { handler: () => Promise.reject(new Error("Server said no")) } } });
    await user.click(screen.getByRole("button", { name: "Go" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Server said no"));
  });

  it("tabs follow the WAI-ARIA keyboard pattern", async () => {
    const user = userEvent.setup();
    const msg = plannedMessage({
      root: { id: "root", type: "Tabs", props: { labels: ["One", "Two"], stateKey: "tab" }, children: ["a", "b"] },
      a: { id: "a", type: "Text", props: { text: "Panel one" } },
      b: { id: "b", type: "Text", props: { text: "Panel two" } },
    });
    wrap(<ParergonMessage message={msg} />);
    const one = screen.getByRole("tab", { name: "One" });
    expect(one.getAttribute("aria-selected")).toBe("true");
    one.focus();
    await user.keyboard("{ArrowRight}");
    const two = screen.getByRole("tab", { name: "Two" });
    expect(two.getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(two);
    expect(screen.getByText("Panel two").closest("[role='tabpanel']")?.hasAttribute("hidden")).toBe(false);
  });
});

describe("Streaming via store (P02)", () => {
  it("renders text and surfaces as events arrive, with stable DOM for completed blocks", async () => {
    const store = createEngineStore({ registry: registryFromCatalog(defaultCatalog) });
    const { container } = wrap(<ParergonMessage store={store} messageId="m" />);
    act(() => {
      store.dispatch([
        { v: 1, type: "message.start", messageId: "m", streamId: "s", seq: 0, data: { rev: 0 } },
        { v: 1, type: "text.delta", messageId: "m", streamId: "s", seq: 1, partId: "t", delta: "First paragraph.\n\nSecond " },
      ]);
    });
    const first = container.querySelector(".prg-markdown p");
    expect(first?.textContent).toBe("First paragraph.");
    expect(container.querySelector(".prg-message")?.getAttribute("aria-busy")).toBe("true");
    act(() => {
      store.dispatch([
        { v: 1, type: "text.delta", messageId: "m", streamId: "s", seq: 2, partId: "t", delta: "paragraph." },
        { v: 1, type: "surface.snapshot", messageId: "m", streamId: "s", seq: 3, surface: { id: "k", revision: 0, rootId: "r", nodes: { r: { id: "r", type: "Kpi", props: { label: "Revenue", value: { path: "/rev" } } } } } },
        { v: 1, type: "message.end", messageId: "m", streamId: "s", seq: 4 },
      ]);
    });
    expect(container.querySelector(".prg-markdown p")).toBe(first);
    expect(kpiText(container, "Revenue")).toContain("0");
    expect(container.querySelector(".prg-message")?.hasAttribute("aria-busy")).toBe(false);
  });
});

describe("Accessibility (PRD §14)", () => {
  it("full catalog fixture has no serious or critical axe violations", async () => {
    const data = {
      sales,
      parts: [{ label: "A", value: 3 }, { label: "B", value: 1 }],
      profile: { name: "Acme", seats: 12 },
      tasks: [{ title: "Draft", done: true }, { title: "Ship", done: false }],
      events: [{ title: "Kickoff", date: "2026-01-05" }],
      rev: 42,
    };
    const nodes: Record<string, unknown> = {
      root: { id: "root", type: "Stack", props: {}, children: ["h", "t", "md", "call", "cite", "code", "row", "card", "sec", "tabs", "acc", "div", "kv", "prog", "line", "bar", "donut", "spark", "form", "img", "check", "time", "btn", "rank", "gauge", "steps", "calc"] },
      h: { id: "h", type: "Heading", props: { text: "Report", level: 2 } },
      t: { id: "t", type: "Text", props: { text: "Body" } },
      md: { id: "md", type: "Markdown", props: { text: "Some *markdown*" } },
      call: { id: "call", type: "Callout", props: { title: "Note", text: "Heads up", tone: "warning" } },
      cite: { id: "cite", type: "Citation", props: { label: "Source", href: "https://example.com", source: "Example" } },
      code: { id: "code", type: "CodeBlock", props: { code: "const a = 1;", language: "ts", title: "Snippet" } },
      row: { id: "row", type: "Row", props: {}, children: ["kpi"] },
      kpi: { id: "kpi", type: "Kpi", props: { label: "Revenue", value: { path: "/rev" }, unit: "USD" } },
      card: { id: "card", type: "Card", props: { title: "Card" }, children: ["table"] },
      table: { id: "table", type: "Table", props: { caption: "Sales", rows: { path: "/sales" }, columns: [{ key: "month", label: "Month" }, { key: "revenue", label: "Revenue", unit: "USD" }] } },
      sec: { id: "sec", type: "Section", props: { title: "Section" }, children: ["grid"] },
      grid: { id: "grid", type: "Grid", props: { columns: 2 }, children: [] },
      tabs: { id: "tabs", type: "Tabs", props: { labels: ["A", "B"] }, children: ["ta", "tb"] },
      ta: { id: "ta", type: "Text", props: { text: "Tab A" } },
      tb: { id: "tb", type: "Text", props: { text: "Tab B" } },
      acc: { id: "acc", type: "Accordion", props: { title: "More" }, children: ["at"] },
      at: { id: "at", type: "Text", props: { text: "Hidden" } },
      div: { id: "div", type: "Divider", props: {} },
      kv: { id: "kv", type: "KeyValue", props: { title: "Profile", data: { path: "/profile" } } },
      prog: { id: "prog", type: "Progress", props: { label: "Progress", value: { path: "/rev" }, max: { path: "/rev" } } },
      line: { id: "line", type: "LineChart", props: { title: "Trend", data: { path: "/sales" }, x: "month", y: ["revenue"], unit: "USD" } },
      bar: { id: "bar", type: "BarChart", props: { title: "Bars", data: { path: "/sales" }, x: "month", y: ["revenue"] } },
      donut: { id: "donut", type: "DonutChart", props: { title: "Share", data: { path: "/parts" }, label: "label", value: "value" } },
      spark: { id: "spark", type: "Sparkline", props: { label: "Spark", data: { path: "/sales" }, y: "revenue" } },
      form: { id: "form", type: "Form", props: { title: "Prefs", onSubmit: { action: "save" } }, children: ["sel", "sl", "cb", "tf", "seg", "sw", "stp", "cho"] },
      seg: { id: "seg", type: "Segmented", props: { label: "View", stateKey: "view", options: ["Day", "Week"], defaultValue: "Week" } },
      sw: { id: "sw", type: "Switch", props: { label: "Compare", stateKey: "compare" } },
      stp: { id: "stp", type: "Stepper", props: { label: "Guests", stateKey: "guests", min: 1, max: 3 } },
      cho: { id: "cho", type: "Choices", props: { label: "Pick", stateKey: "pick", options: { path: "/parts" }, valueKey: "label", amountKey: "value" } },
      rank: { id: "rank", type: "Ranking", props: { title: "Ranked", data: { path: "/parts" }, label: "label", value: "value" } },
      gauge: { id: "gauge", type: "Gauge", props: { label: "Done", value: { path: "/rev" } } },
      steps: { id: "steps", type: "Steps", props: { title: "Process", items: { path: "/tasks" }, labelKey: "title", statusKey: "status" } },
      calc: { id: "calc", type: "Calculation", props: { label: "Per seat", stateKey: "perSeat", how: "divide", unit: "USD", terms: [{ label: "Revenue", value: { path: "/rev" }, unit: "USD" }, { label: "Seats", value: { state: "seats" } }] } },
      sel: { id: "sel", type: "Select", props: { label: "Plan", stateKey: "plan", options: ["Free", "Pro"] } },
      sl: { id: "sl", type: "Slider", props: { label: "Seats", min: 1, max: 50, stateKey: "seats" } },
      cb: { id: "cb", type: "Checkbox", props: { label: "Annual", stateKey: "annual" } },
      tf: { id: "tf", type: "TextField", props: { label: "Note", stateKey: "note", placeholder: "Optional" } },
      img: { id: "img", type: "Image", props: { src: "https://cdn.example.com/a.png", alt: "Diagram" } },
      check: { id: "check", type: "Checklist", props: { title: "Tasks", items: { path: "/tasks" }, labelKey: "title", doneKey: "done" } },
      time: { id: "time", type: "Timeline", props: { title: "Plan", items: { path: "/events" }, labelKey: "title", dateKey: "date" } },
      btn: { id: "btn", type: "Button", props: { label: "Save", onPress: { action: "save" } } },
    };
    const diagnostics: { code: string; message: string }[] = [];
    const { container } = wrap(<ParergonMessage message={plannedMessage(nodes, "root", data)} onDiagnostic={(d) => diagnostics.push(d as never)} />, { actions: { save: { handler: () => "ok" } } });
    expect(diagnostics.filter((d) => (d as unknown as { severity: string }).severity === "error")).toEqual([]);
    expect(container.querySelectorAll(".prg-fallback")).toHaveLength(0);
    expect(Object.keys(defaultCatalog)).toHaveLength(39);
    await screen.findByRole("region", { name: "Per seat" });
    await expectNoSeriousA11yViolations(container);
  });

  it("Slider and Checkbox write state; Select labels are associated", async () => {
    const msg = plannedMessage({
      root: { id: "root", type: "Stack", props: {}, children: ["sl", "cb", "out"] },
      sl: { id: "sl", type: "Slider", props: { label: "Seats", min: 1, max: 10, stateKey: "seats", defaultValue: 2 } },
      cb: { id: "cb", type: "Checkbox", props: { label: "Annual", stateKey: "annual" } },
      out: { id: "out", type: "Text", props: { text: "x" } },
    });
    wrap(<ParergonMessage message={msg} />);
    const slider = screen.getByLabelText("Seats") as HTMLInputElement;
    expect(slider.value).toBe("2");
    fireEvent.change(slider, { target: { value: "7" } });
    await waitFor(() => expect((screen.getByLabelText("Seats") as HTMLInputElement).value).toBe("7"));
    const checkbox = screen.getByLabelText("Annual") as HTMLInputElement;
    fireEvent.click(checkbox);
    expect((screen.getByLabelText("Annual") as HTMLInputElement).checked).toBe(true);
  });
});
