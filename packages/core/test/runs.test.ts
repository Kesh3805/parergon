import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { compileArtifact, emptyRun, hydrateRun, replayRun, reduceRun, resumeAfter, serializeRun, splitProse, summarizeRun, type RunState } from "../src/runs/index.js";
import { registry } from "./helpers.js";

const kpi = (id: string, value: unknown = { path: "/total" }) => ({ id, revision: 0, rootId: "k", nodes: { k: { id: "k", type: "Kpi", props: { label: "Revenue", value } } } });
const config = { registry };

/** A run told in order: a reservation, a step that fails once and then works, the artifact, the end. */
function story(runId = "r1"): Record<string, unknown>[] {
  const e = (seq: number, type: string, body: Record<string, unknown> = {}) => ({ v: 1, runId, seq, type, ...body });
  return [
    e(0, "run.start"),
    e(1, "artifact.reserved", { artifactId: "a1", kind: "figure", title: "Revenue", layout: { minHeight: 120 }, stepId: "q" }),
    e(2, "step.attempt", { stepId: "q", attempt: 1, label: "Read revenue", status: "running" }),
    e(3, "step.attempt", { stepId: "q", attempt: 1, status: "failed", meta: { durationMs: 300 } }),
    e(4, "step.attempt", { stepId: "q", attempt: 2, status: "running" }),
    e(5, "step.attempt", { stepId: "q", attempt: 2, status: "done", meta: { durationMs: 900, rows: 12, source: "Finance warehouse" } }),
    e(6, "artifact.hydrated", { artifactId: "a1", revision: 1, surface: kpi("a1"), data: { total: 2747000 }, lineage: { source: "Finance warehouse", asOf: "2026-06-30", rowCount: 12 } }),
    e(7, "artifact.reserved", { artifactId: "a2", kind: "chart", layout: { minHeight: 280, aspectRatio: 1.6 } }),
    e(8, "run.end", { status: "complete" }),
  ];
}

const seen = (s: RunState) => serializeRun(s);

