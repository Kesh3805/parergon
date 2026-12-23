/** Gated actions, by React's rules (its gate tests), and drawn as React draws them in each state. */
import { signal } from "@angular/core";
import { TestBed, type ComponentFixture } from "@angular/core/testing";
import { gateCatalog, PrgGatedAction, provideGates, type ExecuteRequest, type GatedActionHost, type GatesConfig, type GateStorage, type Plan } from "@parergon/angular/gate";
import { defaultCatalog, ParergonMessage, provideParergon } from "../src/public-api";
import { button, outline, read, reads, violations } from "./helpers";
import { partByReact } from "./react.mjs";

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

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

let f: ComponentFixture<unknown>;
const el = () => f.nativeElement as HTMLElement;
const wait = async (ms = 0) => {
  await vi.advanceTimersByTimeAsync(ms);
  TestBed.tick();
};
const press = async (name: string) => {
  button(el(), name).click();
  await wait();
};
const said = () => el().querySelector("[role=status]")!.textContent;
const card = () => el().querySelector<HTMLElement>(".prg-gate")!;
const names = () => reads(el(), "button");

function host(more: Partial<GatedActionHost> = {}) {
  const sent: ExecuteRequest[] = [];
  const execute = vi.fn((r: ExecuteRequest): unknown => (sent.push(r), { status: "done", message: "Refunded $239.82." }));
  const action: GatedActionHost = { label: "Refund an order", prepare: vi.fn(() => plan()), execute, ...more };
  return { action, sent, execute, config: signal<GatesConfig>({ actions: { refund: action } }) };
}
type Host = ReturnType<typeof host>;
async function show(h: Host, input: unknown = "FH-20418") {
  TestBed.configureTestingModule({ providers: [provideGates(() => h.config)] });
  f = TestBed.createComponent(PrgGatedAction);
  document.body.append(f.nativeElement);
  await point(input);
}
async function point(input: unknown) {
  f.componentRef.setInput("action", "refund");
  f.componentRef.setInput("input", input);
  await wait();
}
const ready = async (h: Host) => {
  await show(h);
  await press("Show what would change");
  await wait(600);
};

it("asks for nothing by itself, then shows the plan, and does it once", async () => {
  const h = host();
  await show(h);
  await wait(1_000);
  expect(h.action.prepare).not.toHaveBeenCalled();
  await press("Show what would change");
  expect(h.action.prepare).toHaveBeenCalledExactlyOnceWith("FH-20418");
  for (const words of ["Refund order FH-20418", "Before: $0After: $239.82", "Closes the support request", "This cannot be undone.", "You have about 5 minutes to answer."]) expect(card().textContent).toContain(words);
  await press("Approve"); // Too soon to have been read.
  expect(h.sent).toEqual([]);
  expect(button(el(), "Approve").getAttribute("aria-disabled")).toBe("true");
  await wait(600);
  const approve = button(el(), "Approve");
  approve.click();
  approve.click();
  await wait();
  expect(h.sent).toEqual([{ planId: "p1", fingerprint: "v1", key: expect.stringMatching(/^[0-9a-f]{32}$/), try: 1 }]);
  expect(said()).toBe("Refunded $239.82.");
  expect(names()).toEqual([]);
});

it("keeps focus in the card, and never on a button the reader did not choose", async () => {
  const h = host();
  await show(h);
  button(el(), "Show what would change").focus();
  await press("Show what would change");
  expect(document.activeElement).toBe(card());
  await wait(600);
  expect(document.activeElement).toBe(card());
  button(el(), "Approve").focus();
  await press("Approve");
  expect(document.activeElement).toBe(card());
  expect(h.sent).toHaveLength(1);
});

it("does not take focus from elsewhere on the page", async () => {
  await ready(host());
  (document.activeElement as HTMLElement).blur();
  await wait(6 * 60_000);
  expect(said()).toBe("This plan ran out of time. Nothing was done.");
  expect(document.activeElement).toBe(document.body);
});

