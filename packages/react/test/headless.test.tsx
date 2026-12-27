/** Answers drawn by an app's own components: everything but the looks is the engine's. */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, expectTypeOf, it, vi } from "vitest";
import { createAnswer, formatCell, stateOf, type OwnComponents, type StandardProps } from "../src/headless.js";
import { describeData } from "../src/describe.js";
import { createEngineStore, defaultCatalog, defineComponent, ParergonMessage, ParergonProvider, replaceComponents, s, type Diagnostic, type NormalizedMessageInput } from "../src/index.js";

afterEach(cleanup);

const Table: NonNullable<OwnComponents["Table"]> = ({ props }) => (
  <table>
    <caption>{props.caption}</caption>
    <tbody>
      {(props.rows ?? []).map((row, i) => (
        <tr key={i}>{props.columns.map((c) => <td key={c.key}>{formatCell((row as Record<string, unknown>)[c.key], c.unit)}</td>)}</tr>
      ))}
    </tbody>
  </table>
);
const Kpi: NonNullable<OwnComponents["Kpi"]> = ({ props, node }) => <output data-state={stateOf(node, "/value")}>{`${props.label}: ${formatCell(props.value, props.unit)}`}</output>;
const result = { total: 1234, months: [{ month: "2026-01", revenue: 400 }, { month: "2026-02", revenue: 500 }, { month: "2026-03", revenue: 334 }] };
const surface = (nodes: object, rootId = "a"): NormalizedMessageInput => ({ id: "m", parts: [{ type: "surface", id: "s", surface: { id: "s", revision: 0, rootId, nodes } }] }) as NormalizedMessageInput;

