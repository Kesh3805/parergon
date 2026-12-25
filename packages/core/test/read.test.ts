import { describe, expect, it } from "vitest";
import { compose, readResult, readTools, resolvePointer, tidy, type Problem } from "../src/index.js";

const jobs = { data: { jobs: { edges: [{ node: { title: "Night driver", stats: { applied: 34 } } }, { node: { title: "Baker", stats: { applied: 12 } } }], pageInfo: { hasNextPage: true, endCursor: "b" } } } };
const part = (toolCallId: string, toolName: string, dataPath: string) => ({ id: toolCallId, type: "tool" as const, toolCallId, toolName, state: "complete" as const, dataPath });
/** Every value bound anywhere in the layout. */
const drawn = (data: unknown, descriptors: Parameters<typeof compose>[0]["descriptors"]) => JSON.stringify(Object.values(compose({ messageId: "m", data, descriptors }).surface?.nodes ?? {}).map((n) => [n.type, n.props]));

describe("readResult", () => {
  it("draws rows kept inside a GraphQL connection, and not how the pages go on", () => {
    const seen: Problem[] = [];
    const { data, descriptors } = readResult(jobs, { onProblem: (p) => seen.push(p) });
    expect(descriptors.map((d) => [d.path, d.label])).toEqual([["/data/jobs/edges", "Jobs"], ["/data/jobs/pageInfo", "Page info"]]);
    // That there are more is said. The cursor is not.
    expect(drawn(data, descriptors)).toContain("Has next page");
    expect(drawn(data, descriptors)).not.toContain("ursor");
    expect(drawn(data, descriptors)).toContain("BarChart");
    expect(seen).toEqual([]);
    const source = tidy(jobs).sourceOf("/data/jobs/edges/1/node.stats.applied")!;
    expect(resolvePointer(jobs, source.path)).toMatchObject({ value: 12 });
  });

  it("gives back the same object when nothing had to be opened", () => {
    const flat = { months: [{ month: "2026-01", visits: 3 }, { month: "2026-02", visits: 4 }] };
    expect(readResult(flat).data).toBe(flat);
  });

  it("says which value kept the dates from being a line, and draws the line once it is right", () => {
    const rows = (third: string) => ({ days: ["2026-04-01", "2026-04-02", third, "2026-04-04", "2026-04-05"].map((date, i) => ({ date, visits: 10 + i })) });
    const read = (third: string) => {
      const seen: Problem[] = [];
      const { data, descriptors } = readResult(rows(third), { onProblem: (p) => seen.push(p) });
      return { seen, layout: drawn(data, descriptors) };
    };
    const wrong = read("04/03/2026");
    expect(wrong.seen).toEqual([{ path: "/days/2/date", reason: "not-a-date" }]);
    expect(wrong.layout).not.toContain("LineChart");
    expect(wrong.layout).toContain("/days");
    const right = read("2026-04-03");
    expect(right.seen).toEqual([]);
    expect(right.layout).toContain("LineChart");
  });

  it.each([
    ["line", "stray-date", [{ date: "2026-04-01", n: 1 }, { date: "2026-04-02", n: 2 }, { date: "04/03/2026", n: 3 }]],
    ["line", "dates-repeat", [{ date: "2026-04-01", n: 1 }, { date: "2026-04-01", n: 2 }, { date: "2026-04-02", n: 3 }]],
    ["line", "several-a-day", [{ time: "2026-04-01T00:00", n: 1 }, { time: "2026-04-01T01:00", n: 2 }]],
    ["line", "out-of-order", [{ month: "2026-04", n: 1 }, { month: "2026-01", n: 2 }, { month: "2026-06", n: 3 }]],
    ["line", "uneven-dates", [{ date: "2026-01-01", n: 1 }, { date: "2026-01-02", n: 2 }, { date: "2026-01-03", n: 3 }, { date: "2026-09-01", n: 4 }]],
    ["line", "expected-beside-actual", [{ month: "2026-01", n: 1, kind: "actual" }, { month: "2026-02", n: 2, kind: "actual" }, { month: "2026-03", n: 3, kind: "forecast" }]],
    ["line", "one-row", [{ month: "2026-01", n: 1 }]],
    ["line", "too-many-figures", [1, 2].map((m) => ({ month: `2026-0${m}`, a: 1, b: 2, c: 3, d: 4 }))],
    ["bars", "mixed-currencies", [{ shop: "A", revenue: 5.5, currency: "USD" }, { shop: "B", revenue: 90000, currency: "JPY" }]],
    ["bars", "units-unknown", [{ shop: "A", orders: 5, staff: 2 }, { shop: "B", orders: 7, staff: 3 }]],
    ["bars", "holds-its-total", [{ shop: "A", orders: 5 }, { shop: "B", orders: 7 }, { shop: "Total", orders: 12 }]],
    ["bars", "nothing-names-a-row", [{ shop: "A", orders: 5 }, { shop: "A", orders: 7 }]],
    ["bars", "rows-say-more", [{ car: "A", price_usd: 5.5, range: 300, doors: 4 }, { car: "B", price_usd: 7, range: 340, doors: 2 }]],
    ["bars", "too-many-rows", Array.from({ length: 13 }, (_, i) => ({ shop: `Shop ${i}`, orders: i * i + 3 }))],
  ])("no %s: %s", (not, because, rows) => {
    const { data, descriptors, reasons } = readResult(rows);
    expect(reasons).toContainEqual({ path: "", not, because });
    expect(drawn(data, descriptors)).not.toContain(not === "line" ? "LineChart" : "BarChart");
  });

  it("has a reason each time rows with something to draw are only a table, and none when they are drawn", () => {
    for (const rows of [[{ month: "2026-01", n: 1 }, { month: "2026-02", n: 2 }], [{ shop: "A", orders: 5 }, { shop: "B", orders: 7 }]]) expect(readResult(rows).reasons).toEqual([]);
    expect(readResult([{ shop: "A", orders: 5 }, { shop: "B", orders: 7 }], { fixes: { "": { table: true } } }).reasons).toEqual([{ path: "", not: "bars", because: "asked" }]);
  });

  it("tells of what could not be opened, and of amounts that may be cents, in one place", () => {
    const seen: string[] = [];
    readResult({ currency: "USD", orders: [{ total: 1999, lines: [{ a: 1 }, { a: 2 }] }, { total: 450, lines: [] }] }, { onProblem: (p) => seen.push(`${p.reason} ${p.path}`) });
    expect(seen).toContain("a-list /orders/*/lines");
    expect(seen).toContain("cents-or-whole /orders/*/total");
  });
});

