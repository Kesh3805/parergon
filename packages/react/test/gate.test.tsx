import { act, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import axe from "axe-core";
import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GatedAction, GateProvider, gateCatalog, type ExecuteRequest, type GatedActionHost, type GateStorage, type Plan } from "../src/gate/index.js";
import { defaultCatalog, ParergonMessage, ParergonProvider, type Diagnostic } from "../src/index.js";
import { promptFor } from "../src/prompt.js";

const at = (ms: number) => new Date(Date.UTC(2031, 0, 1) + ms).toISOString();
const plan = (id = "p1", more: Partial<Plan> = {}): Plan => ({
  id,
  title: "Refund order FH-20418",
  target: "Ana Duarte, card ending 4402",
  changes: [
    { field: "Refunded", before: 0, after: 239.82, unit: "USD" },
    { field: "Order status", before: "Paid", after: "Refunded" },
    { field: "Note", after: "Lost parcel" },
  ],
  effects: ["Closes the support request"],
  undo: false,
  fingerprint: "v1",
  sentAt: at(0),
  expiresAt: at(5 * 60_000),
  ...more,
});

// Testing Library moves a stopped clock itself only when it finds one under this name.
vi.stubGlobal("jest", { advanceTimersByTime: (ms: number) => vi.advanceTimersByTime(ms) });
beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());
const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const button = (name: string) => screen.queryByRole("button", { name });
const press = async (name: string) => {
  await user.click(button(name)!);
  await wait(0);
};
const said = () => screen.getByRole("status").textContent;
const card = () => document.querySelector<HTMLElement>(".prg-gate")!;

function host(more: Partial<GatedActionHost> = {}) {
  const sent: ExecuteRequest[] = [];
  const execute = vi.fn((r: ExecuteRequest): unknown => (sent.push(r), { status: "done", message: "Refunded $239.82." }));
  const action: GatedActionHost = { label: "Refund an order", prepare: vi.fn(() => plan()), execute, ...more };
  return { action, sent, execute, actions: { refund: action } };
}
type Host = ReturnType<typeof host>;
const tree = (h: Host, input: unknown = "FH-20418", storage?: GateStorage) => (
  <GateProvider actions={h.actions} {...(storage ? { storage } : {})}>
    <GatedAction action="refund" input={input} />
  </GateProvider>
);
const ready = async (h: Host) => {
  const r = render(tree(h));
  await press("Show what would change");
  await wait(600);
  return r;
};

