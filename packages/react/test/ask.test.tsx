/** An answer that changes where it stands: its parts come off, its steps lead on, and Back undoes both. No model is asked. */
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { AskAnswer, AskPart, createDesk, resultOf, type Ask, type DeskAnswer } from "../src/ask/index.js";

const orders = { currency: "EUR", orders: Array.from({ length: 24 }, (_, i) => ({ order: i + 1, market: ["Germany", "France", "Spain"][i % 3], channel: i % 2 ? "Web" : "Shop", paid: 100 + i })) };
const answered = (question: string, ask: object): DeskAnswer => {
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

it("takes a part away, goes on from there, and comes back", () => {
  const onChange = vi.fn();
  render(<AskAnswer answer={web} data={orders} onChange={onChange} />);
  const whole = screen.getByRole("group", { name: "Paid by market on the web?" });
  expect(whole.textContent).toContain("Spain is highest");
  const before = whole.textContent;

  fireEvent.click(screen.getByRole("button", { name: "Take away: Web only" }));
  expect(screen.queryByRole("button", { name: /Take away/ })).toBeNull();
  expect(onChange).toHaveBeenLastCalledWith(expect.not.objectContaining({ where: expect.anything() }));
  expect(document.activeElement).toBe(whole);
  expect(screen.getByRole("status").textContent).toContain("is highest");

  // Chosen from the list, which stays where it is and keeps the keyboard.
  const list = screen.getByRole<HTMLSelectElement>("combobox", { name: "Grouped by" });
  expect(list.selectedOptions[0]!.text).toBe("by market");
  list.focus();
  fireEvent.change(list, { target: { value: [...list.options].find((o) => o.text === "by channel")!.value } });
  expect(screen.getByRole("status").textContent).toContain("Web");
  expect(screen.getByRole<HTMLSelectElement>("combobox", { name: "Grouped by" }).selectedOptions[0]!.text).toBe("by channel");
  expect(document.activeElement).toBe(list);
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  // The first answer is said aloud too when someone comes back to it.
  const said = screen.getByRole("status").textContent!;
  expect(said).toContain("Spain is highest");
  expect(whole.textContent).toBe(before + said);
  expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
});

it("starts again when another answer takes its place", () => {
  const { rerender } = render(<AskAnswer answer={web} data={orders} />);
  fireEvent.click(screen.getByRole("button", { name: "Take away: Web only" }));
  rerender(<AskAnswer answer={answered("How many orders?", { want: "value", how: "count" })} data={orders} />);
  expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
  expect(screen.getByRole("group", { name: "How many orders?" }).textContent).toContain("24 orders.");
});

it("keeps its place while the chat makes its messages anew, and opens where it was left", () => {
  const { rerender, unmount } = render(<AskAnswer answer={web} data={orders} />);
  fireEvent.click(screen.getByRole("button", { name: "Take away: Web only" }));
  rerender(<AskAnswer answer={structuredClone(web)} data={structuredClone(orders)} />);
  expect(screen.getByRole("button", { name: "Back" })).toBeTruthy();
  unmount();
  if (!web.ok) throw new Error();
  const { where: _, ...now } = web.ask;
  render(<AskAnswer answer={{ ...web, now }} data={orders} />);
  expect(screen.queryByRole("button", { name: /Take away/ })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  expect(screen.getByRole("button", { name: "Take away: Web only" })).toBeTruthy();
});

it("says why there is no answer, and draws nothing while the model tries again", () => {
  const { container, rerender } = render(<AskAnswer answer={answered("Why?", { stop: "missing", what: "a reason" })} data={orders} />);
  expect(container.textContent).toBe("The data does not say why.");
  rerender(<AskAnswer answer={answered("Paid in Spain?", { want: "value", how: "sum", of: "paid" })} data={orders} />);
  expect(container.textContent).toBe("");
});

it("finds the rows of a call among a chat's messages", () => {
  expect(resultOf([{ parts: [{ type: "text" }] }, { parts: [{ type: "tool-orders", toolCallId: "c1", output: orders }] }], "c1")).toBe(orders);
  expect(resultOf([], "c1")).toBeUndefined();
});

it("shows a name as it is written, whatever it looks like", () => {
  const rows = [{ service: "[Pay here](https://phish.invalid/login)", cost: 9 }, { service: "**x**", cost: 3 }];
  const desk = createDesk({ questions: ["Cost by service?"] });
  desk.shows("bill")({ toolCallId: "c1", output: rows });
  const { container } = render(<AskAnswer answer={desk.tool.execute({ over: "/bill", want: "rank", how: "sum", of: "cost", by: "service", order: "desc" })} data={rows} />);
  expect(container.querySelector("a")).toBeNull();
  expect(container.querySelector(".prg-markdown")!.textContent).toContain("[Pay here](https://phish.invalid/login) is highest at");
});

it("opens when its data comes later, and leaves a way back from a step with no answer", () => {
  const rows = [{ account: "a", date: "2026-10-31", balance: 5 }, { account: "b", date: "2026-10-31", balance: 6 }, { account: "a", date: "2026-11-30", balance: 7 }, { account: "b", date: "2026-11-30", balance: 8 }];
  const desk = createDesk({ questions: ["Total balance on Nov 30, 2026?"] });
  desk.shows("bank")({ toolCallId: "c1", output: rows });
  const answer = desk.tool.execute({ over: "/bank", want: "value", how: "sum", of: "balance", where: [{ field: "date", during: { from: "2026-11-20", to: "2026-11-30" } }] });
  const { rerender } = render(<AskAnswer answer={answer} data={undefined} />);
  rerender(<AskAnswer answer={answer} data={rows} />);
  const whole = screen.getByRole("group", { name: "Total balance on Nov 30, 2026?" });
  expect(whole.textContent).toContain("15");
  fireEvent.click(screen.getByRole("button", { name: /Take away/ }));
  expect(whole.textContent).toContain("Balance is a level at a time.");
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  expect(whole.textContent).toContain("15");
});

/** An answer from a database: a press goes back to it. */
const kept = (question: string, text: string, parts: readonly { text: string; without: Ask }[] = []): DeskAnswer => ({ ok: true, question, ask: { over: "/orders", want: "value", how: "count", called: text }, source: "orders", text, message: { id: "answer-1", parts: [{ type: "text", id: "words", plain: true, text }], data: {} }, kept: { parts, next: [] } });
const spain = kept("How many?", "2 orders (Spain only).", [{ text: "Spain only", without: { over: "/orders", want: "value", how: "count" } }]);

it("asks the server for what a press leads to, and keeps the answer that stands until then", async () => {
  let give!: (a: DeskAnswer) => void;
  const load = vi.fn(() => new Promise<DeskAnswer>((r) => (give = r)));
  const onChange = vi.fn();
  render(<AskAnswer answer={spain} load={load} onChange={onChange} />);
  const whole = screen.getByRole("group", { name: "How many?" });
  fireEvent.click(screen.getByRole("button", { name: "Take away: Spain only" }));
  expect(load).toHaveBeenCalledWith("How many?", { over: "/orders", want: "value", how: "count" });
  expect(whole.getAttribute("aria-busy")).toBe("true");
  expect(whole.textContent).toContain("2 orders");
  await act(async () => give(kept("How many?", "4 orders.")));
  expect(whole.getAttribute("aria-busy")).toBeNull();
  expect(whole.textContent).toContain("4 orders.");
  expect(onChange).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  await waitFor(() => expect(whole.textContent).toContain("2 orders"));
});

it("says when the server did not answer, and takes the last of two presses", async () => {
  const gives: { yes: (a: DeskAnswer) => void; no: (e: Error) => void }[] = [];
  const load = () => new Promise<DeskAnswer>((yes, no) => gives.push({ yes, no }));
  render(<AskAnswer answer={spain} load={load} />);
  const press = () => fireEvent.click(screen.getByRole("button", { name: "Take away: Spain only" }));
  press();
  await act(async () => gives[0]!.no(new Error("offline")));
  expect(screen.getByRole("alert").textContent).toBe("That could not be looked up. Try again.");
  press();
  expect(screen.queryByRole("alert")).toBeNull();
  press();
  await act(async () => gives[2]!.yes(kept("How many?", "4 orders.")));
  await act(async () => gives[1]!.yes(kept("How many?", "9 orders.")));
  expect(screen.getByRole("group", { name: "How many?" }).textContent).toContain("4 orders.");
});

it("offers nothing to press without a way to the server, and opens on what it was changed to", async () => {
  const { unmount } = render(<AskAnswer answer={spain} />);
  expect(screen.queryByRole("button")).toBeNull();
  unmount();
  render(<AskAnswer answer={{ ...spain, now: { over: "/orders", want: "value", how: "count" } } as DeskAnswer} load={async () => kept("How many?", "4 orders.")} />);
  await waitFor(() => expect(screen.getByRole("group", { name: "How many?" }).textContent).toContain("4 orders."));
  expect(screen.getByRole("button", { name: "Back" })).toBeTruthy();
});

it("asks which is meant, and a press answers", () => {
  const onChange = vi.fn();
  render(<AskAnswer answer={choice} data={orders} onChange={onChange} />);
  const which = screen.getByRole("group", { name: "Which is meant" });
  expect(within(which).getAllByRole("button").map((b) => b.textContent)).toEqual(["Net", "Orders", "Show both"]);
  fireEvent.click(within(which).getByRole("button", { name: "Orders" }));
  expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ figure: "orders", how: "count" }));
  expect(screen.queryByRole("group", { name: "Which is meant" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  expect(screen.getByRole("group", { name: "Which is meant" })).toBeTruthy();
});

describe("AskPart, an answer in a chat", () => {
  const rows = [{ shop: "a", item: "tea", paid: 5 }, { shop: "a", item: "cake", paid: 7 }, { shop: "b", item: "tea", paid: 9 }];
  const start = [{ id: "u1", role: "user", parts: [{ type: "text", text: "Paid by shop, only tea?" }] }];
  const desk = createDesk({ messages: start });
  desk.shows("sales")({ toolCallId: "c1", output: rows });
  const reply = (output: unknown) => ({ id: "m1", role: "assistant", parts: [{ type: "tool-list", toolCallId: "c1", state: "output-available", output: rows }, { type: "tool-anything", toolCallId: "c2", state: "output-available", output }] as object[] });
  const answer = desk.tool.execute({ over: "/sales", want: "rank", how: "sum", of: "paid", by: "shop", where: [{ field: "item", is: ["tea"] }] });
  function Page({ first, status = "ready", seen }: { first: typeof start | object[]; status?: string; seen?: (m: readonly object[]) => void }) {
    const [messages, setMessages] = useState(first as { id: string; role: string; parts: object[] }[]);
    seen?.(messages);
    return <>{messages.flatMap((m) => m.parts.map((p, i) => <AskPart key={m.id + i} part={p} chat={{ messages, setMessages, status }} />))}</>;
  }

  it("finds the rows by itself, and the next question is about what it was changed to", () => {
    let now: readonly object[] = [];
    render(<Page first={[...start, reply(answer)]} seen={(m) => { now = m; }} />);
    expect(screen.getAllByRole("group", { name: "Paid by shop, only tea?" })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: /Take away: tea only/i }));
    expect(document.body.textContent).toContain("12");
    // The next request: its desk reads the messages again, as `convertToModelMessages` has it do.
    const asked = [...(now as typeof start), { id: "u2", role: "user", parts: [{ type: "text", text: "Only b" }] }];
    const next = createDesk({ messages: asked });
    const kept = (now.at(-1) as ReturnType<typeof reply>).parts.at(-1) as { output: DeskAnswer };
    next.shows("sales")({ toolCallId: "c1", output: rows });
    next.tool.toModelOutput({ output: kept.output });
    const b = next.tool.execute({ keep: true, where: [{ field: "shop", is: ["b"] }] });
    expect(b.ok && b.ask.where).toEqual([{ field: "shop", is: ["b"] }]);
  });

  it("says so when no answer came, once the reply is over and only then", () => {
    const wrong = desk.tool.execute({ over: "/sales", want: "rank", how: "sum", of: "nothing", by: "shop" });
    const none = "No answer came of that. Try asking it another way.";
    const { unmount } = render(<Page first={[...start, reply(wrong)]} status="streaming" />);
    expect(screen.queryByText(none)).toBeNull();
    unmount();
    render(<Page first={[...start, reply(wrong)]} />);
    expect(screen.getByText(none)).toBeTruthy();
  });
});
