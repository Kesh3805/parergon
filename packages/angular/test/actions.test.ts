/** Host actions: only what the app registered, asked about when it says so, checked, sent once, and answered. */
import { createEngineStore } from "@parergon/core";
import { s } from "@parergon/core/catalog";
import { standardRegistry, type HostActions } from "../src/public-api";
import { button, enter, labelled, message, read, show, violations } from "./helpers";

afterEach(() => document.body.replaceChildren());

const pay = (props: object = {}) => ({ b: { type: "Button", props: { label: "Pay", onPress: { action: "pay", payload: { plan: "pro" } }, ...props } } });
const status = (el: Element) => read(el.querySelector(".prg-action-status"));
const dialog = (el: Element) => el.querySelector("[role=alertdialog]");
const escape = () => document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));

it("runs a registered action once, says it is working, then done", async () => {
  let finish: (v: unknown) => void = () => undefined;
  const handler = vi.fn(() => new Promise((r) => (finish = r)));
  const { el, settle } = await show({ message: message(pay({ variant: "primary" })), actions: { pay: { handler } } });
  const b = button(el, "Pay");
  expect([b.dataset["variant"], b.type, b.getAttribute("aria-disabled"), status(el)]).toEqual(["primary", "button", null, ""]);
  b.focus();
  b.click();
  b.click();
  await settle();
  expect([status(el), b.getAttribute("aria-disabled"), b.disabled]).toEqual(["Working…", "true", false]);
  b.click();
  await settle();
  expect(handler).toHaveBeenCalledTimes(1);
  expect(handler.mock.calls[0]).toEqual([{ plan: "pro" }, { messageId: "m", actionId: expect.stringMatching(/^m\/s\/b\/Button@0#/) }]);
  finish("ok");
  await vi.waitFor(() => expect(status(el)).toBe("Done"));
  expect([el.querySelector(".prg-action-status")!.getAttribute("data-status"), document.activeElement === b]).toEqual(["success", true]);
  b.click();
  await settle();
  expect(handler).toHaveBeenCalledTimes(2);
  expect(new Set(handler.mock.calls.map((c) => (c as unknown as [unknown, { actionId: string }])[1].actionId)).size).toBe(2);
});

it("says what the app says happened, and why it failed", async () => {
  const outcomes: [() => unknown, string, string][] = [
    [() => ({ message: "Paid $8" }), "Paid $8", "success"],
    [() => Promise.reject(new Error("Card declined")), "Card declined", "error"],
    [() => Promise.reject("no"), "Action failed", "error"],
    [() => { throw new Error("Not now"); }, "Not now", "error"],
  ];
  for (const [handler, words, kind] of outcomes) {
    const { el, codes } = await show({ message: message(pay()), actions: { pay: { handler } } });
    button(el, "Pay").click();
    await vi.waitFor(() => expect(status(el)).toBe(words));
    expect(el.querySelector(".prg-action-status")!.getAttribute("data-status")).toBe(kind);
    expect(codes()).toEqual(kind === "error" ? ["action.failed"] : []);
  }
});

describe("confirmation", () => {
  it("asks first, takes focus, and Cancel or Escape gives it back", async () => {
    const handler = vi.fn();
    const { el, settle } = await show({ message: message(pay()), actions: { pay: { handler, confirm: "Switch to Pro?" } } });
    const b = button(el, "Pay");
    for (const no of [escape, () => button(el, "Cancel").click()]) {
      b.focus();
      b.click();
      await settle();
      expect(dialog(el)!.getAttribute("aria-label")).toBe("Switch to Pro?");
      // The question itself, not its Confirm button: a second Enter must not answer it.
      expect(document.activeElement).toBe(dialog(el));
      expect(await violations(el)).toEqual([]);
      no();
      await settle();
      expect([dialog(el), document.activeElement === b, status(el)]).toEqual([null, true, ""]);
    }
    expect(handler).not.toHaveBeenCalled();
  });

  it("Confirm sends what was asked about, and focus goes back", async () => {
    const handler = vi.fn(() => ({ message: "Switched" }));
    const { el, settle } = await show({ message: message(pay()), actions: { pay: { handler, confirm: (p: any) => `Switch to ${p.plan}?` } } });
    button(el, "Pay").click();
    await settle();
    expect(read(dialog(el)!.querySelector("span"))).toBe("Switch to pro?");
    button(el, "Confirm").click();
    await vi.waitFor(() => expect(status(el)).toBe("Switched"));
    expect(handler).toHaveBeenCalledTimes(1);
    expect(read(document.activeElement)).toBe("Pay");
  });

  it("a confirm that throws refuses, with its message", async () => {
    const handler = vi.fn();
    const { el, settle } = await show({ message: message(pay()), actions: { pay: { handler, confirm: () => { throw new Error("Pick a plan first"); } } } });
    button(el, "Pay").click();
    await settle();
    expect([status(el), handler.mock.calls.length]).toEqual(["Pick a plan first", 0]);
  });

  it("closes when the payload changes under it, gives focus back, and does not come back by itself", async () => {
    const handler = vi.fn();
    const store = createEngineStore({ registry: standardRegistry, policy: { actions: ["pay"] } });
    store.setMessage({ ...message(pay({ onPress: { action: "pay", payload: { amount: { path: "/v" } } } })), data: { v: 5 } });
    const { el, settle } = await show({ store, messageId: "m", actions: { pay: { handler, confirm: (p: any) => `Pay ${p.amount}?` } } });
    button(el, "Pay").click();
    await settle();
    expect(read(dialog(el)!.querySelector("span"))).toBe("Pay 5?");
    store.setData("m", { v: 5000 });
    await settle();
    expect([dialog(el), read(document.activeElement)]).toEqual([null, "Pay"]);
    store.setData("m", { v: 5 });
    await settle();
    expect(dialog(el)).toBeNull();
    expect(handler).not.toHaveBeenCalled();
  });

  it("a patch cannot swap the action behind an open question", async () => {
    const calls: string[] = [];
    const store = createEngineStore({ registry: standardRegistry, policy: { actions: ["pay", "wipe"] } });
    const node = (action: string) => ({ id: "b", type: "Button", props: { label: "Go", onPress: { action } } });
    const e = { v: 1, messageId: "m", streamId: "a" };
    store.dispatch({ ...e, seq: 0, type: "surface.snapshot", surface: { id: "s", revision: 0, rootId: "b", nodes: { b: node("pay") } } });
    const actions: HostActions = { pay: { confirm: "Sure?", handler: () => calls.push("pay") }, wipe: { confirm: "Sure?", handler: () => calls.push("wipe") } };
    const { el, settle } = await show({ store, messageId: "m", actions });
    button(el, "Go").click();
    await settle();
    // Pressed in the same moment the patch lands, before the page is redrawn.
    const yes = button(el, "Confirm");
    store.dispatch({ ...e, seq: 1, type: "surface.patch", surfaceId: "s", baseRevision: 0, ops: [{ op: "upsert", node: node("wipe") }] });
    yes.click();
    await settle();
    await new Promise((r) => setTimeout(r, 10));
    expect(calls).not.toContain("wipe");
  });
});

it("a payload that fails its schema is not sent", async () => {
  const handler = vi.fn();
  const { el, settle, codes } = await show({ message: message(pay()), actions: { pay: { handler, schema: s.object({ plan: s.number() }) } } });
  button(el, "Pay").click();
  await settle();
  expect([status(el), handler.mock.calls.length, codes()]).toEqual(["This action could not be sent.", 0, ["action.rejected"]]);
});

describe("an action the app did not register", () => {
  it("is refused before anything is drawn", async () => {
    const { el, codes } = await show({ message: message(pay()), actions: { other: { handler: () => undefined } } });
    expect(el.querySelector("button")).toBeNull();
    expect(read(el)).toBe("Part of this answer could not be shown.");
    expect(codes()).toContain("action.unknown");
  });

  it("is not available when a store let it through; a name every object has is no exception", async () => {
    for (const name of ["pay", "constructor", "toString"]) {
      const store = createEngineStore({ registry: standardRegistry, policy: { actions: [name] } });
      store.setMessage(message(pay({ onPress: { action: name } })));
      const { el, settle } = await show({ store, messageId: "m" });
      const b = button(el, "Pay");
      expect([status(el), b.getAttribute("aria-disabled")]).toEqual(["This action is not available.", "true"]);
      b.click();
      await settle();
      expect(status(el)).toBe("This action is not available.");
    }
  });
});

it("an action that ends after the answer has left the page says nothing and throws nothing", async () => {
  let fail: (e: unknown) => void = () => undefined;
  const { f, el, codes } = await show({ message: message(pay()), actions: { pay: { handler: () => new Promise((_, r) => (fail = r)) } } });
  button(el, "Pay").click();
  await f.whenStable();
  f.destroy();
  fail(new Error("late"));
  await new Promise((r) => setTimeout(r, 10));
  expect(codes()).toEqual([]);
});

it("a running action survives its button waiting for data, and is not sent twice", async () => {
  let finish: (v: unknown) => void = () => undefined;
  const handler = vi.fn(() => new Promise((r) => (finish = r)));
  const store = createEngineStore({ registry: standardRegistry, policy: { actions: ["pay"] } });
  store.setMessage({ ...message(pay({ onPress: { action: "pay", payload: { v: { path: "/v" } } } })), data: { v: 1 } });
  const { el, settle } = await show({ store, messageId: "m", actions: { pay: { handler } } });
  button(el, "Pay").click();
  await settle();
  store.setData("m", { v: 1 }, { "/v": { state: "loading" } } as never);
  await settle();
  store.setData("m", { v: 1 }, {});
  await settle();
  expect(status(el)).toBe("Working…");
  button(el, "Pay").click();
  await settle();
  expect(handler).toHaveBeenCalledTimes(1);
  finish(undefined);
  await vi.waitFor(() => expect(status(el)).toBe("Done"));
});

it("a form sends its fields' state with its payload, from the button or from Enter", async () => {
  const handler = vi.fn();
  const { el, settle } = await show({
    message: message({
      form: { type: "Form", props: { title: "Book", submitLabel: "Book it", onSubmit: { action: "book", payload: { trip: "kyoto", note: { state: "note" }, nights: { state: "nights" } } } }, children: ["note", "nights"] },
      note: { type: "TextField", props: { label: "Note", stateKey: "note", defaultValue: "none" } },
      nights: { type: "Stepper", props: { label: "Nights", stateKey: "nights", min: 1, max: 9, defaultValue: 2 } },
    }),
    actions: { book: { handler } },
  });
  const form = el.querySelector("form")!;
  expect(document.getElementById(form.getAttribute("aria-labelledby")!)!.textContent).toBe("Book");
  enter(labelled(el, "Note"), "Window seat");
  button(el, "Increase Nights").click();
  await settle();
  button(el, "Book it").click();
  await vi.waitFor(() => expect(status(el)).toBe("Done"));
  expect((handler.mock.calls[0] as unknown[])[0]).toEqual({ trip: "kyoto", note: "Window seat", nights: 3 });

  // What was said about the last payload goes once the reader changes it.
  enter(labelled(el, "Note"), "Aisle");
  await settle();
  expect(status(el)).toBe("");
  const submit = new Event("submit", { bubbles: true, cancelable: true });
  form.dispatchEvent(submit);
  expect(submit.defaultPrevented).toBe(true);
  await vi.waitFor(() => expect(handler).toHaveBeenCalledTimes(2));
});

it("typing then sending in one moment sends what was typed", async () => {
  const handler = vi.fn();
  const { el } = await show({
    message: message({ form: { type: "Form", props: { onSubmit: { action: "book", payload: { note: { state: "note" } } } }, children: ["note"] }, note: { type: "TextField", props: { label: "Note", stateKey: "note" } } }),
    actions: { book: { handler } },
  });
  enter(labelled(el, "Note"), "Now");
  el.querySelector("form")!.requestSubmit();
  await vi.waitFor(() => expect(handler).toHaveBeenCalled());
  expect((handler.mock.calls[0] as unknown[])[0]).toEqual({ note: "Now" });
});
