import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { inspectResult, ToolAnswer } from "../src/tool-answer/index.js";
import { RESULTS } from "./tool-results.js";
import { ParergonProvider } from "../src/provider.js";

afterEach(cleanup);
const order = (price: number, total: number, currency = "USD") => ({ order_id: "A-1", currency, items: [{ name: "Mug", quantity: 2, price }], total });
const parcel = { tracking_number: "1Z9", carrier: "UPS", status: "In transit", events: [{ time: "2026-12-20T10:00:00Z", status: "Picked up", location: "Berlin" }] };
const months = { months: [{ month: "2026-04", revenue: 471000 }, { month: "2026-05", revenue: 489000 }, { month: "2026-06", revenue: 522000 }] };

describe("what a result is drawn as", () => {
  it.each(RESULTS)("%s", (_, card, result) => expect(inspectResult(result).card?.type).toBe(card));
  it("is a finished card when there is one for the whole of it", () => {
    expect(inspectResult(order(12.25, 24.5)).draws).toEqual(["Receipt"]);
    expect(inspectResult({ order: order(12.25, 24.5) }).draws).toEqual(["Receipt"]);
    expect(inspectResult(parcel).draws).toEqual(["Parcel"]);
  });
  it("is laid out from the data when a card would show only a part", () => {
    expect(inspectResult({ order: order(12.25, 24.5), parcel }).card).toBeUndefined();
    expect(inspectResult(months).draws).toContain("LineChart");
    expect(inspectResult(parcel, { cards: false }).card).toBeUndefined();
  });
  it.each([["USD", order(1250, 2500)], ["usd", order(1250, 2500, "usd")], ["text", { ...order(0, 0), items: [{ name: "Mug", quantity: 2, price: "1250" }], total: "2500" }]])("is never a receipt while its amounts may be in cents: %s", (_, result) => {
    const seen = inspectResult(result);
    expect(seen.card).toBeUndefined();
    expect(seen.problems).toContainEqual({ path: "/total", reason: "cents-or-whole", currency: "USD" });
  });
  it("is a receipt again when a fix says what the amounts are in, and drawn in whole units", () => {
    const cents = { "/total": { unit: "USD/100" }, "/items/*/price": { unit: "USD/100" } };
    const seen = inspectResult(order(1250, 2500), { fixes: cents });
    expect([seen.card?.type, seen.card?.data, seen.problems]).toEqual(["Receipt", order(12.5, 25), []]);
    expect(inspectResult(order(1250, 2500), { fixes: { "/total": { unit: "USD" }, "/items/*/price": { unit: "USD" } } }).card?.data).toEqual(order(1250, 2500));
  });
  it("takes one word for all of the money", () => {
    const cents = inspectResult(order(1225, 2450, "usd"), { amounts: "cents" });
    expect([cents.card?.data, cents.problems]).toEqual([order(12.25, 24.5, "usd"), []]);
    expect(inspectResult(order(1225, 2450), { amounts: "whole" }).card?.data).toEqual(order(1225, 2450));
    // Half a cent a mug is still cents, and so is a total of them.
    expect(inspectResult(order(12.5, 24.5), { amounts: "cents" }).card?.data).toEqual(order(0.125, 0.245));
    // A dinar has a thousand parts.
    expect(inspectResult(order(1225, 2450, "KWD"), { amounts: "cents" }).card).toBeUndefined();
    expect(inspectResult(order(1225, 2450, "JPY"), { amounts: "cents" }).card?.data).toEqual(order(1225, 2450, "JPY"));
    // Where no currency is named, nothing is divided and nothing gets a sign, and that is said.
    const plain = inspectResult(months, { amounts: "cents" });
    expect(plain).toEqual({ ...inspectResult(months), problems: [{ path: "", reason: "no-amounts" }] });
    expect(inspectResult({ status: "none" }, { amounts: "cents" }).problems).toEqual([]);
    const named = inspectResult(months, { amounts: "cents", fixes: { "/months/*/revenue": { unit: "USD/100" } } });
    expect(named.problems).toEqual([]);
  });
  it("never draws an amount that is still in cents, whatever the shop calls it", () => {
    const bill = (unit: number, delivery: number, total: number, more = {}) => ({ purchase: { id: "p1", placed_at: "2026-12-17T14:20:00Z", ccy: "usd", line_items: [{ title: "Planter", qty: 2, unit_price: unit }], delivery, grand_total: total, ...more } });
    expect(inspectResult(bill(3400, 800, 7600)).problems.map((p) => p.reason)).toContain("cents-or-whole");
    expect(inspectResult(bill(3400, 800, 7600)).card).toBeUndefined();
    const seen = inspectResult(bill(3400, 800, 7600), { amounts: "cents" });
    expect([seen.card?.type, seen.card?.data, seen.problems]).toEqual(["Receipt", bill(34, 8, 76), []]);
    // Under "All fields" as well.
    expect(JSON.stringify(seen.descriptors)).toContain('"delivery":{"unit":"USD/100"}');
    // Any amount that a card has a place for and the layout did not take for money.
    for (const [name, value] of [["currency", "dollars"], ["money", "USD"]]) {
      const { ccy: _, ...rest } = bill(3400, 800, 7600).purchase;
      const card = inspectResult({ ...rest, [name!]: value }, { amounts: "cents" }).card;
      expect(JSON.stringify(card?.data ?? null)).not.toContain("3400");
      expect(inspectResult({ ...rest, [name!]: value }, { amounts: "cents" }).problems.length).toBeGreaterThan(0);
    }
  });
  it("keeps an amount in cents when only its label is corrected", () => {
    const refunds = { currency: "EUR", reasons: [{ reason: "Double charge", amount: 128450 }, { reason: "Outage", amount: 64200 }] };
    const fixes = { "/reasons/*/amount": { label: "Refunded" } };
    expect(inspectResult(refunds, { amounts: "cents", fixes }).problems).toEqual([]);
    const { container } = render(<ToolAnswer result={refunds} amounts="cents" fixes={fixes} />);
    for (const text of ["€1,284.50", "€642.00", "Refunded"]) expect(container.textContent).toContain(text);
  });
  it("does not say where a parcel is when nothing has happened to it yet", () => {
    expect(inspectResult({ ...parcel, events: [] }).card).toBeUndefined();
  });
  it("heads a chart's table with the name it was given", () => {
    const { container } = render(<ToolAnswer result={months} fixes={{ "/months/*/month": { label: "Billing month" } }} />);
    expect(container.querySelector("th")?.textContent).toBe("Billing month");
  });
  it("is not a card when a fix in cents leads nowhere", () => {
    expect(inspectResult(order(12.25, 24.5), { fixes: { "/totl": { unit: "USD/100" } } }).card).toBeUndefined();
  });
  it("reads JSON sent as text, and results of the Model Context Protocol", () => {
    for (const sent of [JSON.stringify(months), { content: [{ type: "text", text: JSON.stringify(months) }] }, { content: [{ type: "text", text: "Three months." }], structuredContent: months, isError: false }]) expect(inspectResult(sent).data).toEqual(months);
  });
  it("takes a record that only looks like a protocol's for what it is", () => {
    const page = { id: 4, title: "Prices", content: [{ type: "text", text: "Hello" }] };
    expect(inspectResult(page).draws).not.toEqual([]);
  });
  it.each([["words", "Done."], ["broken JSON", "{ no"], ["nothing", null], ["not yet", undefined], ["empty", {}], ["no rows", []], ["an error", { content: [{ type: "text", text: "{\"a\":1}" }], isError: true }], ["words from the protocol", { content: [{ type: "text", text: "Done." }] }]])("is the fallback for %s", (_, result) => {
    expect(inspectResult(result).draws).toEqual([]);
    render(<ToolAnswer result={result} fallback={<b>as before</b>} />);
    expect(screen.getByText("as before")).toBeTruthy();
  });
});

