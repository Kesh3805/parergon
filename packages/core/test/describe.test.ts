import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { compose, describeData, resolvePointer, toolDescriptors, type DataDescriptor, type FixProblem, type Fixes } from "../src/index.js";
import { fromUIMessage } from "../src/adapters/index.js";

const drawn = (data: unknown, descriptors: readonly DataDescriptor[] = describeData(data)) =>
  Object.values(compose({ messageId: "m", data, descriptors }).surface?.nodes ?? {}).map((n) => n.type).filter((t) => t !== "Stack" && t !== "Grid" && t !== "Section");

const months = [{ month: "2026-01", revenue: 398.5 }, { month: "2026-02", revenue: 421 }, { month: "2026-03", revenue: 446 }];
const regions = [{ region: "West", revenue: 3.5 }, { region: "North", revenue: 2 }];

describe("describeData", () => {
  it("finds the figures, the trend and the rows, with a currency said once at the top", () => {
    const data = { currency: "USD", total: 1265, months, regions };
    expect(describeData(data)).toEqual([
      { path: "/total", kind: "metric", label: "Total", unit: "USD" },
      { path: "/months", kind: "series", label: "Revenue by month", unit: "USD", time: { field: "month", grain: "month" }, measures: ["revenue"] },
      { path: "/regions", kind: "table", label: "Revenue by region", key: "region", unit: "USD", whole: false, measures: ["revenue"] },
    ]);
    expect(drawn(data)).toEqual(["Card", "Kpi", "LineChart", "BarChart"]);
  });

  it("lists what has a status and a date, and does not compare it by its amount", () => {
    const invoices = [{ id: "INV-1", customer: "Harbour", amount: 1840, due: "2026-12-04", status: "open" }, { id: "INV-2", customer: "Lind", amount: 920.5, due: "2026-11-14", status: "overdue" }, { id: "INV-3", customer: "Mesa", amount: 415, due: null, status: "draft" }];
    expect(drawn({ currency: "USD", invoices })).toEqual(["Table"]);
  });

  it("says that a percentile in milliseconds is a time", () => {
    expect(describeData({ p95_ms: 412, p99: 3 }).map((d) => d.label)).toEqual(["P95 time", "P99"]);
  });

  it("draws bare rows, and says no unit when nothing names one", () => {
    const [says] = describeData(months);
    expect(says).toMatchObject({ path: "", kind: "series" });
    expect(says).not.toHaveProperty("unit");
    expect(drawn(months)).toEqual(["LineChart"]);
    expect(drawn(regions)).toEqual(["BarChart"]);
  });

  it("does not guess whether 0.042 is a percentage or a share of one", () => {
    const unit = (errorPct: number) => describeData({ errorPct })[0]!.unit;
    expect([unit(0.042), unit(4.2), unit(1), unit(0)]).toEqual([undefined, "%", "%", "%"]);
  });

  it("finds a total by adding up, whatever the row is called", () => {
    const rows = (last: number) => [{ team: "A", cost: 420 }, { team: "B", cost: 310 }, { team: "C", cost: 70 }, { team: "Company", cost: last }];
    const drawn = (last: number) => Object.values(compose({ messageId: "m", data: rows(last), descriptors: describeData(rows(last)) }).surface!.nodes).some((n) => n.type === "BarChart");
    expect([drawn(800), drawn(801)]).toEqual([false, true]);
  });

  it("reads a unit from a field's own name", () => {
    expect(describeData({ latencyMs: 212, errorPct: 4.2, revenue_usd: 5, plain: 1 }).map((d) => [d.label, d.unit])).toEqual([["Latency", "ms"], ["Error", "%"], ["Revenue", "USD"], ["Plain", undefined]]);
  });

  it("does not put a dollar sign on a count, or on Stripe's lower-case cents", () => {
    expect(describeData({ currency: "USD", sales: 5.5, sales_count: 3, orders: 2 }).map((d) => d.unit)).toEqual(["USD", undefined, undefined]);
    expect(describeData({ currency: "usd", amount: 1999 }).map((d) => d.unit)).toEqual([undefined]);
    expect(describeData({ currency: "USD", amount_cents: 1999 }).map((d) => d.unit)).toEqual(["USD/100"]);
  });

  it("never calls rows parts of a whole: a donut is for whoever knows they are", () => {
    const rows = [{ product: "Tent", price: 179.5, currency: "USD" }, { product: "Stove", price: 45, currency: "USD" }];
    expect(drawn(rows)).toEqual(["BarChart"]);
    const said: DataDescriptor = { path: "", kind: "table", unit: "USD" };
    expect(drawn(rows, [said])).toEqual(["DonutChart"]);
    expect(drawn(rows, [{ ...said, whole: false }])).toEqual(["Card", "BarChart", "Table"]);
    expect(drawn([{ channel: "Email", sales_pct: 80 }, { channel: "Search", sales_pct: 70 }])).toEqual(["BarChart"]);
  });

  it("money is what a name ends in, so errors, rates and hours are not", () => {
    const money = ["total", "total_paid", "sales_tax", "revenue_per_user"];
    const not = ["total_errors", "refund_rate", "cost_micros", "hours_spent", "users_total", "percent_of_sales"];
    const units = (names: string[]) => names.map((n) => describeData({ currency: "USD", [n]: 5.5 })[0]!.unit);
    expect(units(money)).toEqual(money.map(() => "USD"));
    expect(units(not)).toEqual(not.map(() => undefined));
  });

  it("a currency that cannot be used hides the one around it, and is still shown", () => {
    expect(describeData({ currency: "USD", payment: { currency: "usd", amount: 999 } })).toEqual([{ path: "/payment", kind: "record", label: "Payment" }]);
    expect(describeData({ currency: "USD", payment: { currency_code: "EUR", amount: 5.5 } })).toMatchObject([{ path: "/payment/amount", unit: "EUR" }]);
    const rows = [{ shop: "A", revenue: 5, currency: "usd" }, { shop: "B", revenue: 7, currency: "usd" }];
    expect(describeData({ currency: "USD", rows })[0]).not.toHaveProperty("unit");
  });

  it("a row with no currency takes the one around the rows, and never another row's", () => {
    const shops = [{ shop: "A", revenue: 5.5, currency: "USD" }, { shop: "B", revenue: 7 }];
    expect(drawn(shops)).toEqual(["Table"]);
    expect(describeData(shops)[0]).not.toHaveProperty("unit");
    expect(describeData({ currency: "USD", shops })).toMatchObject([{ unit: "USD", measures: ["revenue"] }]);
    // The euro sign is on nothing, so the code says it.
    expect(drawn({ currency: "EUR", shops })).toEqual(["Table", "KeyValue"]);
  });

  it("puts no sign on whole amounts beside a currency, which may be cents, and asks", () => {
    const seen: FixProblem[] = [];
    const ask = (data: unknown, fixes: Fixes = {}) => (seen.splice(0), describeData(data, fixes, (p) => seen.push(p)));
    for (const amount of [124050, 120000]) {
      const data = { currency: "USD", amount };
      expect(ask(data)[0]).toEqual({ path: "/amount", kind: "metric", label: "Amount" });
      expect(seen).toEqual([{ path: "/amount", reason: "cents-or-whole", currency: "USD" }]);
      // The code is not lost with the sign.
      const node = Object.values(compose({ messageId: "m", data, descriptors: describeData(data) }).surface!.nodes).find((n) => n.type === "KeyValue")!;
      expect((node.props["fields"] as { key: string }[]).map((f) => f.key)).toEqual(["currency"]);
    }
    const rows = { currency: "USD", rows: [{ to: "A", amount: 124050, fee: 90 }, { to: "B", amount: 86000, fee: 70 }] };
    ask(rows);
    expect(seen.map((p) => p.path).sort()).toEqual(["/rows/*/amount", "/rows/*/fee"]);
    // Told once, it is settled for every row, and nothing is asked again.
    const says = ask(rows, { "/rows/*/amount": { unit: "USD/100" }, "/rows/*/fee": { unit: "USD/100" } });
    expect(says).toMatchObject([{ path: "/rows", unit: "USD/100" }]);
    expect(seen).toEqual([]);
  });

  it("asks about a tool's result by the tool's name, with paths from its own output", () => {
    const part = { id: "a", type: "tool" as const, toolCallId: "a", toolName: "getRefund", state: "complete" as const, dataPath: "/a" };
    const seen: unknown[] = [];
    toolDescriptors({ parts: [part], data: { a: { currency: "USD", amount: 1999 } } }, { getRefund: "auto" }, (problem, tool) => seen.push([tool, problem]));
    expect(seen).toEqual([["getRefund", { path: "/amount", reason: "cents-or-whole", currency: "USD" }]]);
  });

  it("knows whole units by one part of a unit, by the name, or by a currency without cents", () => {
    expect(describeData({ currency: "USD", total: 900, rows: [{ to: "A", amount: 12.5 }, { to: "B", amount: 7 }] }).map((d) => d.unit)).toEqual(["USD", "USD"]);
    expect(describeData({ total_usd: 900 })[0]!.unit).toBe("USD");
    expect(describeData({ currency: "JPY", total: 900 })[0]!.unit).toBe("JPY");
    // What one currency's amounts show says nothing of another's.
    expect(describeData({ currency: "USD", total: 9.5, refund: { currency: "EUR", amount: 900 } }).find((d) => d.path === "/refund/amount")).not.toHaveProperty("unit");
  });

  it("does not take a price of part of a cent for proof that a bill is in dollars", () => {
    // Usage billing: 10,000 requests at 0.25 of a cent is 2,500 cents, and not 2,500 dollars.
    const lines = [{ item: "API requests", quantity: 10_000, unit_amount: 0.25, amount: 2500 }, { item: "Platform fee", quantity: 1, unit_amount: 4900, amount: 4900 }];
    const seen: FixProblem[] = [];
    const says = describeData({ currency: "USD", lines }, {}, (p) => seen.push(p));
    expect(says.map((d) => d.unit)).not.toContain("USD");
    expect(seen.map((p) => p.path).sort()).toEqual(["/lines/*/amount", "/lines/*/unit_amount"]);
    // With nothing else to go by, a price says what it is.
    expect(describeData({ currency: "USD", items: [{ name: "Tent", price: 179.5 }, { name: "Mug", price: 9 }] })[0]!.unit).toBe("USD");
  });

  it("keeps the word cents until a currency can say it", () => {
    expect(describeData({ amount_cents: 1999 })).toEqual([{ path: "/amount_cents", kind: "metric", label: "Amount cents", unit: "plain" }]);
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
    const prices = [{ day: "2026-01-01", price: 3.5, unit: "kg" }, { day: "2026-01-02", price: 4, unit: "kg" }];
    expect(describeData(prices)[0]).not.toHaveProperty("unit");
    expect(drawn({ currency: "USD", prices })).toEqual(["Table"]);
  });

  it("part numbers are not years", () => {
    expect(drawn([{ sku: "2024", units: 81 }, { sku: "2025", units: 3 }])).toEqual(["BarChart"]);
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
    expect(drawn([{ team: "a", closed: 5 }, { team: "b", closed: 3 }])).toEqual(["BarChart"]);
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
    expect(drawn([repo("a/b", 120, "2024-01-02"), repo("c/d", 80, "2024-03-02")])).toEqual(["Card", "BarChart", "Table"]);
  });

  it("decimals kept as text are not names", () => {
    expect(drawn([{ month: "2026-01-01", revenue: "1200.50" }, { month: "2026-02-01", revenue: "1300.00" }])).toEqual(["Table"]);
  });

  it("one thing is a record, and an id is not a figure", () => {
    const order = { orderId: 81, status: "shipped", total: 52.5, currency: "USD", items: [{ name: "Tent", price: 52.5, quantity: 1 }] };
    expect(drawn(order)).toEqual(["Table", "KeyValue"]);
    const fields = Object.values(compose({ messageId: "m", data: order, descriptors: describeData(order) }).surface!.nodes).find((n) => n.type === "KeyValue")!.props!["fields"];
    expect(fields).toContainEqual({ key: "total", label: "Total", unit: "USD" });
    expect(fields).toContainEqual({ key: "orderId", label: "Order ID" });
  });

  it("leaves out how a page of results was fetched", () => {
    expect(describeData({ success: true, page: 1, limit: 20, items: regions }).map((d) => d.path)).toEqual(["/items"]);
    expect(describeData({ limit: 5000, items: regions }).map((d) => d.path)).toEqual(["/limit", "/items"]);
    // More than is shown is something a reader must know.
    expect(describeData({ page: 1, total: 47, items: regions }).map((d) => d.path)).toEqual(["/total", "/items"]);
    expect(describeData({ paging: { page: 1, page_size: 3, page_count: 12, next_cursor: "x9" }, items: regions }).map((d) => d.path)).toContain("/paging/page_count");
    expect(describeData({ paging: { page: 1, page_count: 1, next_cursor: null }, items: regions }).map((d) => d.path)).toEqual(["/items"]);
    expect(describeData({ page: "/home", items: regions }).map((d) => d.path)).toEqual(["", "/items"]);
  });

  it("shows no list that a fix hides, beside a figure or on its own", () => {
    for (const data of [{ notes: ["private"], total: 5 }, { notes: [], total: 5 }, { notes: ["private"], who: "Ana", total: 5 }, { notes: ["private"] }] as object[]) {
      const { surface } = compose({ messageId: "m", data, descriptors: describeData(data, { "/notes": false }) });
      expect(JSON.stringify(Object.values(surface?.nodes ?? {}))).not.toContain("otes\"");
    }
  });

  it("shows no currency that a fix hides, while it is not known whether amounts are cents", () => {
    const data = { total: 1000000, currency: "USD" };
    const { surface } = compose({ messageId: "m", data, descriptors: describeData(data, { "/currency": false }) });
    expect(JSON.stringify(Object.values(surface!.nodes))).not.toContain("urrency");
  });

  it("shows that a request failed", () => {
    expect(drawn({ ok: false, data: [] })).toEqual(["KeyValue"]);
    expect(drawn({ success: false, error: "Too many requests", items: [] })).toEqual(["KeyValue"]);
    // Nothing found is an answer too.
    expect(drawn({ ok: true, data: [] })).toEqual(["KeyValue"]);
  });

  it("does not pass off what is around the rows as the rows", () => {
    expect(describeData({ edges: [{ cursor: "a", node: { name: "Ana" } }] })).toEqual([]);
    expect(describeData({ issues: { nodes: [{ title: "Bug", votes: 3 }] } })[0]!.label).toBe("Issues");
  });

  it("says nothing about what it cannot draw", () => {
    for (const nothing of [null, "text", true, [], {}, [1, 2], undefined]) expect(describeData(nothing)).toEqual([]);
  });

  it("any JSON gives paths that lead somewhere, and a composition without an error", () => {
    fc.assert(
      fc.property(fc.jsonValue({ maxDepth: 5 }), (data) => {
        const says = describeData(data);
        expect(says.length).toBeLessThanOrEqual(24);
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

it("does not draw a total as a bar beside its own parts", () => {
  const rows = (last: string) => ({ currency: "USD", regions: [...regions, { region: last, revenue: 5.5 }] });
  expect(drawn(rows("Total"))).toEqual(["Table"]);
  expect(drawn(rows("Grand total"))).toEqual(["Table"]);
  expect(drawn(rows("Total Wine"))).toEqual(["BarChart"]);
});

describe("fixes", () => {
  const problems = (data: unknown, fixes: Fixes) => {
    const seen: FixProblem[] = [];
    return { says: describeData(data, fixes, (p) => seen.push(p)), seen };
  };
  const nodesOf = (data: unknown, says: readonly DataDescriptor[]) => Object.values(compose({ messageId: "m", data, descriptors: says }).surface?.nodes ?? {});

  it("a unit is known before the layout is picked, so what shares an axis changes with it", () => {
    const data = [{ day: "2026-01-01", a: 1, b: 2 }, { day: "2026-01-02", a: 3, b: 4 }];
    expect(drawn(data)).toEqual(["LineChart", "LineChart"]);
    expect(drawn(data, describeData(data, { "/*/a": { unit: "USD" }, "/*/b": { unit: "USD" } }))).toEqual(["LineChart"]);
  });

  it("names a field everywhere it is shown", () => {
    const data = { orders: [{ who: "Ana", amt: 3 }, { who: "Bo", amt: 5 }] };
    const says = describeData(data, { "/orders": { label: "Sales" }, "/orders/*/amt": { label: "Amount", unit: "USD" } });
    const nodes = nodesOf(data, says);
    expect(nodes.find((n) => n.type === "BarChart")?.props).toMatchObject({ title: "Sales", unit: "USD", labels: ["Amount"] });
    const more = { orders: data.orders.map((o) => ({ ...o, note: `for ${o.who}` })) };
    expect(nodesOf(more, describeData(more, { "/orders/*/amt": { label: "Amount", unit: "USD" } })).find((n) => n.type === "Table")?.props["columns"]).toContainEqual(expect.objectContaining({ key: "amt", label: "Amount", unit: "USD" }));
  });

  it("false leaves a part out, wherever it is", () => {
    const data = { debug: { trace: "x" }, total: 3, note: "n", items: [{ name: "a", secret: "s", n: 1 }, { name: "b", secret: "t", n: 2 }] };
    const { says, seen } = problems(data, { "/debug": false, "/note": false, "/items/*/secret": false });
    expect(seen).toEqual([]);
    // What is drawn, without the notes that say what to leave out.
    const text = JSON.stringify(nodesOf(data, says));
    for (const word of ["debug", "trace", "note", "secret"]) expect(text).not.toContain(word);
  });

  it("null takes a guessed unit away, and table keeps rows out of a chart", () => {
    const data = { currency: "USD", regions };
    expect(drawn(data, describeData(data, { "/regions": { table: true } }))).toEqual(["Table"]);
    expect(describeData(data)[0]!.unit).toBe("USD");
    expect(describeData(data, { "/regions/*/revenue": { unit: null } })[0]!.unit).toBeUndefined();
    expect(drawn(months, describeData(months, { "": { table: true } }))).toEqual(["Table"]);
  });

  it("stays right when rows, their order and other fields change", () => {
    const fixes = { "/rows/*/amt": { label: "Amount", unit: "EUR" } } as const;
    const one = { rows: [{ shop: "A", amt: 1 }, { shop: "B", amt: 2 }] };
    const two = { page: 2, rows: [{ extra: true, amt: 9, shop: "C" }, { extra: false, amt: 4, shop: "A" }, { extra: true, amt: 5, shop: "D" }] };
    for (const data of [one, two]) {
      const { says, seen } = problems(data, fixes);
      expect(seen).toEqual([]);
      expect(says.find((d) => d.path === "/rows")).toMatchObject({ unit: "EUR", fields: { amt: { label: "Amount", unit: "EUR" } } });
    }
  });

  it("says when a fix no longer fits, and does not force it", () => {
    expect(problems({ total: 3 }, { "/totl": { label: "Total" } }).seen).toEqual([{ path: "/totl", reason: "nothing-there" }]);
    expect(problems([{ n: "N/A", shop: "A" }, { n: 3, shop: "B" }], { "/*/n": { unit: "USD" } }).seen).toEqual([{ path: "/*/n", reason: "not-a-number" }]);
    expect(JSON.stringify(problems([{ shop: "A", n: 1 }], { "/*/shop": { unit: "USD" } }).says)).not.toContain("USD");
    const mixed = [{ shop: "A", currency: "USD", amt: 5 }, { shop: "B", currency: "JPY", amt: 900 }];
    const { says, seen } = problems(mixed, { "/*/amt": { label: "Amount", unit: "USD" } });
    expect(seen).toEqual([{ path: "/*/amt", reason: "mixed-currencies" }]);
    expect(JSON.stringify(nodesOf(mixed, says))).not.toContain('"unit"');
  });

  it("names that every object has are only names", () => {
    const data = [{ constructor: 1, toString: 2, name: "a" }, { constructor: 3, toString: 4, name: "b" }];
    expect(() => nodesOf(data, describeData(data, { "/*/name": { label: "Name" } }))).not.toThrow();
    expect(describeData({ total: 1 }, JSON.parse('{"__proto__": false}'))).toHaveLength(1);
  });

  it("corrects tool results by the name of the tool", () => {
    const part = { type: "tool", toolName: "sales", toolCallId: "a", dataPath: "/a" } as never;
    expect(toolDescriptors({ parts: [part], data: { a: { amt: 3 } } }, { sales: { "/amt": { label: "Amount", unit: "USD" } } })).toMatchObject([{ path: "/a/amt", label: "Amount", unit: "USD" }]);
  });

  it("calls a field from further down by as much of its path as tells it apart", () => {
    const [table] = describeData([
      { id: "a", "data.now.air_temperature": 4, "customer.name": "Ada", "next.1.rain_mm": 1, "next.6.rain_mm": 3, "totals.tax": 2, "totals.total": 9 },
      { id: "b", "data.now.air_temperature": 5, "customer.name": "Bo", "next.1.rain_mm": 2, "next.6.rain_mm": 4, "totals.tax": 3, "totals.total": 7 },
    ]);
    const label = (name: string) => (table!.fields?.[name] as { label?: string } | undefined)?.label;
    expect(label("data.now.air_temperature")).toBe("Air temperature");
    expect(label("customer.name")).toBe("Customer name");
    expect([label("next.1.rain_mm"), label("next.6.rain_mm")]).toEqual(["1 rain mm", "6 rain mm"]);
    expect(label("totals.total")).toBe("Totals total");
    expect(describeData([{ id: "a", "b.long_name": "x" }, { id: "b", "b.long_name": "y" }], { "/*/b.long_name": { label: "Mine" } })[0]!.fields).toEqual({ "b.long_name": { label: "Mine" } });
  });
});

describe("short field names", () => {
  const columns = (row: Record<string, unknown>) => {
    const data = { list: [row, { ...row, id: 2 }] };
    const nodes = Object.values(compose({ messageId: "m", data, descriptors: describeData(data) }).surface!.nodes);
    const table = nodes.find((n) => n.type === "Table")!;
    return (table.props!["columns"] as { key: string; label: string }[]).filter((c) => c.key !== "id").map((c) => c.label);
  };
  it.each([
    [{ cust_nm: "Acme", due_dt: "2026-01-10", amt: 1200 }, ["Customer name", "Due date", "Amount"]],
    [{ custNm: "Acme", ACCT_ID: "a1", first_nm: "Ann" }, ["Customer name", "Account ID", "First name"]],
    [{ dist_km: 3, dur_ms: 40, wt_kg: 2, tel: "555" }, ["Distance", "Duration", "Weight", "Telephone"]],
    // More than one reading, so nothing is guessed.
    [{ wavelength_nm: 500, inv_no: "x", prod_desc: "y", dv_dt: 2, dt_start: "z" }, ["Wavelength nm", "Inv no", "Prod desc", "Dv dt", "Dt start"]],
    // Two columns never end up with one name.
    [{ amt: 1, amount: 2, note: "x" }, ["Amt", "Amount", "Note"]],
  ])("%j", (row, labels) => expect(columns({ id: 1, ...row })).toEqual(labels));

  it("spells them out in a record, and leaves a label you gave", () => {
    const data = { cust_nm: "Acme", acct_mgr: "Ann" };
    expect(describeData(data)[0]!.fields).toMatchObject({ cust_nm: { label: "Customer name" }, acct_mgr: { label: "Account manager" } });
    expect(describeData(data, { "/cust_nm": { label: "Buyer" } })[0]!.fields).toMatchObject({ cust_nm: { label: "Buyer" } });
  });
});
