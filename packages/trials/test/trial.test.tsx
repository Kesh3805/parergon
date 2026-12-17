import { defaultCatalog, ParergonMessage, ParergonProvider } from "@parergon/react";
import { extraCatalog } from "@parergon/react/extras";
import { checkPlan } from "@parergon/react/prompt";
import { createHash } from "node:crypto";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { canonical, CONTROL, EXPERIMENT, KINDS, layoutFor, leaders, PEOPLE_NEEDED, planSession, quantile, randomFrom, rangeOf, readExport, readExposure, report, REWRITES, taskOf, type Assignment, type Exposure, type ReportOptions, type Task } from "../src/index.js";

const catalog = { ...defaultCatalog, ...extraCatalog };
const SEEDS = Array.from({ length: 120 }, (_, i) => `seed-${i}`);

/** The answer again, worked out another way. */
function answerTo(task: Task): string[] {
  const rows = task.data.rows as Record<string, number & string>[];
  const [name, field] = Object.keys(rows[0]!) as [string, string];
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const most = (pairs: [string, number][]) => pairs.reduce((a, b) => (b[1] > a[1] ? b : a))[0];
  switch (task.kind) {
    case "find": return [[...rows].sort((a, b) => b[field]! - a[field]!)[1]![name]!];
    case "compare": return [most(rows.map((r) => [r[name]!, Math.abs(r["Autumn"]! - r["Spring"]!)]))];
    case "trend": return [most(rows.slice(1).map((r, i) => [months[i + 1]!, rows[i]![field]! - r[field]!]))];
    case "share": {
      const total = rows.reduce((n, r) => n + r[field]!, 0);
      const asked = rows.find((r) => task.question.includes(r[name]!))!;
      return [task.options.find((o) => Math.abs(Number(/\d+/.exec(o)![0]) - (asked[field]! / total) * 100) <= 2)!];
    }
    case "choose": return [[...rows].filter((r) => r["On time"]! >= 95).sort((a, b) => a["Price"]! - b["Price"]!)[0]![name]!];
  }
}

describe("the questions", () => {
  it.each(KINDS)("%s: one right answer, among the options, worked out twice", (kind) => {
    for (const seed of SEEDS) {
      const task = taskOf(kind, seed);
      expect(task.right, seed).toEqual(answerTo(task));
      expect(task.options).toContain(task.right[0]);
      expect(new Set(task.options).size).toBe(task.options.length);
      expect(task.question).not.toContain(task.right[0]);
      expect(taskOf(kind, seed)).toEqual(task);
    }
  });

  it("puts the right answer in no favourite place", () => {
    for (const kind of KINDS.filter((k) => k !== "share")) {
      const tasks = SEEDS.map((s) => taskOf(kind, s));
      const first = tasks.filter((t) => t.options.indexOf(t.right[0]!) === 0).length / tasks.length;
      expect(first, kind).toBeLessThan(0.35);
    }
  });

  it("takes every one of a tie", () => expect(leaders([{ n: "a", v: 3 }, { n: "b", v: 3 }, { n: "c", v: 1 }], (r) => r["v"] as number)).toEqual({ rows: [{ n: "a", v: 3 }, { n: "b", v: 3 }], lead: 2 }));
});