describe("readTools", () => {
  const message = { id: "m", parts: [part("a", "getJobs", "/tools/a"), part("b", "getJobs", "/tools/b"), part("c", "byHand", "/tools/c"), part("d", "secret", "/tools/d")], data: { tools: { a: jobs, b: jobs, c: { deep: [{ x: { y: 1 } }] }, d: jobs } } };
  const tools = { getJobs: { "/data/jobs/edges/*/node.title": { label: "Role" } }, byHand: [{ path: "/deep", kind: "table" as const, label: "By hand" }] };

  it("opens each named tool's result, and leaves the rest and the message it was given alone", () => {
    const before = JSON.stringify(message);
    const read = readTools(message, tools);
    expect(read.descriptors.map((d) => [d.path, d.label])).toEqual([["/tools/a/data/jobs/edges", "Jobs"], ["/tools/a/data/jobs/pageInfo", "Page info"], ["/tools/b/data/jobs/edges", "Jobs (2)"], ["/tools/b/data/jobs/pageInfo", "Page info (2)"], ["/tools/c/deep", "By hand"]]);
    expect(read.message.id).toBe("m");
    expect((read.message.data as typeof message.data).tools.c).toBe(message.data.tools.c);
    expect((read.message.data as typeof message.data).tools.d).toBe(message.data.tools.d);
    expect(JSON.stringify(message)).toBe(before);
    expect(read.descriptors[0]!.fields).toMatchObject({ "node.title": { label: "Role" } });
  });

  it("is plain data, as is readResult, so a server component can pass it whole to a client one", () => {
    for (const read of [readTools(message, tools), readResult(jobs), readResult([{ shop: "A", orders: 5 }], { fixes: { "": { table: true } } })]) expect(structuredClone(read)).toEqual(read);
  });

  it("tells of a problem with the tool's name", () => {
    const seen: unknown[] = [];
    readTools({ parts: [part("a", "pay", "/a")], data: { a: { currency: "USD", amount: 1999 } } }, { pay: "auto" }, (p, tool) => seen.push([tool, p.reason, p.path]));
    expect(seen).toEqual([["pay", "cents-or-whole", "/amount"]]);
  });

  it("gives back the same message when nothing had to be opened", () => {
    const plain = { parts: [part("a", "n", "/a")], data: { a: { n: 3 } } };
    expect(readTools(plain, { n: "auto" }).message).toBe(plain);
  });
});