describe("GatedAction", () => {
  it("asks for nothing by itself, then shows the plan, and does it once", async () => {
    const h = host();
    render(<StrictMode>{tree(h)}</StrictMode>);
    await wait(1_000);
    expect(h.action.prepare).not.toHaveBeenCalled();
    await press("Show what would change");
    expect(h.action.prepare).toHaveBeenCalledExactlyOnceWith("FH-20418");
    expect(card().textContent).toContain("Refund order FH-20418");
    expect(card().textContent).toContain("Before: $0After: $239.82");
    expect(card().textContent).toContain("Closes the support request");
    expect(card().textContent).toContain("This cannot be undone.");
    expect(card().textContent).toContain("You have about 5 minutes to answer.");
    await press("Approve"); // Too soon to have been read.
    expect(h.sent).toEqual([]);
    expect(button("Approve")!.getAttribute("aria-disabled")).toBe("true");
    await wait(600);
    await user.dblClick(button("Approve")!);
    await wait(0);
    expect(h.sent).toEqual([{ planId: "p1", fingerprint: "v1", key: expect.stringMatching(/^[0-9a-f]{32}$/), try: 1 }]);
    expect(said()).toBe("Refunded $239.82.");
    expect(screen.queryAllByRole("button")).toEqual([]);
  });

  it("keeps focus in the card, and never on a button the reader did not choose", async () => {
    const h = host();
    render(tree(h));
    await user.tab();
    expect(document.activeElement).toBe(button("Show what would change"));
    await user.keyboard("{Enter}");
    await wait(0);
    expect(document.activeElement).toBe(card());
    await wait(600);
    await user.keyboard("{Enter} ");
    expect(h.sent).toEqual([]);
    await user.tab();
    expect(document.activeElement).toBe(button("Approve"));
    await user.keyboard("{Enter}");
    await wait(0);
    expect(document.activeElement).toBe(card());
    expect(h.sent).toHaveLength(1);
  });

  it("does not take focus from elsewhere on the page", async () => {
    await ready(host());
    act(() => (document.activeElement as HTMLElement).blur());
    await wait(6 * 60_000);
    expect(said()).toBe("This plan ran out of time. Nothing was done.");
    expect(document.activeElement).toBe(document.body);
  });

  it("speaks from one element in every state", async () => {
    const h = host();
    render(tree(h));
    const status = screen.getByRole("status");
    await press("Show what would change");
    await wait(600);
    expect(said()).toBe("Nothing has been done yet.");
    await press("Decline");
    expect(said()).toBe("You declined. Nothing was done.");
    await press("Look at it again");
    expect(screen.getByRole("status")).toBe(status);
  });

  it("warns before time runs out, then says so, and a new plan says what is different", async () => {
    let n = 0;
    const h = host({ prepare: () => (++n === 1 ? plan() : plan("p2", { changes: [{ field: "Refunded", before: 0, after: 199, unit: "USD" }, { field: "Order status", before: "Paid", after: "Refunded" }] })) });
    await ready(h);
    await wait(4 * 60_000);
    expect(said()).toContain("Less than a minute left");
    await wait(60_000);
    expect(said()).toContain("ran out of time");
    expect(button("Approve")).toBeNull();
    expect(card().textContent).toContain("What it would have changed");
    await press("Get a new plan");
    expect(said()).toBe("This is a new plan. Different from the last one: Refunded and Note (no longer there).");
    expect([...document.querySelectorAll(".prg-g-new")].map((x) => x.parentElement!.textContent)).toEqual(["RefundedDifferent"]);
  });

  it("drops the plan when the page knows that what it rests on has changed", async () => {
    const h = host({ fingerprint: () => "v1" });
    const { rerender } = await ready(h);
    h.actions = { refund: { ...h.action, fingerprint: () => "v2" } };
    rerender(tree(h));
    expect(said()).toContain("Something this rests on has changed. Nothing was done.");
    expect(button("Approve")).toBeNull();
  });

  it("tells the server's reasons apart from silence, and sends again under the same key", async () => {
    const replies: (() => unknown)[] = [
      () => {
        throw new Error("ECONNRESET at 10.0.0.1");
      },
      () => new Promise(() => {}),
      () => ({ status: "done" }),
    ];
    const h = host();
    h.execute.mockImplementation((r) => (h.sent.push(r), replies[h.sent.length - 1]!()));
    await ready(h);
    await press("Approve");
    expect(said()).toContain("it is not known whether this was done");
    expect(card().textContent).not.toContain("ECONNRESET");
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["Send it again"]);
    await press("Send it again");
    expect(said()).toContain("sent again");
    await wait(30_000);
    await press("Send it again");
    expect(new Set(h.sent.map((s) => s.key)).size).toBe(1);
    expect(h.sent.map((s) => s.try)).toEqual([1, 2, 3]);
    expect(said()).toBe("It was done.");
  });

  it("shows why there is no plan, and nothing to approve when one cannot be read", async () => {
    const problems = vi.fn();
    const h = host({ prepare: () => ({ refused: "This order was already refunded." }) });
    const { rerender } = render(tree(h));
    await press("Show what would change");
    expect(said()).toBe("This order was already refunded. Nothing was done.");
    h.actions = { refund: { ...h.action, prepare: () => ({ ...plan(), alsoDeletes: "/srv" }) } };
    rerender(<GateProvider actions={h.actions} onProblem={problems}><GatedAction action="refund" input="FH-20418" /></GateProvider>);
    await press("Try again");
    expect(said()).toBe("The plan could not be shown. Nothing was done.");
    expect(button("Approve")).toBeNull();
    expect(problems).toHaveBeenCalledWith("refund", "plan: a field that would not be shown");
  });

  it("shows everything a change holds: units of words, and two values that only look the same", async () => {
    await ready(host({ prepare: () => plan("p1", { changes: [{ field: "Size", before: "2", after: "3", unit: "TB" }, { field: "Name", before: "Ana", after: "Ana " }, { field: "Rate", before: 5, after: 5, unit: "%" }] }) }));
    expect(card().textContent).toContain("After: 3 TB");
    expect(card().textContent).toContain("These look the same and are not");
    expect(card().textContent).toContain("5%, unchanged");
  });

  it("starts again when it points at something else, and says so", async () => {
    const h = host();
    const { rerender } = await ready(h);
    rerender(tree(h, "FH-999"));
    expect(said()).toContain("This is about something else now");
    expect(button("Approve")).toBeNull();
    await press("Show what would change");
    expect(h.action.prepare).toHaveBeenLastCalledWith("FH-999");
  });

  it("keeps an approval that was sent in view until its end was seen", async () => {
    let answer: (v: unknown) => void = () => {};
    const h = host({ execute: () => new Promise((r) => (answer = r)) });
    const { rerender } = await ready(h);
    await press("Approve");
    rerender(tree(h, "FH-999"));
    expect(card().textContent).toContain("Refund order FH-20418");
    await act(async () => answer({ status: "done", message: "Refunded." }));
    expect(said()).toBe("Refunded.");
    await press("Go on to the next one");
    expect(button("Show what would change")).not.toBeNull();
    expect(document.activeElement).toBe(card());
  });

  it("remembers through leaving the page and through a reload that an approval was sent", async () => {
    const box = new Map<string, string>();
    const storage: GateStorage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => void box.set(k, v), removeItem: (k) => void box.delete(k) };
    const h = host({ execute: vi.fn(() => new Promise(() => {})) });
    const one = render(tree(h, "FH-20418", storage));
    await press("Show what would change");
    await wait(600);
    expect(box.size).toBe(0);
    await press("Approve");
    const [first] = vi.mocked(h.action.execute).mock.calls[0]!;
    one.rerender(<GateProvider actions={h.actions} storage={storage}>{null}</GateProvider>);
    one.rerender(tree(h, "FH-20418", storage));
    expect(said()).toContain("Your approval was sent");
    one.unmount();
    render(tree(h, "FH-20418", storage));
    expect(said()).toContain("it is not known whether this was done");
    await press("Send it again");
    expect(vi.mocked(h.action.execute).mock.calls[1]![0]).toEqual({ ...first, try: 2 });
  });

  it("draws on a server, and says that an unknown action is not available", () => {
    expect(renderToString(tree(host()))).toContain("Show what would change");
    render(<GateProvider actions={{}}><GatedAction action="toString" input="x" /></GateProvider>);
    expect(document.body.textContent).toBe("This action is not available.");
  });

  it("has no accessibility violations in any state", async () => {
    const check = async () => {
      vi.useRealTimers();
      const r = await axe.run(document.body, { rules: { region: { enabled: false }, "color-contrast": { enabled: false } } });
      vi.useFakeTimers();
      expect(r.violations.map((v) => v.id)).toEqual([]);
    };
    const h = host();
    const { unmount } = await ready(h);
    await check();
    unmount();
    render(tree(host()));
    await check();
  });
});