describe("createAnswer", () => {
  it("draws automatic layout with your components, and nothing of ours around them", () => {
    const Answer = createAnswer({ components: { Table, Kpi, LineChart: ({ props }) => <svg aria-label={props.title} data-points={props.data.length} data-y={props.y.join()} /> } });
    const { container } = render(<Answer data={result} descriptors={describeData(result)} message="Up a little." />);
    expect(screen.getByText(/1,234/).tagName).toBe("OUTPUT");
    expect(container.querySelector("svg")).toHaveProperty("dataset", expect.objectContaining({ points: "3", y: "revenue" }));
    expect(container.innerHTML).not.toMatch(/prg-|data-prg|data-parergon|class=/);
  });

  const cases: Record<string, object> = {
    line: result,
    "bars and facts": { byTeam: [{ team: "A", won: 3, lost: 9 }, { team: "B", won: 5, lost: 7 }], owner: { name: "Ada", seats: 42 } },
    share: { spendByCategory: [{ category: "Rent", amount: 700 }, { category: "Food", amount: 312 }] },
    checklist: { tasks: [{ task: "Book", done: true }, { task: "Pack", done: false }] },
    timeline: { events: [{ event: "Kickoff", date: "2026-02-03" }, { event: "Launch", date: "2026-05-09" }] },
  };
  it.each(Object.entries(cases))("says everything as a table when only a table is connected: %s", (_, data) => {
    const Answer = createAnswer({ components: { Table } });
    const { container } = render(<Answer data={data} descriptors={describeData(data)} />);
    const figures: unknown[] = [];
    JSON.stringify(data, (_key, v) => (typeof v === "number" && figures.push(v), v));
    // With a comma or without: only one with a unit has it.
    for (const n of figures) expect([formatCell(n), String(n)].some((said) => container.textContent!.includes(said)), String(n)).toBe(true);
    expect(container.querySelectorAll("table").length).toBeGreaterThan(0);
    expect(container.textContent).not.toMatch(/undefined|NaN|\[object/);
  });

  it("keeps every column, and an empty value apart from a zero, when a chart is not connected", () => {
    const data = { currency: "USD", monthly: [{ month: "2026-01", revenue: 42000.5, refunds: 1200 }, { month: "2026-02", revenue: 38000, refunds: null }, { month: "2026-03", revenue: 51000, refunds: 0 }] };
    const Only = createAnswer({ components: { Table: ({ props }) => <pre>{JSON.stringify([props.columns, props.rows])}</pre> } });
    const html = render(<Only message="" data={data} descriptors={describeData(data)} />).container.textContent!;
    for (const said of ["revenue", "refunds", "42000.5", "1200", "null", '"refunds":0', "2026-02"]) expect(html).toContain(said);
  });

  it("says rows once when both a chart and its table would be tables, and twice when the chart is connected", () => {
    const data = { invoices: [{ customer: "Harbor", due_date: "2026-07-04", amount_usd: 18400 }, { customer: "Lind", due_date: "2026-07-11", amount_usd: 9250 }] };
    const One = createAnswer({ components: { Table } });
    const { container, unmount } = render(<One data={data} descriptors={describeData(data)} />);
    expect([...container.querySelectorAll("caption")].map((c) => c.textContent)).toEqual(["Invoices"]);
    expect(container.textContent).toContain("Jul 4, 2026");
    unmount();
    const Both = createAnswer({ components: { Table, BarChart: ({ props }) => <b>{props.title}</b> } });
    render(<Both data={data} descriptors={describeData(data)} />);
    expect(screen.getByText("Invoices").tagName).toBe("B");
    expect(screen.getByText("Every customer").tagName).toBe("CAPTION");
  });

  it("chooses the same layout as the styled message", () => {
    const seen = (node: string[]) => (type: string) => ({ children }: { children: readonly React.ReactNode[] }) => (node.push(type), <>{children}</>);
    for (const data of Object.values(cases)) {
      const ours: string[] = [];
      const theirs: string[] = [];
      const all = (log: string[]) => Object.fromEntries(Object.keys(defaultCatalog).map((type) => [type, seen(log)(type)])) as unknown as Required<OwnComponents>;
      const Answer = createAnswer({ components: all(ours) });
      render(<Answer data={data} descriptors={describeData(data)} />);
      render(<ParergonProvider registry={replaceComponents(defaultCatalog, all(theirs))}><ParergonMessage data={data} descriptors={describeData(data)} /></ParergonProvider>);
      expect(ours).toEqual(theirs);
      expect(ours.length).toBeGreaterThan(0);
    }
  });

  it("still refuses a figure the model wrote itself", () => {
    const report = vi.fn<(d: Diagnostic) => void>();
    const Answer = createAnswer({ components: { Table, Kpi } });
    render(<Answer message={surface({ a: { id: "a", type: "Kpi", props: { label: "Revenue", value: 9_000_000 } } })} onDiagnostic={report} />);
    expect(screen.queryByText(/9,000,000/)).toBeNull();
    expect(screen.getByText("Part of this answer could not be shown.")).toBeTruthy();
    expect(report).toHaveBeenCalled();
  });

  it("refuses a type that is not connected and that no table can stand for", () => {
    const Answer = createAnswer({ components: { Table } });
    render(<Answer message={surface({ a: { id: "a", type: "Button", props: { label: "Pay", onPress: { action: "pay" } } } })} actions={{ pay: { handler: () => 1 } }} />);
    expect(screen.queryByText("Pay")).toBeNull();
    expect(Object.keys(Answer.catalog)).toEqual(["Table"]);
  });

  it("contains a component that throws, and says so in your words", () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const report = vi.fn<(d: Diagnostic) => void>();
    const Answer = createAnswer({ components: { Table, Kpi: () => { throw new Error("no"); } }, Problem: ({ text }) => <b>{text}</b> });
    render(<Answer message={{ id: "m", parts: [{ type: "text", id: "t", text: "Still here." }, ...surface({ a: { id: "a", type: "Kpi", props: { label: "Seats", value: { path: "/n" } } } }).parts!] } as NormalizedMessageInput} data={{ n: 4 }} onDiagnostic={report} />);
    expect(screen.getByText("Seats: this could not be shown.").tagName).toBe("B");
    expect(screen.getByText("Still here.")).toBeTruthy();
    expect(report.mock.calls.map(([d]) => d.code)).toEqual(["render.error"]);
    vi.restoreAllMocks();
  });

  it("runs your actions and keeps local state for your controls", async () => {
    const save = vi.fn();
    const Answer = createAnswer({
      components: {
        Table,
        Kpi,
        Stack: ({ children }) => <section>{children}</section>,
        Checkbox: ({ props, state }) => <input type="checkbox" aria-label={props.label} checked={state.get(props.stateKey) === true} onChange={(e) => state.set(props.stateKey, e.target.checked)} />,
        Button: ({ props, action }) => <button onClick={action("onPress").run}>{`${props.label} ${action("onPress").state.status}`}</button>,
      },
    });
    render(<Answer message={surface({ a: { id: "a", type: "Stack", props: {}, children: ["c", "b"] }, c: { id: "c", type: "Checkbox", props: { label: "Alerts", stateKey: "on" } }, b: { id: "b", type: "Button", props: { label: "Save", onPress: { action: "save" } } } })} actions={{ save: { handler: save } }} />);
    fireEvent.click(screen.getByLabelText("Alerts"));
    expect(screen.getByLabelText<HTMLInputElement>("Alerts").checked).toBe(true);
    await act(async () => fireEvent.click(screen.getByText("Save idle")));
    expect(save).toHaveBeenCalledOnce();
    expect(screen.getByText("Save success")).toBeTruthy();
  });

  it("streams: only what changed is drawn again, and what is coming is said", () => {
    let drawn = 0;
    const Answer = createAnswer({ components: { Table, Stack: ({ children }) => <div>{children}</div>, Kpi: (p) => (drawn++, <Kpi {...p} />) } });
    const store = createEngineStore({ registry: Answer.registry });
    let seq = 0;
    const send = (event: object) => act(() => void store.dispatch([{ v: 1, messageId: "m", streamId: "s", seq: seq++, ...event } as never]));
    render(<Answer store={store} messageId="m" data={{ a: 1, b: 2 }} />);
    send({ type: "message.start", data: { a: 1, b: 2 } });
    send({ type: "surface.snapshot", surface: { id: "s", revision: 0, rootId: "r", nodes: { r: { id: "r", type: "Stack", props: {}, children: ["x", "y"] }, x: { id: "x", type: "Kpi", props: { label: "A", value: { path: "/a" } } }, y: { id: "y", type: "Kpi", props: { label: "B", value: { path: "/b" } } } } } });
    expect(store.getDiagnostics("m")).toEqual([]);
    expect(screen.getByText("A: 1")).toBeTruthy();
    const before = drawn;
    send({ type: "text.delta", partId: "t", delta: "More words." });
    expect(screen.getByText("More words.")).toBeTruthy();
    expect(drawn).toBe(before);
  });

  it("says where figures come from, and renders the same on a server", () => {
    const Answer = createAnswer({ components: { Table, Kpi }, Source: ({ text }) => <cite>{text}</cite> });
    const app = <Answer data={{ total: 5 }} descriptors={[{ path: "/total", kind: "metric", label: "Total", provenance: { source: "Ledger" } }]} />;
    const html = renderToString(app);
    expect(html).toContain("<cite>Source: Ledger</cite>");
    const box = document.createElement("div");
    box.innerHTML = html;
    const complain = vi.spyOn(console, "error").mockImplementation(() => undefined);
    render(app, { container: box, hydrate: true });
    expect(complain).not.toHaveBeenCalled();
    expect(box.innerHTML).toBe(html);
    complain.mockRestore();
  });

  it("takes components of your own", () => {
    const Seats = defineComponent<{ taken: number }>({ definition: { type: "Seats", props: s.object({ taken: s.number() }), bindable: ["taken"], requiresBinding: ["taken"] }, component: ({ props }) => <i>{props.taken} taken</i> });
    const Answer = createAnswer({ components: { Table }, catalog: { Seats } });
    render(<Answer message={surface({ a: { id: "a", type: "Seats", props: { taken: { path: "/n" } } } })} data={{ n: 21 }} />);
    expect(screen.getByText("21 taken")).toBeTruthy();
  });
});