describe("the experiment", () => {
  it("can draw every layout it assigns, for every person, and every name and figure is on the page", async () => {
    for (const seed of SEEDS.slice(0, 25)) {
      for (const a of planSession(`person-${seed}`, 0)) {
        const { surface, decision } = await layoutFor(a, catalog);
        expect(checkPlan(surface, catalog, { data: a.task.data })).toEqual([]);
        expect(decision.steps.map((s) => s.rewrite)).toEqual(a.arm === CONTROL ? [] : [a.arm]);
        const page = renderToStaticMarkup(h(ParergonProvider, { registry: catalog }, h(ParergonMessage, { message: { id: "m", status: "complete", parts: [{ type: "surface", id: surface.id, surface }] }, data: a.task.data, mode: "planned" } as never)));
        expect(page).not.toMatch(/could not be shown|not supported here|prg-fallback/);
        // What the reader of facts believes is checked against what is really drawn.
        for (const r of a.task.data.rows) for (const v of Object.values(r)) expect(page, `${a.task.id} ${a.arm}`).toContain(typeof v === "number" ? v.toLocaleString("en-US") : v);
      }
    }
  }, 60_000);

  it("leaves room between the second and the third, and between every answer and the next", () => {
    for (const seed of SEEDS) {
      const [first, second, third] = taskOf("find", seed).data.rows.map((r) => Object.values(r)[1] as number).sort((a, b) => b - a) as [number, number, number];
      expect((second - third) / first).toBeGreaterThanOrEqual(0.04);
      expect((first - second) / first).toBeGreaterThanOrEqual(0.04);
    }
  });

  it("settles who sees what beforehand, each kind in both layouts, and never asks twice", () => {
    const asked = new Set<string>();
    for (let session = 0; session < 30; session++) {
      const plan = planSession("person-one", session);
      expect(planSession("person-one", session)).toEqual(plan);
      expect(plan.length).toBe(EXPERIMENT.perSession);
      for (const kind of EXPERIMENT.kinds) expect(plan.filter((a) => a.task.kind === kind).map((a) => a.arm).sort()).toEqual(["chart-to-table", CONTROL]);
      for (const a of plan) asked.add(JSON.stringify(a.task.data));
    }
    expect(asked.size).toBe(240);
  });

  it("puts the fixed layout first half the time, and gives neither the harder questions", () => {
    const plans = Array.from({ length: 1500 }, (_, i) => planSession(`person-${i}`, 0));
    const early = plans.flatMap((p) => EXPERIMENT.kinds.map((k) => p.find((a) => a.task.kind === k)!.arm === CONTROL));
    expect(Math.abs(early.filter(Boolean).length / early.length - 0.5)).toBeLessThan(0.025);
    const lead = (arm: string) => plans.map((p) => p.find((a) => a.task.kind === "find" && a.arm === arm)!.task.data.rows.map((r) => Object.values(r)[1] as number).sort((a, b) => b - a)).reduce((n, v) => n + (v[1]! - v[2]!) / v[0]!, 0) / plans.length;
    expect(Math.abs(lead(CONTROL) - lead("chart-to-table"))).toBeLessThan(0.01);
  });

  it("is frozen: to change a question, a layout or a rewrite is to start another experiment", async () => {
    const hash = createHash("sha256").update(JSON.stringify([EXPERIMENT, REWRITES.map((r) => [r.id, r.version]), PEOPLE_NEEDED]));
    for (const seed of ["a", "b", "c"]) {
      for (const a of planSession(`frozen-person-${seed}`, 0)) hash.update(JSON.stringify(a)).update(canonical((await layoutFor(a, catalog)).surface));
    }
    // If this fails, give EXPERIMENT a new id and then put the new value here.
    expect(`${EXPERIMENT.id} ${hash.digest("hex").slice(0, 16)}`).toMatchInlineSnapshot(`"layouts-pilot-1 61ef37593c54a053"`);
  });

  it("asks for enough people", () => {
    expect(quantile(0.975)).toBeCloseTo(1.959964, 5);
    expect(quantile(0.8)).toBeCloseTo(0.841621, 5);
    expect(quantile(0.001)).toBeCloseTo(-3.090232, 5);
    expect(PEOPLE_NEEDED).toBe(699);
  });
});

const drawn = new Map<string, string>();
const layoutId = async (a: Assignment) => {
  const key = `${a.arm} ${JSON.stringify(a.task.control.nodes)}`;
  if (!drawn.has(key)) drawn.set(key, (await layoutFor(a, catalog)).decision.id);
  return drawn.get(key)!;
};
/** People who are right as often as they are told to be. Each has a knack of their own, so their answers go together. */
async function people(count: number, skill: (kind: string, arm: string) => number, seed = "run", sessions = 1): Promise<Exposure[]> {
  const random = randomFrom(seed);
  const out: Exposure[] = [];
  for (let i = 0; i < count; i++) {
    const person = `${seed}-person-${i}`;
    const knack = (random() - 0.5) * 0.3;
    for (let session = 0; session < sessions; session++) {
      for (const a of planSession(person, session)) {
        const right = random() < skill(a.task.kind, a.arm) + knack;
        const answer = right ? a.task.right[0]! : a.task.options.find((o) => !a.task.right.includes(o))!;
        const seconds = 5 + random() * 20;
        out.push({ experiment: EXPERIMENT.id, person, session, order: a.order, arm: a.arm, layout: await layoutId(a), width: 1280, ended: "answered", answer, seconds, elapsed: seconds, simulated: true });
      }
    }
  }
  return out;
}
const tested = (values: readonly unknown[], more: Partial<ReportOptions> = {}) => report(values, { catalog, simulated: true, stage: "study", ...more });