describe("a result with nothing to describe", () => {
  /** The names of what the layout shows. That something is drawn is not enough: it was once a heading over nothing. */
  const lines = (result: unknown, fixes = {}) => {
    const { data, descriptors } = readResult(result, { fixes });
    return Object.values(compose({ messageId: "m", data, descriptors }).surface?.nodes ?? {}).flatMap((n) => ((n.props["fields"] ?? n.props["columns"] ?? []) as { key: string }[]).map((f) => f.key));
  };
  it("is a line with the value in it, and never a heading over nothing", () => {
    for (const result of ["Done", null, [], ["a"], { rows: [{ id: "a", history: [{ x: 1 }, { x: 2 }], parts: [{ p: 1 }, { p: 2 }] }] }]) expect(lines(result)).toEqual(["result"]);
    expect(lines({ a: { b: { c: { d: { e: { f: { g: "here" } } } } } } })).toEqual(["f"]);
    expect(lines({ customer: "A", order: { ship: { to: { geo: { box: { n: 1 } } } } } })).toEqual(["customer", "n"]);
  });
  it("is not shown whole when a fix hides a part of it", () => {
    expect(lines({ rows: [{ id: "a", history: [{ x: 1 }, { x: 2 }], parts: [{ p: 1 }, { p: 2 }] }] }, { "/rows/*/parts": false })).not.toContain("result");
    expect(lines({ a: { b: { c: { d: { e: { f: 1, g: 2 } } } } } }, { "/a/b/c/d/e/f": false })).toEqual([]);
  });
  const shown = (result: unknown) => {
    const seen: string[] = [];
    const { data, descriptors } = readResult(result, { onProblem: (p) => seen.push(p.reason) });
    return [descriptors.length > 0 && drawn(data, descriptors) !== "[]", (data as { result?: unknown } | null)?.result, seen.filter((r) => r !== "a-list" && r !== "nested-rows")];
  };
  it.each([["Done"], [true], [null], [[]], [{}], [["a", "b"]], [[1, "a", { x: 1 }, null, [2]]], [{ rows: [{ id: "a", history: [{ x: 1 }, { x: 2 }], parts: [{ p: 1 }, { p: 2 }] }] }]])("is shown as it is: %j", (result) => {
    expect(shown(result)).toEqual([true, result, []]);
  });
  it("is shown for a tool in a message too", () => {
    const read = readTools({ parts: [part("a", "cancel", "/a")], data: { a: "Cancelled" } }, { cancel: "auto" });
    expect(read.message.data).toEqual({ a: { result: "Cancelled" } });
    expect(read.descriptors).toEqual([{ path: "/a", kind: "record", label: "Result", fields: { result: { label: "Returned" } } }]);
  });
  it("holds no more than a person would read there, and never hangs on a loop", () => {
    const loop: Record<string, unknown> = {};
    loop["loop"] = loop;
    for (const much of [loop, Array.from({ length: 900 }, () => ["x"])]) {
      const seen: Problem[] = [];
      expect(readResult(much, { onProblem: (p) => seen.push(p) }).descriptors).toEqual([]);
      expect(seen).not.toEqual([]);
    }
  });
});