describe("replaceComponents", () => {
  it("draws a type your way and keeps its rules", () => {
    const catalog = replaceComponents(defaultCatalog, { Kpi });
    expect(catalog["Kpi"]!.definition).toBe(defaultCatalog["Kpi"]!.definition);
    render(<ParergonProvider registry={catalog}><ParergonMessage data={{ total: 5 }} descriptors={[{ path: "/total", kind: "metric", label: "Total" }]} /></ParergonProvider>);
    expect(screen.getByText("Total: 5").tagName).toBe("OUTPUT");
  });
  it("names a type the catalog does not have", () => {
    expect(() => replaceComponents({}, { Kpi })).toThrow(/no "Kpi"/);
  });
  it("types each component by what it will be given", () => {
    expectTypeOf<StandardProps<"Kpi">["value"]>().toEqualTypeOf<number | null | undefined>();
    expectTypeOf<StandardProps<"Kpi">["label"]>().toEqualTypeOf<string>();
    expectTypeOf<StandardProps<"Kpi">["goodWhen"]>().toEqualTypeOf<"up" | "down" | undefined>();
    expectTypeOf<StandardProps<"LineChart">["y"]>().toEqualTypeOf<readonly string[]>();
    expectTypeOf<StandardProps<"Callout">["tone"]>().toEqualTypeOf<"info" | "success" | "warning" | "danger" | undefined>();
    // @ts-expect-error a table is always needed
    void (() => createAnswer({ components: { Kpi } }));
    // @ts-expect-error there is no such type
    void (() => replaceComponents(defaultCatalog, { Kpii: Kpi }));
    // @ts-expect-error a metric has no rows
    void (({ props }: Parameters<typeof Kpi>[0]) => props.rows);
  });
});