describe("the report", () => {
  it("names nothing better in a pilot, whatever the figures", async () => {
    const { comparisons } = await tested(await people(PEOPLE_NEEDED + 20, (_, arm) => (arm === CONTROL ? 0.2 : 1), "pilot"), { stage: "pilot" });
    for (const c of comparisons) {
      expect(c.says).toBe("pilot");
      expect(c.gain).toBeUndefined();
      expect(c.spread).toBeGreaterThan(0);
    }
    expect(EXPERIMENT.stage).toBe("pilot");
  }, 60_000);

  it("names nothing better from one person, however often they take part and however it looks", async () => {
    const one = await tested(await people(1, (_, arm) => (arm === CONTROL ? 0 : 1.2), "solo", 60));
    expect(one.answers).toBe(480);
    for (const c of one.comparisons) {
      expect(c).toMatchObject({ says: "too-few", people: 1 });
      expect(c.gain).toBeUndefined();
    }
  });

  it("finds a gain that is there, a loss that is there, and puts the true figure in its range", async () => {
    const truth = (kind: string, arm: string) => (arm === CONTROL ? 0.65 : kind === "find" ? 0.82 : kind === "trend" ? 0.45 : 0.65);
    const { comparisons } = await tested(await people(1000, truth, "effect"));
    const of = (kind: string) => comparisons.find((c) => c.kind === kind)!;
    expect([of("find").says, of("trend").says, of("compare").says, of("share").says]).toEqual(["better", "worse", "no-difference-shown", "no-difference-shown"]);
    expect(of("trend").gain!.low).toBeLessThan(-0.2);
    expect(of("trend").gain!.high).toBeGreaterThan(-0.2);
  }, 60_000);

  it("seldom finds it however often someone looks, where a common interval often would", () => {
    const random = randomFrom("looks");
    let [found, common] = [0, 0];
    for (let run = 0; run < 400; run++) {
      const gaps: number[] = [];
      let [mine, theirs] = [false, false];
      while (gaps.length < PEOPLE_NEEDED * 4) {
        gaps.push((random() < 0.7 ? 1 : 0) - (random() < 0.7 ? 1 : 0));
        if (gaps.length < PEOPLE_NEEDED || gaps.length % 40 > 0) continue;
        const { value, low, high } = rangeOf(gaps);
        mine ||= low > 0 || high < 0;
        theirs ||= Math.abs(value) > quantile(0.975) * Math.sqrt(0.42 / gaps.length);
      }
      found += mine ? 1 : 0;
      common += theirs ? 1 : 0;
    }
    // Each comparison may be wrong one time in eighty. More runs, and all four at once, are in scripts/plan.mjs.
    expect(found / 400).toBeLessThanOrEqual(0.0125);
    expect(common / 400).toBeGreaterThan(0.1);
  }, 120_000);

  it("says nothing when people left because of a layout", async () => {
    const all = await people(1400, () => 0.7, "leavers");
    // Half of those who meet the table first leave for good when they do.
    const gone = new Map<string, number>();
    for (const e of all) if (e.arm !== CONTROL && !gone.has(e.person)) gone.set(e.person, randomFrom(e.person)() < 0.5 ? e.order : 99);
    const stayed = all.flatMap(({ answer, seconds, elapsed, ...e }) => (e.order > gone.get(e.person)! ? [] : e.order === gone.get(e.person)! ? [{ ...e, ended: "left" }] : [{ ...e, answer, seconds, elapsed }]));
    const { comparisons, ended } = await tested(stayed);
    expect(ended.left).toBeGreaterThan(600);
    const enough = comparisons.filter((c) => c.people >= PEOPLE_NEEDED);
    expect(enough.length).toBeGreaterThan(0);
    for (const c of enough) {
      expect(c.says).toBe("too-many-left");
      expect(c.gain).toBeUndefined();
      expect(c.control.asked).toBe(c.other.asked);
    }
  }, 60_000);

  it("tells a first round from the ones that follow", async () => {
    const all = await people(3, () => 0.7, "again", 4);
    expect((await tested(all)).answers).toBe(96);
    expect(await tested(all, { firstRound: true })).toMatchObject({ answers: 24, people: 3, refused: [] });
  });

  const honest = people(1, () => 1, "honest");
  const right = async (values: readonly unknown[]) => (await tested(values)).comparisons.reduce((n, c) => n + c.control.right + c.other.right, 0);
  it("works out for itself whether an answer is right, and counts giving up, being late and leaving as not", async () => {
    const all = await honest;
    const plan = planSession(all[0]!.person, 0);
    expect(await right(all)).toBe(8);
    expect(await right(all.map((e, i) => ({ ...e, answer: plan[i]!.task.options.find((o) => !plan[i]!.task.right.includes(o)), right: true })))).toBe(0);
    const ended = all.map(({ answer: _, seconds: __, elapsed: ___, ...e }, i) => ({ ...e, ended: ["gave-up", "late", "left"][i % 3] }));
    expect((await tested(ended)).comparisons.reduce((n, c) => n + c.control.asked + c.other.asked, 0)).toBe(8);
    expect(await right(ended)).toBe(0);
  });

  it("refuses what the experiment cannot have produced", async () => {
    const [e] = (await honest) as [Exposure];
    const bad: unknown[] = [null, [], "x", {}, { ...e, experiment: "layouts-0" }, { ...e, person: "<img>" }, { ...e, person: 4 }, { ...e, session: -1 }, { ...e, session: 1.5 }, { ...e, order: 99 }, { ...e, order: "0" }, { ...e, arm: e.arm === CONTROL ? "chart-to-table" : CONTROL }, { ...e, layout: 4 }, { ...e, layout: "f".repeat(64) }, { ...e, ended: "won" }, { ...e, answer: "Atlantis" }, { ...e, seconds: -4 }, { ...e, seconds: 4000 }, { ...e, seconds: Number.NaN }, { ...e, elapsed: undefined }, { ...e, width: 360 }, { ...e, width: "wide" }, { ...e, simulated: 1 }, { ...e, simulated: "true" }, { ...e, opened: "no" }];
    const { answers, refused } = await tested([...bad, e, e]);
    expect(answers).toBe(1);
    expect(refused.length).toBe(bad.length + 1);
    expect(refused.join(" ")).not.toMatch(/img|Atlantis/);
    // Nor is one of them taken for a person's.
    expect((await tested(bad, { simulated: false })).answers).toBe(0);
  });

  it("leaves out a pair that did not draw, and counts the rest", async () => {
    const all = await honest;
    const { comparisons, ended } = await tested(all.map(({ answer, seconds, elapsed, ...e }, i) => (i === 0 ? { ...e, ended: "broken" } : { ...e, answer, seconds, elapsed })));
    expect(ended).toMatchObject({ broken: 1, answered: 7 });
    expect(comparisons.map((c) => c.people).sort()).toEqual([0, 1, 1, 1]);
    expect(comparisons.every((c) => c.half === 0)).toBe(true);
  });

  it("never adds people to programs", async () => {
    const all = await honest;
    const person = all.map(({ simulated: _, ...e }) => e);
    expect((await tested(all, { simulated: false })).answers).toBe(0);
    expect((await tested(person)).answers).toBe(0);
    expect((await tested([...all, ...person], { simulated: false })).answers).toBe(8);
  });

  it("keeps nothing it was not asked to read", async () => {
    const read = readExposure({ ...(await honest)[0], email: "a@b.c" });
    expect(read.ok && Object.keys(read.exposure)).not.toContain("email");
    expect(readExport("{")).toBeUndefined();
    expect(readExport('{"answers":4}')).toBeUndefined();
    expect(readExport('{"answers":[1]}')).toEqual([1]);
  });
});
