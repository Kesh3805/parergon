import { describe, expect, it } from "vitest";
import { compose, mcpOutput, readResult, readTools, type Problem } from "../src/index.js";

const orders = { orders: [{ id: 1, city: "Oslo", total_usd: 12.5 }, { id: 2, city: "Lima", total_usd: 30 }] };
const text = (...all: readonly string[]) => all.map((t) => ({ type: "text", text: t }));
const seen = (result: unknown) => {
  const problems: Problem[] = [];
  const read = readResult(result, { onProblem: (p) => problems.push(p) });
  return { ...read, problems, drawn: JSON.stringify(Object.values(compose({ messageId: "m", ...read }).surface?.nodes ?? {}).map((n) => [n.type, n.props])) };
};

describe("a result of the Model Context Protocol", () => {
  it.each([
    ["structured content", { content: text("Two orders."), structuredContent: orders }],
    ["structured content beside its own copy as text", { content: text(JSON.stringify(orders)), structuredContent: orders, isError: false, _meta: {} }],
    ["JSON as text", { content: text(JSON.stringify(orders, null, 2)) }],
  ])("is read as its data: %s", (_, result) => {
    const plain = readResult(orders);
    expect(readResult(result)).toEqual(plain);
    expect(plain.descriptors[0]!.path).toBe("/orders");
  });
  it("puts rows together that came as one text each", () => {
    expect(readResult({ content: text(...orders.orders.map((o) => JSON.stringify(o))) })).toEqual(readResult(orders.orders));
  });
  it("draws words as words, all of them", () => {
    const { drawn, data } = seen({ content: text("No orders found.", "Try another month.") });
    expect(drawn).not.toContain("Table");
    expect(JSON.stringify(data)).toContain("No orders found.\\n\\nTry another month.");
  });
  it("keeps the words when only some of the texts are data", () => {
    expect(JSON.stringify(readResult({ content: text("Here:", "{\"a\":1}") }).data)).toContain("Here:");
  });
  it("never lays out the bytes of a picture, and says that it was left", () => {
    const { descriptors, problems } = seen({ content: [{ type: "image", data: "iVBORw0KGgo=", mimeType: "image/png" }] });
    expect(descriptors).toEqual([]);
    expect(problems).toEqual([{ path: "/content", reason: "not-shown" }]);
  });
  it("leaves a record of your own that has content too", () => {
    const page = { id: 4, title: "Prices", content: [{ type: "text", text: "Hello" }] };
    expect(mcpOutput(page)).toBeUndefined();
    expect(readResult(page).data).toEqual(page);
    expect(mcpOutput({ content: [{ kind: "text" }] })).toBeUndefined();
    expect(mcpOutput({ content: "text" })).toBeUndefined();
  });
  it("says that the tool failed", () => {
    expect(mcpOutput({ content: text("Rate limited"), isError: true })).toEqual({ text: "Rate limited", failed: true, more: false });
  });
  it("is read the same in a message", () => {
    const part = { id: "a", type: "tool" as const, toolCallId: "a", toolName: "orders", state: "complete" as const, dataPath: "/tools/a" };
    const read = readTools({ parts: [part], data: { tools: { a: { content: text(JSON.stringify(orders)) } } } }, { orders: "auto" });
    expect(read.message.data).toEqual({ tools: { a: orders } });
    expect(read.descriptors[0]!.path).toBe("/tools/a/orders");
  });
});