describe("runs", () => {
  it("tells a run in order, and keeps the failed attempt behind a recovered step (R3, R5)", () => {
    const { state, diagnostics } = replayRun(story(), config);
    expect(diagnostics).toEqual([]);
    expect(state.status).toBe("complete");
    expect(state.artifacts.a1).toMatchObject({ state: "hydrated", title: "Revenue", revision: 1, lineage: { source: "Finance warehouse" } });
    // A place that never got its data does not wait forever.
    expect(state.artifacts.a2).toMatchObject({ state: "missing", layout: { minHeight: 280 } });
    expect(state.steps.q).toMatchObject({ label: "Read revenue", status: "recovered" });
    expect(state.steps.q!.attempts.map((a) => a.status)).toEqual(["failed", "done"]);
    expect(summarizeRun(state)).toEqual({ sources: ["Finance warehouse"], rows: 12, durationMs: 1200, steps: 1, recovered: 1, failed: 0, unshown: 1 });
  });

  it("ends where it ends whatever order the events arrive in, and duplicates change nothing (R1)", () => {
    const events = story();
    const expected = seen(replayRun(events, config).state);
    fc.assert(
      fc.property(fc.shuffledSubarray(events, { minLength: events.length, maxLength: events.length }), fc.array(fc.nat(events.length - 1), { maxLength: 6 }), (order, again) => {
        const withRepeats = [...order, ...again.map((i) => events[i]!)];
        // Repeats sent before the end apply once; repeats after it are refused as late, and change nothing.
        expect(seen(replayRun(withRepeats, config).state)).toEqual(expected);
      }),
    );
  });

  it("resumes from a snapshot to the same place as a full replay (R7)", () => {
    const events = story();
    fc.assert(
      fc.property(fc.integer({ min: 1, max: events.length }), (cut) => {
        const head = replayRun(events.slice(0, cut), config).state;
        const back = hydrateRun(JSON.parse(JSON.stringify(serializeRun(head))), config);
        expect(back.diagnostics).toEqual([]);
        expect(seen(back.state)).toEqual(seen(head));
        let state = back.state;
        for (const event of events.slice(resumeAfter(state) + 1)) state = reduceRun(state, event, config).state;
        expect(seen(state)).toEqual(seen(replayRun(events, config).state));
      }),
    );
  });

  it("refuses an artifact whose figure the plan typed itself, and draws nothing of it (R4)", () => {
    const events = story();
    events[6] = { ...events[6], surface: kpi("a1", 9000000) };
    const { state, diagnostics } = replayRun(events, config);
    expect(state.artifacts.a1).toMatchObject({ state: "refused" });
    expect(state.artifacts.a1).not.toHaveProperty("surface");
    expect(state.artifacts.a1).not.toHaveProperty("data");
    expect(diagnostics.some((d) => d.code === "binding.required")).toBe(true);
  });

  it("checks a snapshot again when it comes back, and refuses what no longer passes (R8)", () => {
    const snap = JSON.parse(JSON.stringify(serializeRun(replayRun(story(), config).state)));
    snap.artifacts[0].surface.nodes.k.props.value = 9000000;
    const back = hydrateRun(snap, config);
    expect(back.state.artifacts.a1).toMatchObject({ state: "refused" });
    expect(back.state.artifacts.a1).not.toHaveProperty("data");
    // A status the attempts do not bear out is worked out again, not believed.
    const lying = JSON.parse(JSON.stringify(serializeRun(replayRun(story(), config).state)));
    lying.steps[0].status = "done";
    expect(hydrateRun(lying, config).state.steps.q!.status).toBe("recovered");
    expect(hydrateRun({ ...lying, runId: { toString: () => "r1" } }, config).diagnostics[0]!.code).toBe("event.invalid");
  });

  it("keeps only newer revisions, and never moves an artifact backwards (R3)", () => {
    const events = story().slice(0, 7);
    const e = (seq: number, body: Record<string, unknown>) => ({ v: 1, runId: "r1", seq, ...body });
    const older = e(7, { type: "artifact.hydrated", artifactId: "a1", revision: 1, surface: kpi("a1"), data: { total: 1 } });
    const failed = e(8, { type: "artifact.failed", artifactId: "a1", reason: "Timed out" });
    const newer = e(9, { type: "artifact.hydrated", artifactId: "a1", revision: 2, surface: kpi("a1"), data: { total: 3 } });
    const { state, diagnostics } = replayRun([...events, older, failed, newer], config);
    expect(state.artifacts.a1).toMatchObject({ state: "hydrated", revision: 2, data: { total: 3 } });
    expect(diagnostics.map((d) => d.code)).toEqual(["stream.stale-event", "event.invalid"]);
  });

  it("starts a turn again on reset, and nothing from the thrown-away turn stays (R6)", () => {
    const e = (seq: number, type: string, body: Record<string, unknown> = {}) => ({ v: 1, runId: "r1", seq, type, ...body });
    const { state } = replayRun([...story().slice(0, 6), e(6, "run.reset"), e(7, "artifact.reserved", { artifactId: "b1", kind: "table" })], config);
    expect(state.resets).toBe(1);
    expect(state.order).toEqual(["b1"]);
    expect(state.stepOrder).toEqual([]);
  });

  it("applies nothing after the end, and says what waited past it (R2)", () => {
    const e = (seq: number, type: string, body: Record<string, unknown> = {}) => ({ v: 1, runId: "r1", seq, type, ...body });
    const { state, diagnostics } = replayRun([e(0, "run.start"), e(3, "artifact.reserved", { artifactId: "late", kind: "chart" }), e(1, "run.end", { status: "incomplete" }), e(2, "artifact.reserved", { artifactId: "x", kind: "chart" })], config);
    expect(state.status).toBe("incomplete");
    expect(state.order).toEqual([]);
    expect(diagnostics.map((d) => d.code)).toEqual(["stream.after-end", "stream.after-end"]);
  });

  it("refuses events with the wrong shape, naming the field and never the value", () => {
    const bad = [
      { v: 2, runId: "r1", seq: 0, type: "run.start" },
      { v: 1, runId: "r1", seq: -1, type: "run.start" },
      { v: 1, runId: "r1", seq: 1, type: "step.attempt", stepId: "q", attempt: 0, status: "running" },
      { v: 1, runId: "r1", seq: 1, type: "artifact.hydrated", artifactId: "a", revision: 1, surface: kpi("a"), data: { x: () => 1 } },
      { v: 1, runId: "r1", seq: 1, type: "artifact.reserved", artifactId: "__proto__", kind: "chart" },
      { v: 1, runId: "r1", seq: 1, type: "artifact.failed", artifactId: "a", reason: "secret 4111111111111111".repeat(40) },
    ];
    for (const event of bad) {
      const { state, diagnostics } = reduceRun(emptyRun("r1"), event, config);
      expect(diagnostics[0]!.code).toBe("event.invalid");
      expect(diagnostics[0]!.message).not.toContain("4111");
      expect(state).toEqual(emptyRun("r1"));
    }
  });

  it("holds back a half-written anchor while text streams", () => {
    expect(splitProse("Revenue rose. [[artifact:a1]] Costs fell.")).toEqual([{ text: "Revenue rose. " }, { artifactId: "a1" }, { text: " Costs fell." }]);
    expect(splitProse("Revenue rose. [[artif", true)).toEqual([{ text: "Revenue rose. " }]);
    expect(splitProse("Revenue rose. [[artif")).toEqual([{ text: "Revenue rose. [[artif" }]);
    expect(splitProse("a [[b]] c", true)).toEqual([{ text: "a [[b]] c" }]);
    expect(splitProse("[[artifact:has space]]")).toEqual([{ text: "[[artifact:has space]]" }]);
  });

  it("compiles a typed artifact into a surface that passes the same checks", () => {
    const surface = compileArtifact("m", { kind: "metric", label: "Revenue", path: "/total", unit: "USD" });
    const e = (seq: number, type: string, body: Record<string, unknown> = {}) => ({ v: 1, runId: "r1", seq, type, ...body });
    const { state, diagnostics } = replayRun([e(0, "run.start"), e(1, "artifact.hydrated", { artifactId: "m", revision: 1, surface, data: { total: 5 } })], config);
    expect(diagnostics).toEqual([]);
    expect(state.artifacts.m!.state).toBe("hydrated");
    expect(compileArtifact("t", { kind: "series", title: "By month", path: "/rows", x: "month", y: ["revenue"], chart: "bar" }).nodes.root!.type).toBe("BarChart");
  });
});
