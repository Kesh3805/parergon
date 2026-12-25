/** An answer that changes where it stands: its parts come off, its steps lead on, and Back undoes both. No model is asked. */
import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { AskAnswer, createDesk, resultOf, type DeskAnswer } from "../src/ask/index.js";

const orders = { currency: "EUR", orders: Array.from({ length: 24 }, (_, i) => ({ order: i + 1, market: ["Germany", "France", "Spain"][i % 3], channel: i % 2 ? "Web" : "Shop", paid: 100 + i })) };
const answered = (question: string, ask: object): DeskAnswer => {
  const desk = createDesk({ questions: [question] });
  desk.shows("orders")({ toolCallId: "c1", output: orders });
  return desk.tool.execute({ over: "/orders/orders", ...ask });
};
const web = answered("Paid by market on the web?", { want: "rank", how: "sum", of: "paid", by: "market", order: "desc", where: [{ field: "channel", is: ["Web"] }] });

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

  fireEvent.click(within(screen.getByRole("group", { name: "Go on" })).getByRole("button", { name: "By channel" }));
  expect(whole.textContent).toContain("Web");
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  fireEvent.click(screen.getByRole("button", { name: "Back" }));
  expect(whole.textContent).toBe(before);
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
