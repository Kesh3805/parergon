/** An answer that changes where it stands, held to React's after each press. */
import { TestBed } from "@angular/core/testing";
import { createDesk, ParergonAskAnswer, ParergonAskPart, type Ask } from "@parergon/angular/ask";
import { provideParergon } from "../src/public-api";
import { button, inStep, violations } from "./helpers";
import { partByReact } from "./react.mjs";

const orders = { currency: "EUR", orders: Array.from({ length: 24 }, (_, i) => ({ order: i + 1, market: ["Germany", "France", "Spain"][i % 3], channel: i % 2 ? "Web" : "Shop", paid: 100 + i })) };
const answered = (question: string, ask: object) => {
  const desk = createDesk({ questions: [question] });
  desk.shows("orders")({ toolCallId: "c1", output: orders });
  return desk.tool.execute({ over: "/orders/orders", ...ask });
};
const web = answered("Paid by market on the web?", { want: "rank", how: "sum", of: "paid", by: "market", order: "desc", where: [{ field: "channel", is: ["Web"] }] });
const choice = (() => {
  const desk = createDesk({ questions: ["Sales by market?"], terms: { net: { of: "paid" }, orders: { how: "count" }, sales: { readings: ["net", "orders"] } } });
  desk.shows("orders")({ toolCallId: "c1", output: orders });
  return desk.tool.execute({ over: "/orders/orders", want: "rank", figure: "net", by: "market" });
})();

async function open(answer: unknown) {
  TestBed.configureTestingModule({ providers: [provideParergon({ motion: "none" })] });
  const f = TestBed.createComponent(ParergonAskAnswer);
  document.body.append(f.nativeElement);
  f.componentRef.setInput("answer", answer);
  f.componentRef.setInput("data", orders);
  const asks: Ask[] = [];
  f.componentInstance.changed.subscribe((a) => asks.push(a));
  await f.whenStable();
  return { f, el: f.nativeElement as HTMLElement, asks };
}
afterEach(() => document.body.replaceChildren());

it("draws and changes as React does", async () => {
  const { f, el } = await open(web);
  const react = await partByReact("ask/index.js", "AskAnswer", { answer: web, data: orders });
  await inStep(react.host.firstElementChild!, el, () => f.whenStable(), [["click", ".prg-ask-part"], ["change", ".prg-ask-choice select", { value: "1" }], ["click", ".prg-ask-back"], ["change", ".prg-ask-choice select", { value: "0", nth: 1 }], ["click", ".prg-ask-back"], ["click", ".prg-ask-step"], ["click", ".prg-ask-back"], ["click", ".prg-ask-back"]]);
  expect(await violations(el)).toEqual([]);
  react.unmount();
});

it("tells the app what is shown now, and keeps the keyboard's place", async () => {
  const { f, el, asks } = await open(web);
  button(el, "Take away: Web only").click();
  await f.whenStable();
  expect(asks.at(-1)).not.toHaveProperty("where");
  expect(document.activeElement).toBe(el);
  f.componentRef.setInput("answer", answered("How many orders?", { want: "value", how: "count" }));
  await f.whenStable();
  expect(button(el, "Back")).toBeUndefined();
  expect(el.textContent).toContain("24 orders.");
});

it("asks the server for what a press leads to, as React does", async () => {
  const kept = (text: string, parts: object[] = []) => ({ ok: true, question: "How many?", ask: { over: "/orders", want: "value", how: "count", called: text }, source: "orders", text, message: { id: "answer-1", parts: [{ type: "text", id: "words", plain: true, text }], data: {} }, kept: { parts, next: [] } });
  const first = kept("2 orders of [x](https://a.invalid).", [{ text: "Spain only", without: { over: "/orders", want: "value", how: "count" } }]);
  const { f, el, asks } = await open(first);
  expect(el.querySelector("button, a")).toBeNull();
  let give!: { yes: (a: object) => void; no: (e: Error) => void };
  const load = () => new Promise<never>((yes, no) => (give = { yes: yes as never, no }));
  f.componentRef.setInput("load", load);
  await f.whenStable();
  button(el, "Take away: Spain only").click();
  await f.whenStable();
  expect(el.getAttribute("aria-busy")).toBe("true");
  give.no(new Error("offline"));
  await new Promise((r) => setTimeout(r));
  await f.whenStable();
  expect(el.querySelector("[role=alert]")!.textContent).toBe("That could not be looked up. Try again.");
  button(el, "Take away: Spain only").click();
  give.yes(kept("4 orders."));
  await new Promise((r) => setTimeout(r));
  await f.whenStable();
  expect(el.getAttribute("aria-busy")).toBeNull();
  expect(el.textContent).toContain("4 orders.");
  expect(asks).toHaveLength(1);
});

it("asks which is meant, as React does", async () => {
  const { f, el } = await open(choice);
  const react = await partByReact("ask/index.js", "AskAnswer", { answer: choice, data: orders });
  await inStep(react.host.firstElementChild!, el, () => f.whenStable(), [["click", ".prg-ask-step"], ["click", ".prg-ask-back"]]);
  expect(await violations(el)).toEqual([]);
  react.unmount();
});

it("in a chat, finds the rows by itself and keeps what it is changed to", async () => {
  TestBed.configureTestingModule({ providers: [provideParergon({ motion: "none" })] });
  const f = TestBed.createComponent(ParergonAskPart);
  document.body.append(f.nativeElement);
  const part = { type: "tool-answer", toolCallId: "c2", output: web };
  const chat = { status: "ready", messages: [{ id: "m1", parts: [{ type: "tool-list_orders", toolCallId: "c1", output: orders }, part] as object[] }] };
  f.componentRef.setInput("part", part);
  f.componentRef.setInput("chat", chat);
  await f.whenStable();
  button(f.nativeElement, "Take away: Web only").click();
  await f.whenStable();
  const now = chat.messages[0]!.parts[1] as { output: { now?: Ask; ok: boolean } };
  expect(now.output.ok).toBe(true);
  expect(now.output.now).not.toHaveProperty("where");
  f.componentRef.setInput("part", chat.messages[0]!.parts[0]);
  await f.whenStable();
  expect((f.nativeElement as HTMLElement).style.display).toBe("none");
});
