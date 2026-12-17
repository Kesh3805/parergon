import { describe, expect, it, vi } from "vitest";
import { defaultCatalog } from "../src/index.js";
import { answerWith, checkPlan, faultsIn, READER, type Say } from "../src/prompt.js";

const data = { months: [{ month: "2026-01", revenue: 10 }, { month: "2026-02", revenue: 20 }] };
const plan = (label: string, value: unknown = { path: "/months", pipe: [{ sum: "revenue" }] }) => JSON.stringify({ text: `${label}.`, show: { type: "Kpi", props: { label, value } } });
const good = plan("Revenue");
const better = plan("Revenue, January and February");
const broken = plan("Revenue", { path: "/nowhere" });
const agrees = `{"faults": []}`;
const objects = `{"faults": [{"kind": "part", "fault": "It does not say which months."}]}`;
const replies = (...said: (string | Error)[]) => vi.fn<Say>(async () => {
  const next = said.shift();
  if (next === undefined) throw new Error("asked too often");
  if (next instanceof Error) throw next;
  return next;
});
const options = { rules: "RULES", question: "How much?", check: (surface: Parameters<typeof checkPlan>[0]) => checkPlan(surface, defaultCatalog, { data }) };
const labelOf = (said: Awaited<ReturnType<typeof answerWith>>) => (said.ok ? said.surface?.nodes["show"]?.props["label"] : undefined);

describe("answerWith", () => {
  it("shows an answer the reader agrees with, and tells the reader who wrote what", async () => {
    const say = replies(good, agrees);
    const said = await answerWith(say, options);
    expect(said).toMatchObject({ ok: true, reading: "agreed", text: "Revenue." });
    expect(said.steps.map((s) => s.by)).toEqual(["writer", "reader"]);
    const [rules, turns] = say.mock.calls[1]!;
    expect(rules).toContain(READER);
    expect(rules).toContain("RULES");
    expect(turns).toHaveLength(1);
    expect(turns[0]).toContain("How much?");
    expect(turns[0]).toContain(`"label":"Revenue"`);
  });

  it("sends a broken plan back once, and never shows one that is broken twice", async () => {
    const say = replies(broken, good, agrees);
    expect(await answerWith(say, options)).toMatchObject({ ok: true, reading: "agreed" });
    expect(say.mock.calls[1]![1]).toHaveLength(3);
    const twice = replies(broken, broken);
    const said = await answerWith(twice, options);
    expect(said.ok).toBe(false);
    expect(twice).toHaveBeenCalledTimes(2);
  });

  it("takes the writer's change when the reader objects, and asks no third time", async () => {
    const say = replies(good, objects, better);
    const said = await answerWith(say, options);
    expect([labelOf(said), said.ok && said.reading]).toEqual(["Revenue, January and February", "changed"]);
    expect(say.mock.calls[2]![1].at(-1)).toContain("It does not say which months.");
    expect(say).toHaveBeenCalledTimes(3);
  });

  it.each([
    ["the writer stands by it", [objects, good]],
    ["the change breaks a rule", [objects, broken]],
    ["the change cannot be read", [objects, "Sorry, you are right!"]],
    ["the writer does not answer", [objects, new Error("busy")]],
  ])("keeps the answer that passed when %s", async (_, rest) => {
    const said = await answerWith(replies(good, ...rest), options);
    expect([labelOf(said), said.ok && said.reading]).toEqual(["Revenue", "kept"]);
  });

  it("does without a reader that fails, is late, or is not wanted", async () => {
    expect(await answerWith(replies(good, new Error("busy")), options)).toMatchObject({ ok: true, reading: "none" });
    expect(await answerWith(replies(good), { ...options, within: 60, reader: () => new Promise(() => {}) })).toMatchObject({ ok: true, reading: "none" });
    const alone = replies(good);
    expect(await answerWith(alone, { ...options, reader: false })).toMatchObject({ ok: true, reading: "none" });
    expect(alone).toHaveBeenCalledTimes(1);
  });

  it("can have another model read, and that one cannot put its own answer in", async () => {
    const reader = replies(`{"faults": [], "show": {"type": "Kpi", "props": {"label": "Mine", "value": 5}}}`);
    expect(labelOf(await answerWith(replies(good), { ...options, reader }))).toBe("Revenue");
    expect(reader).toHaveBeenCalledTimes(1);
  });

  it("fails when the writer fails or takes too long before anything passed", async () => {
    await expect(answerWith(replies(new Error("busy")), options)).rejects.toThrow("busy");
    await expect(answerWith(() => new Promise(() => {}), { ...options, within: 30 })).rejects.toThrow();
  });
});

describe("faultsIn", () => {
  it("takes three at most, short and on one line, and none of a kind it does not know", () => {
    const fault = (kind: string, text: unknown = "x\n y") => ({ kind, fault: text });
    expect(faultsIn(JSON.stringify({ faults: [null, fault("style"), fault("part", 5), fault("part"), fault("sum", "a".repeat(900)), fault("claim"), fault("left")] }))).toEqual(["x y", "a".repeat(300), "x y"]);
    for (const reply of ["", "no", "{}", `{"faults": "all of it"}`, "{{"]) expect(faultsIn(reply)).toEqual([]);
  });
});
