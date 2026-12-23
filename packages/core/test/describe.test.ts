import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { compose, describeData, resolvePointer, toolDescriptors, type DataDescriptor } from "../src/index.js";
import { fromUIMessage } from "../src/adapters/index.js";

const drawn = (data: unknown, descriptors: readonly DataDescriptor[] = describeData(data)) =>
  Object.values(compose({ messageId: "m", data, descriptors }).surface?.nodes ?? {}).map((n) => n.type).filter((t) => t !== "Stack" && t !== "Grid" && t !== "Section");

const months = [{ month: "2026-01", revenue: 398 }, { month: "2026-02", revenue: 421 }, { month: "2026-03", revenue: 446 }];
const regions = [{ region: "West", revenue: 3 }, { region: "North", revenue: 2 }];

describe("describeData", () => {
  it("finds the figures, the trend and the rows, with a currency said once at the top", () => {
    const data = { currency: "USD", total: 1265, months, regions };
    expect(describeData(data)).toEqual([
      { path: "/total", kind: "metric", label: "Total", unit: "USD" },
      { path: "/months", kind: "series", label: "Revenue by month", unit: "USD", time: { field: "month", grain: "month" }, measures: ["revenue"] },
      { path: "/regions", kind: "table", label: "Regions", key: "region", unit: "USD", whole: false, measures: ["revenue"] },
    ]);
    expect(drawn(data)).toEqual(["Kpi", "LineChart", "BarChart", "Table"]);
  });

  it("draws bare rows, and says no unit when nothing names one", () => {
    const [says] = describeData(months);
    expect(says).toMatchObject({ path: "", kind: "series" });
    expect(says).not.toHaveProperty("unit");
    expect(drawn(months)).toEqual(["LineChart"]);
    expect(drawn(regions)).toEqual(["BarChart", "Table"]);
  });

  it("reads a unit from a field's own name", () => {
    expect(describeData({ latencyMs: 212, errorPct: 0.4, revenue_usd: 5, plain: 1 }).map((d) => [d.label, d.unit])).toEqual([["Latency", "ms"], ["Error", "%"], ["Revenue", "USD"], ["Plain", undefined]]);
  });

  it("does not put a dollar sign on a count, or on Stripe's lower-case cents", () => {
    expect(describeData({ currency: "USD", sales: 5, sales_count: 3, orders: 2 }).map((d) => d.unit)).toEqual(["USD", undefined, undefined]);
    expect(describeData({ currency: "usd", amount: 1999 }).map((d) => d.unit)).toEqual([undefined]);
    expect(describeData({ currency: "USD", amount_cents: 1999 }).map((d) => d.unit)).toEqual(["USD/100"]);
  });

  it("never calls rows parts of a whole: a donut is for whoever knows they are", () => {
    const rows = [{ product: "Tent", price: 179, currency: "USD" }, { product: "Stove", price: 45, currency: "USD" }];
    expect(drawn(rows)).toEqual(["BarChart", "Table"]);
    const said: DataDescriptor = { path: "", kind: "table", unit: "USD" };
    expect(drawn(rows, [said])).toEqual(["DonutChart"]);
    expect(drawn(rows, [{ ...said, whole: false }])).toEqual(["BarChart", "Table"]);
    expect(drawn([{ channel: "Email", sales_pct: 80 }, { channel: "Search", sales_pct: 70 }])).toEqual(["BarChart", "Table"]);
  });

  it("money is what a name ends in, so errors, rates and hours are not", () => {
    const money = ["total", "total_paid", "sales_tax", "revenue_per_user"];
    const not = ["total_errors", "refund_rate", "cost_micros", "hours_spent", "users_total", "percent_of_sales"];
    const units = (names: string[]) => names.map((n) => describeData({ currency: "USD", [n]: 5 })[0]!.unit);
    expect(units(money)).toEqual(money.map(() => "USD"));
    expect(units(not)).toEqual(not.map(() => undefined));
  });

  it("a currency that cannot be used hides the one around it, and is still shown", () => {
    expect(describeData({ currency: "USD", payment: { currency: "usd", amount: 1999 } })).toEqual([{ path: "/payment", kind: "record", label: "Payment" }]);
    expect(describeData({ currency: "USD", payment: { currency_code: "EUR", amount: 5 } })).toMatchObject([{ path: "/payment/amount", unit: "EUR" }]);
    const rows = [{ shop: "A", revenue: 5, currency: "usd" }, { shop: "B", revenue: 7, currency: "usd" }];
    expect(describeData({ currency: "USD", rows })[0]).not.toHaveProperty("unit");
  });

  it("a row with no currency takes the one around the rows, and never another row's", () => {
    const shops = [{ shop: "A", revenue: 5, currency: "USD" }, { shop: "B", revenue: 7 }];
    expect(drawn(shops)).toEqual(["Table"]);
    expect(describeData(shops)[0]).not.toHaveProperty("unit");
    expect(describeData({ currency: "USD", shops })).toMatchObject([{ unit: "USD", measures: ["revenue"] }]);
    expect(drawn({ currency: "EUR", shops })).toEqual(["Table"]);
  });

  it("keeps the word cents until a currency can say it", () => {
    expect(describeData({ amount_cents: 1999 })).toEqual([{ path: "/amount_cents", kind: "metric", label: "Amount cents" }]);
    expect(describeData({ currency: "USD", amount_cents: 1999 })[0]!.label).toBe("Amount");
  });

  it("uses a unit beside the one figure it can be about", () => {
    const temps = [{ day: "2026-01-01", temp: 3, unit: "°C" }, { day: "2026-01-02", temp: 4, unit: "°C" }];
    expect(describeData(temps)).toMatchObject([{ label: "Temp by day", unit: "°C" }]);
    expect(drawn(temps)).toEqual(["LineChart"]);
    expect(drawn([temps[0]!, { ...temps[1]!, unit: undefined }])).toEqual(["Table"]);
    const two = temps.map((t) => ({ ...t, wind: 9 }));
    expect(describeData(two).map((d) => d.unit)).toEqual([undefined, undefined, undefined]);
    expect(drawn(two)).toEqual(["LineChart", "LineChart", "Table"]);
    const prices = [{ day: "2026-01-01", price: 3, unit: "kg" }, { day: "2026-01-02", price: 4, unit: "kg" }];
    expect(describeData(prices)[0]).not.toHaveProperty("unit");
    expect(drawn({ currency: "USD", prices })).toEqual(["Table"]);
  });

  it("part numbers are not years", () => {
    expect(drawn([{ sku: "2024", units: 81 }, { sku: "2025", units: 3 }])).toEqual(["BarChart", "Table"]);
    expect(drawn([{ room: "2024", guests: 81 }, { room: "2025", guests: 3 }])).toEqual(["Table"]);
    expect(drawn([{ fiscal_year: "2024", visits: 81 }, { fiscal_year: "2025", visits: 3 }])).toEqual(["LineChart"]);
  });

  it("several readings in one day are not a trend by day", () => {
    const at = (time: string, temp: number) => ({ time, temp });
    expect(drawn([at("2026-01-01T00:00", 3), at("2026-01-01T01:00", 4)])).toEqual(["Table"]);
    expect(describeData([at("2026-01-01T06:00", 3), at("2026-01-02T06:00", 4)])[0]!.label).toBe("Temp by date");
  });

  it("a date written in full is as far apart as its field says", () => {
    const rows = [{ month: "2026-01-01T00:00:00Z", orders: 3 }, { month: "2026-02-01T00:00:00Z", orders: 4 }];
    expect(describeData(rows)).toMatchObject([{ label: "Orders by month", time: { field: "month", grain: "month" } }]);
  });

  it("status codes and moments in seconds are not compared", () => {
    expect(drawn([{ endpoint: "/a", status: 200 }, { endpoint: "/b", status: 503 }])).toEqual(["Table"]);
    expect(drawn([{ host: "a", updated: 1767225600 }, { host: "b", updated: 1767225900 }])).toEqual(["Table"]);
    expect(drawn([{ team: "a", closed: 5 }, { team: "b", closed: 3 }])).toEqual(["BarChart", "Table"]);
  });

  it("two currencies stay in a table", () => {
    expect(drawn([{ shop: "A", revenue: 500, currency: "USD" }, { shop: "B", revenue: 90000, currency: "JPY" }])).toEqual(["Table"]);
  });

  it("measures with units nobody named do not share an axis", () => {
    const rows = months.map((m, i) => ({ ...m, orders: i }));
    expect(describeData(rows).map((d) => d.measures)).toEqual([["revenue"], ["orders"]]);
    expect(drawn([{ store: "A", rating: 4, staff: 9 }, { store: "B", rating: 5, staff: 7 }])).toEqual(["Table"]);
  });

  it("keeps every field: what a chart or a list would leave out is in a table", () => {
    expect(drawn(months.map((m) => ({ ...m, note: "x" })))).toEqual(["LineChart", "Table"]);
    expect(drawn(months.map((m, i) => ({ ...m, source: i ? 4 : "a" })))).toEqual(["LineChart", "Table"]);
    expect(drawn(months.map((m) => ({ ...m, sku: "T-1" })))).toEqual(["LineChart", "Table"]);
    expect(drawn(months.map((m) => ({ ...m, currency: "usd" })))).toEqual(["LineChart", "Table"]);
    expect(drawn(months.map((m, id) => ({ id, ...m, currency: "USD" })))).toEqual(["LineChart"]);
    expect(drawn({ total: null, orders: 5 })).toEqual(["KeyValue"]);
    expect(drawn([{ task: "Count", done: true }, { task: "Close", done: false }])).toEqual(["Checklist"]);
    expect(drawn([{ task: "Count", done: true, owner: "Ana" }, { task: "Close", done: false, owner: "Bo" }])).toEqual(["Table"]);
    expect(drawn([{ title: "Launch", date: "2026-05-01" }, { title: "Review", date: "2026-06-01" }])).toEqual(["Timeline"]);
  });

  it("newest first is still a line, drawn oldest first; any other order is not", () => {
    const data = [...months].reverse();
    expect(drawn(data)).toEqual(["LineChart"]);
    const { surface, diagnostics } = compose({ messageId: "m", data, descriptors: describeData(data) });
    expect(Object.values(surface!.nodes)[0]!.props!["data"]).toEqual({ path: "", pipe: [{ sort: { field: "month" } }] });
    expect(diagnostics).toEqual([]);
    expect(drawn([months[1]!, months[0]!, months[2]!])).toEqual(["Table"]);
    expect(drawn([...months, ...months])).toEqual(["Table"]);
  });

  it("a list of things with dates on them is not a trend", () => {
    const repo = (full_name: string, stars: number, created_at: string) => ({ full_name, stars, created_at });
    expect(drawn([repo("a/b", 120, "2024-01-02"), repo("c/d", 80, "2024-03-02")])).toEqual(["BarChart", "Table"]);
  });

  it("decimals kept as text are not names", () => {
    expect(drawn([{ month: "2026-01-01", revenue: "1200.50" }, { month: "2026-02-01", revenue: "1300.00" }])).toEqual(["Table"]);
  });

  it("one thing is a record, and an id is not a figure", () => {
    const order = { orderId: 81, status: "shipped", total: 52, currency: "USD", items: [{ name: "Tent", price: 52, quantity: 1 }] };
    expect(drawn(order)).toEqual(["KeyValue", "Table"]);
    const fields = Object.values(compose({ messageId: "m", data: order, descriptors: describeData(order) }).surface!.nodes).find((n) => n.type === "KeyValue")!.props!["fields"];
    expect(fields).toContainEqual({ key: "total", label: "Total", unit: "USD" });
    expect(fields).toContainEqual({ key: "orderId", label: "Order ID" });
  });

  it("leaves out how a page of results was fetched", () => {
    expect(describeData({ success: true, page: 1, limit: 20, items: regions }).map((d) => d.path)).toEqual(["/items"]);
    expect(describeData({ limit: 5000, items: regions }).map((d) => d.path)).toEqual(["/limit", "/items"]);
    expect(describeData({ page: "/home", items: regions }).map((d) => d.path)).toEqual(["", "/items"]);
  });

  it("shows that a request failed", () => {
    expect(drawn({ ok: false, data: [] })).toEqual(["KeyValue"]);
    expect(drawn({ success: false, error: "Too many requests", items: [] })).toEqual(["KeyValue"]);
    expect(drawn({ ok: true, data: [] })).toEqual([]);
  });

  it("does not pass off what is around the rows as the rows", () => {
    expect(describeData({ edges: [{ cursor: "a", node: { name: "Ana" } }] })).toEqual([]);
    expect(describeData({ issues: { nodes: [{ title: "Bug", votes: 3 }] } })[0]!.label).toBe("Issues");
  });

  it("says nothing about what it cannot draw", () => {
    for (const nothing of [null, "text", true, [], {}, [1, 2], { tags: ["a"] }, { time: ["2026-01-01"], temp: [3] }, undefined]) expect(describeData(nothing)).toEqual([]);
  });

  it("any JSON gives paths that lead somewhere, and a composition without an error", () => {
    fc.assert(
      fc.property(fc.jsonValue({ maxDepth: 5 }), (data) => {
        const says = describeData(data);
        expect(says.length).toBeLessThanOrEqual(12);
        for (const { path } of says) expect(resolvePointer(data, path).state).toBe("present");
        expect(compose({ messageId: "m", data, descriptors: says }).diagnostics.filter((d) => d.severity === "error")).toEqual([]);
      }),
      { numRuns: 1500 },
    );
  });
});

