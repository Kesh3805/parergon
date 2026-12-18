/** The motion coordinator: a pure plan, then an executor on an injected clock. */
import { describe, expect, it, vi } from "vitest";
import { createMotionCoordinator, DEFAULT_EXPERIENCE, MAX_MOVING, planMotion, PROFILES, resolveExperience, type MotionClock, type MotionRequest } from "../src/experience/index.js";

const balanced = resolveExperience(DEFAULT_EXPERIENCE, { profile: "balanced" });
const req = (id: string, target: string, event: MotionRequest["event"] = "tool.start", more: Partial<MotionRequest> = {}): MotionRequest => ({ id, target, event, ...more });

describe("planMotion", () => {
  it("lets the later request for a target replace the earlier, and staggers by kind", () => {
    const plan = planMotion({ requests: [req("a1", "a"), req("b", "b"), req("a2", "a"), req("h", "x", "artifact.hydrate")], experience: balanced, readerReduces: false, running: new Set() });
    expect(plan.superseded).toEqual(["a1"]);
    expect(plan.steps.map((s) => [s.id, s.play === "animate" ? s.slot : s.reason])).toEqual([["b", 0], ["a2", 1], ["h", 0]]);
  });

  it("finishes what is still moving before it moves again", () => {
    const plan = planMotion({ requests: [req("m", "mark:1", "tool.complete")], experience: balanced, readerReduces: false, running: new Set(["mark:1"]) });
    expect(plan.interrupt).toEqual(["mark:1"]);
    expect(plan.steps[0]).toMatchObject({ play: "animate", slot: 0 });
  });

  it("is instant for the reader's setting, a host's, history, out of view, a recipe of none, and a crowd", () => {
    const one = (more: Partial<MotionRequest>, readerReduces = false, experience = balanced) =>
      planMotion({ requests: [req("r", "t", "tool.start", more)], experience, readerReduces, running: new Set() }).steps[0];
    expect(one({}, true)).toMatchObject({ play: "instant", reason: "policy" });
    expect(one({}, false, resolveExperience(balanced, { motion: { reducedMotion: "reduce" } }))).toMatchObject({ reason: "policy" });
    expect(one({}, false, resolveExperience(balanced, { motion: { enabled: false } }))).toMatchObject({ reason: "policy" });
    // A host's recipe cannot bring motion back where the policy turned it down.
    expect(one({}, false, resolveExperience(resolveExperience(balanced, { motion: { reducedMotion: "reduce" } }), { recipes: { "tool.start": { primitive: "rise", durationMs: 300 } } }))).toMatchObject({ reason: "policy" });
    expect(one({ history: true })).toMatchObject({ reason: "history" });
    expect(one({ hidden: true })).toMatchObject({ reason: "hidden" });
    expect(one({}, false, resolveExperience(balanced, { recipes: { "tool.start": { primitive: "none", durationMs: 0 } } }))).toMatchObject({ reason: "none" });
    const many = planMotion({ requests: Array.from({ length: 9 }, (_, i) => req(`s${i}`, `s${i}`)), experience: balanced, readerReduces: false, running: new Set(["busy"]) });
    expect(many.steps.filter((s) => s.play === "animate")).toHaveLength(MAX_MOVING - 1);
    expect(many.steps.at(-1)).toMatchObject({ play: "instant", reason: "crowded" });
  });
});

function fakeClock() {
  const deferred: (() => void)[] = [];
  const timers: { at: number; fn: () => void; live: boolean }[] = [];
  let now = 0;
  const clock: MotionClock = {
    after(ms, fn) {
      const t = { at: now + ms, fn, live: true };
      timers.push(t);
      return () => void (t.live = false);
    },
    defer: (fn) => void deferred.push(fn),
  };
  return {
    clock,
    flush: () => deferred.splice(0).forEach((f) => f()),
    advance(ms: number) {
      now += ms;
      for (const t of timers) if (t.live && t.at <= now) (t.live = false), t.fn();
    },
  };
}
function element() {
  const animations: { keyframes: Keyframe[]; options: KeyframeAnimationOptions; finish: ReturnType<typeof vi.fn> }[] = [];
  const el = document.body.appendChild(document.createElement("div"));
  el.animate = ((keyframes: Keyframe[], options: KeyframeAnimationOptions) => {
    const a = { keyframes, options, finish: vi.fn() };
    animations.push(a);
    return a as unknown as Animation;
  }) as unknown as Element["animate"];
  return { el, animations };
}

describe("createMotionCoordinator", () => {
  it("plans one commit's requests together, plays them, and interrupts a target that moves again", () => {
    const t = fakeClock();
    const plans: unknown[] = [];
    const c = createMotionCoordinator({ experience: () => balanced, readerReduces: () => false, clock: t.clock, visible: () => true, onPlan: (p) => plans.push(p) });
    const a = element();
    const b = element();
    c.request(req("a", "step:a"), a.el);
    c.request(req("b", "step:b"), b.el);
    expect(a.animations).toHaveLength(0);
    t.flush();
    expect(plans).toHaveLength(1);
    expect(a.animations[0]!.options).toMatchObject({ duration: PROFILES.balanced["tool.start"].durationMs, delay: 0, fill: "backwards" });
    expect(b.animations[0]!.options.delay).toBe(PROFILES.balanced["tool.start"].staggerMs);
    // The mark settles while its row is still rising: the row is a different target, so both play.
    c.request(req("a2", "step:a", "tool.start"), a.el);
    t.flush();
    expect(a.animations[0]!.finish).toHaveBeenCalledOnce();
    expect(a.animations).toHaveLength(2);
    // Once it has played, it is no longer moving and nothing is interrupted.
    t.advance(1000);
    c.request(req("a3", "step:a"), a.el);
    t.flush();
    expect(a.animations[1]!.finish).not.toHaveBeenCalled();
    c.dispose();
    expect(a.animations[2]!.finish).toHaveBeenCalledOnce();
  });

  it("leaves the page as it is where motion is off or the element cannot animate", () => {
    const t = fakeClock();
    const c = createMotionCoordinator({ experience: () => balanced, readerReduces: () => true, clock: t.clock, visible: () => true });
    const a = element();
    c.request(req("a", "step:a"), a.el);
    c.request(req("j", "step:j"), document.createElement("div"));
    t.flush();
    expect(a.animations).toHaveLength(0);
  });
});