describe("ToolAnswer", () => {
  it("draws a receipt with no provider, and the rest of the record when asked", () => {
    const { container } = render(<ToolAnswer result={{ ...order(12.25, 24.5), warehouse: "Hall 9" }} />);
    expect(container.textContent).toContain("$24.50");
    expect(container.textContent).not.toContain("Hall 9");
    const all = container.querySelector("details")!;
    all.open = true;
    fireEvent(all, new Event("toggle"));
    expect(all.textContent).toContain("Hall 9");
  });
  it("keeps the app's theme, and draws on a server", () => {
    expect(renderToString(<ParergonProvider theme="dark"><ToolAnswer result={parcel} /></ParergonProvider>)).toMatch(/data-parergon-theme="dark"[^]*UPS/);
  });
  it("draws nothing anew, and says a problem once, when the same result comes as a new object", () => {
    const said = vi.fn();
    const { container, rerender } = render(<ToolAnswer result={order(1250, 2500)} onProblem={said} />);
    const [first, times] = [container.querySelector(".prg-message"), said.mock.calls.length];
    rerender(<ToolAnswer result={order(1250, 2500)} onProblem={(p) => said(p)} fixes={{}} />);
    expect([container.querySelector(".prg-message") === first, said.mock.calls.length]).toEqual([true, times]);
    rerender(<ToolAnswer result={order(1250, 9900)} onProblem={said} />);
    expect(container.textContent).toContain("9,900");
  });
});