describe("toolDescriptors", () => {
  const call = (id: string, name: string, output: unknown) => ({ type: `tool-${name}`, toolCallId: id, state: "output-available", input: {}, output }) as const;
  const message = fromUIMessage({ id: "m", role: "assistant", parts: [call("c/1", "getSales", { total: 5 }), call("c2", "getSales", { total: 7 }), call("c3", "getStaff", { staff: 4 })] }, { trustedTools: ["getSales"] });

  it("finds each call by its tool, whatever the ids are", () => {
    const says = toolDescriptors(message, { getSales: [{ path: "/total", kind: "metric", label: "Sales" }] });
    expect(says.map((d) => resolvePointer(message.data, d.path))).toEqual([{ state: "present", value: 5 }, { state: "present", value: 7 }]);
    expect(toolDescriptors(message, { getSales: "auto" }).map((d) => d.path)).toEqual(["/tools/c~11/total", "/tools/c2/total"]);
  });

  it("numbers a call that repeats a label, and never shows the call's id", () => {
    const labels = (tools: Parameters<typeof toolDescriptors>[1], from = message) => toolDescriptors(from, tools).map((d) => d.label);
    expect(labels({ getSales: "auto" })).toEqual(["Total", "Total (2)"]);
    expect(labels({ getSales: [{ path: "/total", kind: "metric", label: "Sales" }] })).toEqual(["Sales", "Sales (2)"]);
    expect(labels({ getSales: [{ path: "", kind: "record" }] })).toEqual(["Get sales", "Get sales (2)"]);
    const uneven = fromUIMessage({ id: "m", role: "assistant", parts: [call("1", "a", { x: 5 }), call("2", "b", { x: 7, y: 1 }), call("3", "a", { x: 9, y: 2 }), call("4", "a", { z: 1 })] }, { trustedTools: ["a", "b"] });
    expect(labels({ a: "auto", b: "auto" }, uneven)).toEqual(["X", "X (2)", "Y (2)", "X (3)", "Y (3)", "Z"]);
  });

  it("a tool that was not trusted is not described", () => {
    expect(toolDescriptors(message, { getStaff: "auto" })).toEqual([]);
  });
});