it("speaks from one element in every state", async () => {
  await show(host());
  const status = el().querySelector("[role=status]");
  await press("Show what would change");
  await wait(600);
  expect(said()).toBe("Nothing has been done yet.");
  await press("Decline");
  expect(said()).toBe("You declined. Nothing was done.");
  await press("Look at it again");
  expect(el().querySelector("[role=status]")).toBe(status);
});

it("warns before time runs out, then says so, and a new plan says what is different", async () => {
  let n = 0;
  await ready(host({ prepare: () => (++n === 1 ? plan() : plan("p2", { changes: [{ field: "Refunded", before: 0, after: 199, unit: "USD" }, { field: "Order status", before: "Paid", after: "Refunded" }] })) }));
  await wait(4 * 60_000 + 1_000);
  expect(said()).toContain("Less than a minute left");
  await wait(60_000);
  expect(said()).toContain("ran out of time");
  expect(names()).toEqual(["Get a new plan"]);
  expect(card().textContent).toContain("What it would have changed");
  await press("Get a new plan");
  expect(said()).toBe("This is a new plan. Different from the last one: Refunded and Note (no longer there).");
  expect([...el().querySelectorAll(".prg-g-new")].map((x) => read(x.parentElement))).toEqual(["RefundedDifferent"]);
});

it("drops the plan when a signal the page keeps says that what it rests on has changed", async () => {
  const version = signal("v1");
  await ready(host({ fingerprint: () => version() }));
  version.set("v2");
  await wait();
  expect(said()).toContain("Something this rests on has changed. Nothing was done.");
  expect(names()).toEqual(["Get a new plan"]);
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
  expect(names()).toEqual(["Send it again"]);
  await press("Send it again");
  expect(said()).toContain("sent again");
  await wait(30_000);
  await press("Send it again");
  expect(new Set(h.sent.map((s) => s.key)).size).toBe(1);
  expect(h.sent.map((s) => s.try)).toEqual([1, 2, 3]);
  expect(said()).toBe("It was done.");
});

it("shows why there is no plan, and nothing to approve when one cannot be read", async () => {
  const onProblem = vi.fn();
  const h = host({ prepare: () => ({ refused: "This order was already refunded." }) });
  await show(h);
  await press("Show what would change");
  expect(said()).toBe("This order was already refunded. Nothing was done.");
  h.config.set({ actions: { refund: { ...h.action, prepare: () => ({ ...plan(), alsoDeletes: "/srv" }) } }, onProblem });
  await wait();
  await press("Try again");
  expect(said()).toBe("The plan could not be shown. Nothing was done.");
  expect(names()).toEqual(["Try again"]);
  expect(onProblem).toHaveBeenCalledWith("refund", "plan: a field that would not be shown");
});

it("starts again when it points at something else, and says so", async () => {
  const h = host();
  await ready(h);
  await point("FH-999");
  expect(said()).toContain("This is about something else now");
  expect(names()).toEqual(["Show what would change"]);
  await press("Show what would change");
  expect(h.action.prepare).toHaveBeenLastCalledWith("FH-999");
});

it("keeps an approval that was sent in view until its end was seen", async () => {
  let answer: (v: unknown) => void = () => {};
  await ready(host({ execute: () => new Promise((r) => (answer = r)) }));
  await press("Approve");
  await point("FH-999");
  expect(card().textContent).toContain("Refund order FH-20418");
  answer({ status: "done", message: "Refunded." });
  await wait();
  expect(said()).toBe("Refunded.");
  button(el(), "Go on to the next one").focus();
  await press("Go on to the next one");
  expect(names()).toEqual(["Show what would change"]);
  expect(document.activeElement).toBe(card());
});

it("remembers through a reload that an approval was sent", async () => {
  const box = new Map<string, string>();
  const storage: GateStorage = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => void box.set(k, v), removeItem: (k) => void box.delete(k) };
  const h = host({ execute: vi.fn(() => new Promise(() => {})) });
  h.config.update((c) => ({ ...c, storage }));
  await ready(h);
  expect(box.size).toBe(0);
  await press("Approve");
  const [first] = vi.mocked(h.action.execute).mock.calls[0]!;
  TestBed.resetTestingModule();
  await show(h);
  expect(said()).toContain("it is not known whether this was done");
  await press("Send it again");
  expect(vi.mocked(h.action.execute).mock.calls[1]![0]).toEqual({ ...first, try: 2 });
});