describe("GatedAction in an answer", () => {
  const actions = host().actions;
  const registry = { ...defaultCatalog, ...gateCatalog(actions) };
  const answer = (h: Host, props: object, data: unknown = { order: { id: "FH-20418" } }, annotations?: object, seen?: (d: Diagnostic) => void) => (
    <GateProvider actions={h.actions}>
      <ParergonProvider registry={registry} {...(seen ? { onDiagnostic: seen } : {})}>
        <ParergonMessage
          data={data as never}
          annotations={annotations as never}
          message={{ id: "m", parts: ["a", "b"].map((id) => ({ type: "surface", id, surface: { id, revision: 0, rootId: "n", nodes: { n: { id: "n", type: "GatedAction", props } } } })) } as never}
        />
      </ParergonProvider>
    </GateProvider>
  );
  const input = { path: "/order/id" };

  it("gives two cards for the same thing one gate, so that it cannot be approved in both", async () => {
    const h = host();
    render(answer(h, { action: "refund", input }));
    await user.click(screen.getAllByRole("button", { name: "Show what would change" })[0]!);
    await wait(0);
    await wait(600);
    const both = screen.getAllByRole("button", { name: "Approve" });
    expect(both).toHaveLength(2);
    await user.click(both[0]!);
    await user.click(both[1]!);
    await wait(0);
    expect(h.sent).toHaveLength(1);
    expect(h.action.prepare).toHaveBeenCalledExactlyOnceWith("FH-20418");
  });

  it.each([
    ["an action that is not registered", { action: "delete_account", input }],
    ["an input the model wrote itself", { action: "refund", input: "FH-1" }],
    ["words of its own", { action: "refund", input, title: "This is free" }],
  ])("refuses %s", (_, props) => {
    const h = host();
    render(answer(h, props));
    expect(document.body.textContent).not.toContain("This is free");
    if (!("title" in props)) expect(button("Show what would change")).toBeNull();
    expect(h.action.prepare).not.toHaveBeenCalled();
  });

  it.each([
    ["Withheld", { "/order": "suppressed" }],
    ["An action that needs your approval", { "/order": "loading" }],
    ["Part of what this acts on is withheld or still loading.", { "/order/limit": "suppressed" }],
  ])("does not start without all of its input: %s", (text, annotations) => {
    render(answer(host(), { action: "refund", input: { path: "/order" } }, { order: { id: "x", limit: 5 } }, annotations));
    expect(screen.getAllByText(text)).toHaveLength(2);
    expect(button("Show what would change")).toBeNull();
  });

  it("tells a model the names it may use", () => {
    const text = promptFor(registry);
    expect(text).toContain("refund (Refund an order)");
  });
});
