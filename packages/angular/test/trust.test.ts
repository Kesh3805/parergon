/** The checks that keep a plan's own figures from passing as the app's hold here as they do in React. */
import { createEngineStore } from "@parergon/core";
import { standardRegistry } from "../src/public-api";
import { button, message, read, show } from "./helpers";

afterEach(() => document.body.replaceChildren());
const press = (payload?: object) => ({ b: { type: "Button", props: { label: "Pay", onPress: { action: "pay", ...(payload && { payload }) } } } });
const stored = (nodes: object, data?: unknown, options = {}) => {
  const store = createEngineStore(options);
  store.setMessage({ ...message(nodes as never), ...(data === undefined ? {} : { data }) } as never);
  return store;
};

it("a store made without a registry does not switch the checks off", async () => {
  const typed = { k: { type: "Kpi", props: { label: "Revenue", value: 4_200_000, unit: "USD" } } };
  const { el, codes } = await show({ store: stored(typed), messageId: "m" });
  expect(el.textContent).not.toContain("4,200,000");
  expect(codes()).toContain("binding.required");
  const act = await show({ store: stored(press()), messageId: "m", actions: {} });
  expect(act.el.querySelector("button")).toBeNull();
});
it("the app's data is laid over a store's, and what the store refused is said", async () => {
  const bound = { k: { type: "Kpi", props: { label: "Revenue", value: { path: "/v" }, unit: "USD" } } };
  const over = await show({ store: stored(bound, { v: 1 }, { registry: standardRegistry }), messageId: "m", data: { v: 250 } });
  expect(over.el.textContent).toContain("$250");
  const typed = { k: { type: "Kpi", props: { label: "Revenue", value: 4_200_000 } } };
  const { codes } = await show({ store: stored(typed, undefined, { registry: standardRegistry }), messageId: "m" });
  expect(codes()).toContain("binding.required");
});
it("a calculation says which of its figures are only suggested", async () => {
  const nodes = {
    root: { type: "Stack", children: ["a", "r"] },
    a: { type: "Slider", props: { label: "Q1", min: 0, max: 9, stateKey: "q", defaultValue: 4 } },
    r: { type: "Calculation", props: { label: "Revenue", stateKey: "r", how: "max", terms: [{ label: "Q1", value: { state: "q" } }, { label: "Q2", value: { state: "q" } }] } },
  };
  const { el } = await show({ message: message(nodes) });
  expect(read(el.querySelector(".prg-calculation-given"))).toBe("Rests on suggested values: Q1, Q2");
});
it("a question does not take the press that opened it for an answer, and shows what will be sent", async () => {
  const handler = vi.fn();
  const { el, settle } = await show({ message: message(press({ plan: "enterprise" })), actions: { pay: { handler, confirm: "Switch to Pro?" } } });
  button(el, "Pay").click();
  await settle();
  expect(document.activeElement).toBe(el.querySelector("[role=alertdialog]"));
  expect(read(el.querySelector("[role=alertdialog]"))).toContain("plan: enterprise");
});
it("nothing is sent when a value it points at is not there", async () => {
  const handler = vi.fn();
  const { el, settle, codes } = await show({ message: message(press({ id: { path: "/order/id" } })), actions: { pay: { handler } } });
  button(el, "Pay").click();
  await settle();
  expect(handler).not.toHaveBeenCalled();
  expect(read(el.querySelector(".prg-action-status"))).toBe("This action could not be sent.");
  expect(codes()).toContain("action.rejected");
});
it("a token for one message is no work for another", async () => {
  const store = createEngineStore({ registry: standardRegistry });
  const kpi = { k: { type: "Kpi", props: { label: "Paid", value: { path: "/v" } } } };
  for (const id of ["a", "b"]) store.setMessage({ ...message(kpi), id, data: { v: 5 }, status: "streaming" } as never);
  for (const data of [undefined, { v: 9 }]) {
    const [a, b] = [await show({ store, messageId: "a", data }), await show({ store, messageId: "b", data })];
    const drawn = (s: typeof a) => (s.f.componentInstance as unknown as { frames(): unknown }).frames();
    const [ofA, ofB] = [drawn(a), drawn(b)];
    store.setData("a", { v: data ? 7 : 6 });
    await Promise.all([a.settle(), b.settle()]);
    expect(drawn(a)).not.toBe(ofA);
    expect(drawn(b)).toBe(ofB);
    expect(a.el.textContent).toContain(data ? "9" : "6");
    // Moved to another message, it follows that one.
    a.f.componentRef.setInput("messageId", "b");
    await a.settle();
    store.setData("b", { v: 8 });
    await a.settle();
    expect(a.el.textContent).toContain(data ? "9" : "8");
    store.setData("b", { v: 5 });
  }
});
