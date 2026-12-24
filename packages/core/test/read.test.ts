import { describe, expect, it } from "vitest";
import { compose, readResult, readTools, resolvePointer, type Problem } from "../src/index.js";

const jobs = { data: { jobs: { edges: [{ node: { title: "Night driver", stats: { applied: 34 } } }, { node: { title: "Baker", stats: { applied: 12 } } }], pageInfo: { hasNextPage: true, endCursor: "b" } } } };
const part = (toolCallId: string, toolName: string, dataPath: string) => ({ id: toolCallId, type: "tool" as const, toolCallId, toolName, state: "complete" as const, dataPath });
/** Every value bound anywhere in the layout. */
const drawn = (data: unknown, descriptors: Parameters<typeof compose>[0]["descriptors"]) => JSON.stringify(Object.values(compose({ messageId: "m", data, descriptors }).surface?.nodes ?? {}).map((n) => [n.type, n.props]));

describe("readResult", () => {
  it("draws rows kept inside a GraphQL connection, and not how the pages go on", () => {
    const seen: Problem[] = [];
    const { data, descriptors, sourceOf } = readResult(jobs, { onProblem: (p) => seen.push(p) });
    expect(descriptors.map((d) => [d.path, d.label])).toEqual([["/data/jobs/edges", "Jobs"]]);
    expect(drawn(data, descriptors)).toContain("BarChart");
    expect(seen).toEqual([]);
    const source = sourceOf("/data/jobs/edges/1/node.stats.applied")!;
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
    expect(read.descriptors.map((d) => [d.path, d.label])).toEqual([["/tools/a/data/jobs/edges", "Jobs"], ["/tools/b/data/jobs/edges", "Jobs (2)"], ["/tools/c/deep", "By hand"]]);
    expect(read.message.id).toBe("m");
    expect((read.message.data as typeof message.data).tools.c).toBe(message.data.tools.c);
    expect((read.message.data as typeof message.data).tools.d).toBe(message.data.tools.d);
    expect(JSON.stringify(message)).toBe(before);
    expect(read.descriptors[0]!.fields).toMatchObject({ "node.title": { label: "Role" } });
  });

  it("traces a value to where the tool put it", () => {
    const { sourceOf } = readTools(message, tools);
    expect(sourceOf("/tools/b/data/jobs/edges/0/node.title")).toEqual({ path: "/tools/b/data/jobs/edges/0/node/title", from: "value" });
    expect(sourceOf("/tools/c/deep/0/x/y")).toEqual({ path: "/tools/c/deep/0/x/y", from: "value" });
    expect(sourceOf("/tools/nothing")).toBeUndefined();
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