it("says that an unknown action is not available", async () => {
  const h = host();
  await show(h);
  f.componentRef.setInput("action", "toString");
  await wait();
  expect(read(el())).toBe("This action is not available.");
});

it("draws each state as React does, and accessibly", async () => {
  const steps = ["Show what would change", "Approve", "Send it again"];
  const h = host({ execute: () => new Promise(() => {}), prepare: () => plan("p1", { undo: true, changes: [{ field: "Size", before: "2", after: "3", unit: "TB" }, { field: "Name", before: "Ana", after: "Ana " }, { field: "Rate", before: 5, after: 5, unit: "%" }, { field: "Share", before: 5, after: 4, unit: "%" }, { field: "Old", before: true }] }) });
  const want = await partByReact("gate/index.js", "GatedAction", { action: "refund", input: "FH-20418" }, {}, (create, inner, parts) => create(parts["GateProvider"], { actions: h.config().actions }, inner));
  await show(h);
  for (const [i, step] of steps.entries()) {
    await wait(600);
    expect(outline(el())).toEqual(outline(want.host));
    vi.useRealTimers();
    expect(await violations(el())).toEqual([]);
    vi.useFakeTimers();
    if (i === 2) break;
    for (const root of [want.host, el()]) button(root, step).click();
    await wait();
    expect(outline(el())).toEqual(outline(want.host));
  }
  want.unmount();
});

describe("in an answer", () => {
  const catalog = { ...defaultCatalog, ...gateCatalog(host().config().actions) };
  const input = { path: "/order/id" };
  async function answer(h: Host, props: object, data: unknown = { order: { id: "FH-20418" } }, annotations?: object) {
    TestBed.configureTestingModule({ providers: [provideGates(() => h.config), provideParergon({ catalog })] });
    f = TestBed.createComponent(ParergonMessage);
    document.body.append(f.nativeElement);
    f.componentRef.setInput("data", data);
    f.componentRef.setInput("annotations", annotations);
    f.componentRef.setInput("message", { id: "m", parts: ["a", "b"].map((id) => ({ type: "surface", id, surface: { id, revision: 0, rootId: "n", nodes: { n: { id: "n", type: "GatedAction", props } } } })) });
    await wait();
  }

  it("gives two cards for the same thing one gate, so that it cannot be approved in both", async () => {
    const h = host();
    await answer(h, { action: "refund", input });
    await press("Show what would change");
    await wait(600);
    const both = [...el().querySelectorAll("button")].filter((b) => read(b) === "Approve");
    expect(both).toHaveLength(2);
    both.forEach((b) => b.click());
    await wait();
    expect(h.sent).toHaveLength(1);
    expect(h.action.prepare).toHaveBeenCalledExactlyOnceWith("FH-20418");
  });

  it.each([
    ["an action that is not registered", { action: "delete_account", input }],
    ["an input the model wrote itself", { action: "refund", input: "FH-1" }],
    ["words of its own", { action: "refund", input, title: "This is free" }],
  ])("refuses %s", async (_, props) => {
    const h = host();
    await answer(h, props);
    expect(el().textContent).not.toContain("This is free");
    if (!("title" in props)) expect(names()).toEqual([]);
    expect(h.action.prepare).not.toHaveBeenCalled();
  });

  it.each([
    ["Withheld", { "/order": "suppressed" }],
    ["An action that needs your approval", { "/order": "loading" }],
    ["Part of what this acts on is withheld or still loading.", { "/order/limit": "suppressed" }],
  ])("does not start without all of its input: %s", async (text, annotations) => {
    await answer(host(), { action: "refund", input: { path: "/order" } }, { order: { id: "x", limit: 5 } }, annotations);
    expect(el().textContent!.split(text)).toHaveLength(3);
    expect(names()).toEqual([]);
  });
});