it("shows a column of mixed values, and does not say cents over a price in dollars", () => {
  const data = { currency: "USD", rows: [{ name: "A", amount_cents: 1999, note: 1 }, { name: "B", amount_cents: 500, note: "late" }] };
  const { surface } = compose({ messageId: "m", data, descriptors: describeData(data) });
  const drawn = JSON.stringify(surface);
  expect(drawn).toContain('"key":"note"');
  expect(drawn).toContain('"label":"Amount"');
  expect(drawn).not.toContain("Amount cents");
});

it("names rows that are past the limits, so that drawing them says why they are missing", () => {
  const data = { rows: Array.from({ length: 10_001 }, (_, i) => ({ a: i })) };
  const says = describeData(data);
  expect(says).toEqual([{ path: "/rows", kind: "table", label: "Rows" }]);
  expect(compose({ messageId: "m", data, descriptors: says }).diagnostics).toContainEqual(expect.objectContaining({ code: "data.invalid", pointer: "/rows" }));
});

it("stops on an object that holds itself many times over", () => {
  const loop: Record<string, unknown> = {};
  for (let i = 0; i < 60; i++) loop[`k${i}`] = loop;
  const began = performance.now();
  expect(describeData(loop)).toEqual([]);
  expect(performance.now() - began).toBeLessThan(2000);
});

it("keeps both answers when a tool described with a factId is called twice", () => {
  const part = (id: string) => ({ type: "tool", toolName: "total", toolCallId: id, dataPath: `/${id}` }) as never;
  const says = toolDescriptors({ parts: [part("a"), part("b")], data: { a: { n: 1 }, b: { n: 2 } } }, { total: [{ path: "/n", kind: "metric", label: "Total", factId: "t" }] });
  expect(says.map((d) => [d.label, d.factId])).toEqual([["Total", "t"], ["Total (2)", "t (2)"]]);
});
