import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { createGate, emptyGate, nextWake, parsePlan, reduceGate, restoreGate, saveGate, type ExecuteReply, type ExecuteRequest, type GateCommand, type GateConfig, type GateEvent, type GateHost, type GateState, type Plan } from "../src/gate/index.js";

const DWELL = 600;
const TIMEOUT = 30_000;
const at = (ms: number) => new Date(Date.UTC(2026, 0, 1) + ms).toISOString();
/** The server's clock is hours away from this side's, and that must not matter. */
const plan = (id = "p1", more: Partial<Plan> = {}): Plan => ({ id, title: "Refund order FH-20418", changes: [{ field: "Refunded", before: 0, after: 239.82, unit: "USD" }], fingerprint: "v1", sentAt: at(9_999_999), expiresAt: at(9_999_999 + 60_000), ...more });

/** Runs events by hand, with a clock that is set and ids that count. */
function bench(start: GateState = emptyGate(0)) {
  let now = 0;
  let ids = 0;
  const config: GateConfig = { now: () => now, newId: () => `key-${++ids}` };
  const commands: GateCommand[] = [];
  const problems: string[] = [];
  interface Bench {
    state: GateState;
    readonly commands: GateCommand[];
    readonly problems: string[];
    wait(ms: number): Bench;
    /** Time goes by and nothing wakes the gate. */
    sleep(ms: number): Bench;
    do(event: GateEvent): Bench;
    prepare(reply?: unknown): Bench;
    read(): Bench;
    approve(planId?: string): Bench;
    settle(reply: unknown, tries?: number, key?: string): Bench;
    sent(): Extract<GateCommand, { type: "execute" }>[];
  }
  const b: Bench = {
    state: start,
    commands,
    problems,
    wait: (ms: number) => ((now += ms), b.do({ type: "tick" })),
    sleep: (ms: number) => ((now += ms), b),
    do(event: GateEvent) {
      const r = reduceGate(b.state, event, config);
      b.state = r.state;
      if (r.command) commands.push(r.command);
      if (r.problem) problems.push(r.problem);
      return b;
    },
    prepare: (reply: unknown = plan()) => b.do({ type: "prepare" }).do({ type: "prepared", request: b.state.request, reply }),
    read: () => b.do({ type: "shown", planId: b.state.plan!.id }).wait(DWELL),
    approve: (planId = b.state.plan!.id) => b.do({ type: "approve", planId }),
    settle: (reply: unknown, tries = b.state.attempt!.tries, key = b.state.attempt!.key) => b.do({ type: "settled", key, try: tries, reply }),
    sent: () => commands.filter((c) => c.type === "execute"),
  };
  return b;
}
const unknown = () => bench().prepare().read().approve().settle(undefined);

describe("gate", () => {
  it("goes from a plan to done, and sends only the id, the fingerprint and a key (G1)", () => {
    const b = bench().prepare();
    expect(b.state).toMatchObject({ status: "ready", open: false });
    b.read().approve();
    expect(b.state.status).toBe("executing");
    expect(b.sent()).toEqual([{ type: "execute", planId: "p1", fingerprint: "v1", key: "key-1", try: 1 }]);
    b.settle({ status: "done", message: "Refunded" });
    expect(b.state).toMatchObject({ status: "done", said: "Refunded" });
    expect(b.do({ type: "prepare" }).state.status).toBe("done");
  });

  it("does not take an approval of a plan that was not shown, or was shown a moment ago (G1)", () => {
    const b = bench().prepare().wait(5_000).approve();
    expect(b.state.status).toBe("ready");
    b.do({ type: "shown", planId: "p1" }).wait(DWELL - 1).approve();
    expect(b.sent()).toEqual([]);
    b.wait(1).approve();
    expect(b.sent()).toHaveLength(1);
  });

  it("sends once however often it is pressed (G1)", () => {
    const b = bench().prepare().read().approve().approve().do({ type: "retry", key: "key-1" }).approve();
    expect(b.sent()).toHaveLength(1);
    b.settle({ status: "done" }).approve();
    expect(b.sent()).toHaveLength(1);
  });

  it("keeps a plan as it was read, whatever the host does to the object afterwards (G2)", () => {
    const mine = { ...plan(), changes: [{ field: "Amount", before: 0, after: 20 }] };
    const b = bench().prepare(mine);
    mine.changes[0]!.after = 2000;
    mine.title = "Something else";
    expect(b.state.plan).toMatchObject({ title: "Refund order FH-20418", changes: [{ after: 20 }] });
    expect(Object.isFrozen(b.state.plan) && Object.isFrozen(b.state.plan!.changes) && Object.isFrozen(b.state.plan!.changes[0])).toBe(true);
  });

  it("refuses a known id with other contents, and takes the same plan again (G2)", () => {
    const b = bench().prepare().read().do({ type: "inputs", fingerprint: "v2" }).do({ type: "inputs", fingerprint: "v1" });
    expect(b.state.status).toBe("changed");
    b.prepare(plan("p1", { title: "Delete everything" }));
    expect(b.state).toMatchObject({ status: "failed", during: "prepare" });
    expect(b.problems).toEqual(["plan: a known id with other contents"]);
    expect(b.prepare(plan("p1", { sentAt: at(5), expiresAt: at(60_005) })).state).toMatchObject({ status: "ready", open: false });
  });

  it("ignores a late reply to an earlier request, and to another key (G3)", () => {
    const b = bench().do({ type: "prepare" }).do({ type: "decline" }).do({ type: "prepare" });
    b.do({ type: "prepared", request: 1, reply: plan("old") });
    expect(b.state.status).toBe("preparing");
    b.do({ type: "prepared", request: 2, reply: plan("new") }).do({ type: "prepared", request: 1, reply: plan("old") });
    expect(b.state.plan!.id).toBe("new");
    b.read().approve("old");
    expect(b.sent()).toEqual([]);
    b.approve().settle({ status: "done" }, 1, "another");
    expect(b.state.status).toBe("executing");
  });

  it("expires by the span the server gave, counted from the request, and even if nothing woke it (G4)", () => {
    const b = bench().do({ type: "prepare" }).sleep(10_000);
    b.do({ type: "prepared", request: 1, reply: plan() }).read();
    expect(b.state.deadline).toBe(60_000);
    b.sleep(49_400).approve();
    expect(b.state.status).toBe("expired");
    expect(b.sent()).toEqual([]);
    // The same plan sent again has the rest of its time and no more.
    expect(b.prepare(plan("p1", { sentAt: at(60_000), expiresAt: at(60_000) })).state.status).toBe("expired");
  });

  it("needs a new plan, seen, once what it rests on has changed (G4)", () => {
    const b = bench().prepare().read().do({ type: "inputs", fingerprint: "v2" }).approve();
    expect(b.state.status).toBe("changed");
    b.prepare(plan("p2"));
    // Worked out from the old state: no better than the last one.
    expect(b.state.status).toBe("changed");
    b.prepare(plan("p3", { fingerprint: "v2" })).approve();
    expect(b.sent()).toEqual([]);
    expect(b.state.previous!.id).toBe("p1");
    expect(b.read().approve().sent()).toMatchObject([{ planId: "p3", fingerprint: "v2" }]);
  });

  it.each([
    [{ status: "changed", reason: "The order was edited" }, "changed"],
    [{ status: "expired" }, "expired"],
    [{ status: "failed", reason: "The card is closed" }, "failed"],
  ] as const)("takes the server's word that nothing was done: %j", (reply, status) => {
    const b = bench().prepare().read().approve().settle(reply);
    expect(b.state.status).toBe(status);
    b.approve().do({ type: "retry", key: "key-1" });
    expect(b.sent()).toHaveLength(1);
    // The id was sent under a key, so it is never sent under another (G5).
    expect(b.prepare(plan()).state).toMatchObject({ status: "failed", during: "prepare" });
    expect(b.prepare(plan("p2")).read().approve().sent()[1]).toMatchObject({ planId: "p2", key: "key-2", try: 1 });
  });

  it("asks again under the same key when it is not known, and offers nothing new until then (G5, G6)", () => {
    const b = bench().prepare().read().approve().wait(TIMEOUT);
    expect(b.state.status).toBe("unknown");
    for (const type of ["prepare", "decline"] as const) expect(b.do({ type }).state.status).toBe("unknown");
    b.do({ type: "inputs", fingerprint: "v9" }).wait(10 * 60_000).approve().do({ type: "retry", key: "other" });
    expect(b.sent()).toHaveLength(1);
    b.do({ type: "retry", key: "key-1" }).do({ type: "retry", key: "key-1" });
    expect(b.sent().map((c) => [c.key, c.planId, c.try])).toEqual([["key-1", "p1", 1], ["key-1", "p1", 2]]);
    // The first try's silence says nothing about the second.
    expect(b.settle(undefined, 1).state.status).toBe("executing");
    // Its answer does: it is the same key.
    expect(b.settle({ status: "done" }, 1).state.status).toBe("done");
  });

  it("does not send when the id source repeats itself (G5)", () => {
    let n = 0;
    const config: GateConfig = { now: () => (n += 10_000), newId: () => "same" };
    let state = emptyGate(0);
    const go = (e: GateEvent) => reduceGate(state, e, config);
    const round = (id: string) => {
      state = go({ type: "prepare" }).state;
      state = go({ type: "prepared", request: state.request, reply: plan(id, { expiresAt: at(9_999_999 + 9_000_000) }) }).state;
      state = go({ type: "shown", planId: id }).state;
      const r = go({ type: "approve", planId: id });
      state = r.state;
      return r;
    };
    expect(round("p1").command).toMatchObject({ key: "same" });
    state = go({ type: "settled", key: "same", try: 1, reply: { status: "failed" } }).state;
    expect(round("p2")).toMatchObject({ problem: "newId: not a new id", state: { status: "ready" } });
  });

  it.each([undefined, null, "ok", {}, { status: "success" }, { status: "unknown" }, { ok: true }, []])("does not call %j failed, or done (G7)", (reply) => {
    expect(bench().prepare().read().approve().settle(reply).state.status).toBe("unknown");
  });

  it("believes that it was done even after the server first said it was not (G7)", () => {
    const b = bench().prepare().read().approve().settle({ status: "failed" }).settle({ status: "done" }, 1);
    expect(b.state.status).toBe("done");
    expect(b.settle({ status: "failed" }).state.status).toBe("done");
  });

  it.each<[string, unknown]>([
    ["not an object", [plan()]],
    ["a field that would not be shown", { ...plan(), alsoDeletes: "/srv" }],
    ["id", { ...plan(), id: " " }],
    ["title", { ...plan(), title: 5 }],
    ["target", { ...plan(), target: { name: "production" } }],
    ["undo", { ...plan(), undo: "no" }],
    ["fingerprint", { ...plan(), fingerprint: undefined }],
    ["sentAt", { ...plan(), sentAt: "soon" }],
    ["expiresAt", { ...plan(), expiresAt: undefined }],
    ["effects", { ...plan(), effects: [{ text: "x" }] }],
    ["nothing it would do", { ...plan(), changes: [] }],
    ["changes", { ...plan(), changes: [{ field: "a", before: null, after: 1 }] }],
    ["changes", { ...plan(), changes: [{ field: "a", after: 1, note: "and b" }] }],
    ["changes", { ...plan(), changes: [{ field: "a" }] }],
    ["changes", { ...plan(), changes: [{ field: "a", after: Number.NaN }] }],
  ])("refuses a plan it could not show in full: %s (G8)", (reason, value) => {
    expect(parsePlan(value)).toEqual({ ok: false, reason });
    const b = bench().prepare(value);
    expect(b.state).toMatchObject({ status: "failed", during: "prepare" });
    expect(b.state.plan).toBeUndefined();
  });

  it("passes on why there is no plan, and does not wait for one forever", () => {
    expect(bench().prepare({ refused: "This order was already refunded." }).state).toMatchObject({ status: "failed", during: "prepare", said: "This order was already refunded." });
    expect(bench().do({ type: "prepare" }).wait(TIMEOUT).state).toMatchObject({ status: "failed", during: "prepare" });
  });

  it("comes back from a reload with the approval that was sent, and never with one that was not (G9)", () => {
    const back = (b: { state: GateState }) => restoreGate(JSON.parse(JSON.stringify(saveGate(b.state) ?? null)), 0);
    expect(back(bench().prepare().read()).status).toBe("idle");
    expect(back(bench().prepare().read().do({ type: "inputs", fingerprint: "x" })).status).toBe("idle");
    for (const b of [bench().prepare().read().approve(), unknown()]) {
      const again = bench(back(b));
      expect(again.state.status).toBe("unknown");
      again.approve().do({ type: "prepare" }).do({ type: "retry", key: "key-1" });
      expect(again.commands).toEqual([{ type: "execute", planId: "p1", fingerprint: "v1", key: "key-1", try: 2 }]);
    }
    // Told that it was not done, a page that was reloaded still never sends that plan under a second key (G5).
    const over = bench(back(unknown())).settle({ status: "expired" });
    expect(over.prepare(plan()).state).toMatchObject({ status: "failed", during: "prepare" });
    expect(back(bench().prepare().read().approve().settle({ status: "done", message: "Refunded" }))).toMatchObject({ status: "done", said: "Refunded" });
    const good = saveGate(unknown().state)!;
    for (const bad of [null, "x", { ...good, v: 2 }, { ...good, status: "ready" }, { ...good, key: "" }, { ...good, tries: 0 }, { ...good, plan: { ...good.plan, extra: 1 } }]) expect(restoreGate(bad, 0).status).toBe("idle");
  });
});

/* A server as the docs ask for, a network that loses things, and a person who presses everything ---- */

interface Made {
  readonly plan: Plan;
  readonly version: number;
  readonly until: number;
}

/** Everything that can happen, in any order. */
type Step =
  | { do: "wait"; ms: number }
  | { do: "on" | "press" | "show" | "prepare" | "retry" | "decline" | "edit" | "notice" | "reload" }
  | { do: "stale" | "replay" | "deliver"; pick: number }
  | { do: "network"; pick: number; arrives: boolean; reply: "now" | "later" | "lost" | "error" };
const step: fc.Arbitrary<Step> = fc.oneof(
  // What a person and a working network would do next. Without it a random walk almost never gets to the end.
  { weight: 24, arbitrary: fc.record({ do: fc.constant("on" as const) }) },
  { weight: 4, arbitrary: fc.record({ do: fc.constant("wait" as const), ms: fc.constantFrom(1, 100, 600, 700, 5_000, 31_000, 61_000) }) },
  { weight: 6, arbitrary: fc.record({ do: fc.constantFrom("press" as const, "show" as const, "prepare" as const, "retry" as const) }) },
  // A press that was meant for a plan on show earlier.
  { weight: 2, arbitrary: fc.record({ do: fc.constantFrom("stale" as const, "replay" as const), pick: fc.nat(20) }) },
  { weight: 1, arbitrary: fc.record({ do: fc.constantFrom("decline" as const, "edit" as const, "notice" as const, "reload" as const) }) },
  // The request reaches the server or not, and its reply comes back now, later or never.
  { weight: 8, arbitrary: fc.record({ do: fc.constant("network" as const), pick: fc.nat(20), arrives: fc.boolean(), reply: fc.constantFrom("now" as const, "later" as const, "lost" as const, "error" as const) }) },
  { weight: 3, arbitrary: fc.record({ do: fc.constant("deliver" as const), pick: fc.nat(20) }) },
);

describe("gate, whatever happens", () => {
  it("nothing is done that was not read and approved, and nothing twice (G1 to G6, G9)", () => {
    let done = 0;
    fc.assert(
      fc.property(fc.array(step, { minLength: 10, maxLength: 80 }), (steps) => {
        let now = 0;
        let ids = 0;
        const config: GateConfig = { now: () => now, newId: () => `k${++ids}` };
        // The server.
        let version = 1;
        const made = new Map<string, Made>();
        const answered = new Map<string, ExecuteReply>();
        const carriedOut: { planId: string; key: string }[] = [];
        const makePlan = (): Plan => {
          const id = `p${made.size + 1}`;
          const p = plan(id, { title: `Set it from version ${version}`, changes: [{ field: "Version", before: version, after: made.size + 1000 }], fingerprint: `v${version}` });
          made.set(id, { plan: p, version, until: now + 60_000 });
          return p;
        };
        const execute = ({ planId, key }: ExecuteRequest): ExecuteReply => {
          const kept = answered.get(key);
          if (kept) return kept;
          const it = made.get(planId);
          const reply: ExecuteReply = !it ? { status: "failed" } : now >= it.until ? { status: "expired" } : it.version !== version ? { status: "changed" } : { status: "done" };
          if (reply.status === "done") {
            carriedOut.push({ planId, key });
            version++;
          }
          answered.set(key, reply);
          return reply;
        };
        // The page: what was on it, since when, and what was pressed.
        let state = emptyGate(0);
        const onShow = new Map<string, { plan: string; since: number }>();
        const approvals = new Map<string, string>();
        const old: GateEvent[] = [];
        const requests: GateCommand[] = [];
        const replies: GateEvent[] = [];
        const send = (event: GateEvent) => {
          const was = state;
          const r = reduceGate(state, event, config);
          state = r.state;
          old.push(event);
          if (r.command?.type === "execute") {
            const { planId, key } = r.command;
            // Only a press or a retry sends anything, only what was on show long enough, and always one key to a plan.
            expect(["approve", "retry"]).toContain(event.type);
            if (event.type === "approve") {
              expect(event.planId).toBe(planId);
              const seen = onShow.get(planId)!;
              expect(seen.plan).toBe(JSON.stringify(was.plan));
              expect(now - seen.since).toBeGreaterThanOrEqual(DWELL);
              expect([...approvals.keys(), ...approvals.values()]).not.toContain(key);
              expect(approvals.has(planId)).toBe(false);
              approvals.set(planId, key);
            }
            expect(approvals.get(planId)).toBe(key);
          }
          if (r.command && r.command.type !== "decline") requests.push(r.command);
          // From "not known" only the host's word or a retry leads on.
          if (was.status === "unknown" && state.status !== "unknown") expect(["settled", "retry"]).toContain(event.type);
          // A plan that fell does not stand up again by itself.
          if ((was.status === "expired" || was.status === "changed") && state.status === "ready") throw new Error("a void plan came back");
        };
        const onward = (): Step => {
          if (state.status === "ready") return state.open ? { do: "press" } : state.shownAt === undefined ? { do: "show" } : { do: "wait", ms: DWELL };
          if (state.status === "preparing" || state.status === "executing") return { do: "network", pick: requests.length - 1, arrives: true, reply: "now" };
          return { do: state.status === "unknown" ? "retry" : "prepare" };
        };
        for (const step of steps) {
          send({ type: "tick" });
          const s = step.do === "on" ? onward() : step;
          if (s.do === "wait") now += s.ms;
          else if (s.do === "show" && state.status === "ready") {
            const id = state.plan!.id;
            if (!onShow.has(id)) onShow.set(id, { plan: JSON.stringify(state.plan), since: now });
            send({ type: "shown", planId: id });
          } else if (s.do === "press") send({ type: "approve", planId: state.plan?.id ?? "none" });
          else if (s.do === "prepare" || s.do === "decline") send({ type: s.do });
          else if (s.do === "retry") send({ type: "retry", key: state.attempt?.key ?? "none" });
          else if (s.do === "stale") send({ type: "approve", planId: `p${s.pick}` });
          else if (s.do === "replay" && old.length > 0) send(old[s.pick % old.length]!);
          else if (s.do === "edit") version++;
          else if (s.do === "notice") send({ type: "inputs", fingerprint: `v${version}` });
          else if (s.do === "reload") {
            state = restoreGate(JSON.parse(JSON.stringify(saveGate(state) ?? null)), now);
            expect(["idle", "unknown", "done"]).toContain(state.status);
            old.length = replies.length = 0;
          } else if (s.do === "network" && requests.length > 0) {
            // It stays in the list: a network may deliver one request twice.
            const c = requests[s.pick % requests.length]!;
            const answer = s.arrives ? (c.type === "prepare" ? makePlan() : c.type === "execute" ? execute(c) : undefined) : undefined;
            if (s.reply === "lost") continue;
            const reply = s.reply === "error" ? undefined : answer;
            const event: GateEvent = c.type === "prepare" ? { type: "prepared", request: c.request, reply } : { type: "settled", key: (c as ExecuteRequest).key, try: (c as ExecuteRequest).try, reply };
            if (s.reply === "later") replies.push(event);
            else send(event);
          } else if (s.do === "deliver" && replies.length > 0) send(replies[s.pick % replies.length]!);

          // What the reader is told is so.
          if (state.status === "done") expect(carriedOut.map((c) => c.key)).toContain(state.attempt!.key);
          if (state.attempt && ["failed", "expired", "changed"].includes(state.status)) expect(carriedOut.map((c) => c.key)).not.toContain(state.attempt.key);
        }
        expect(new Set(carriedOut.map((c) => c.planId)).size).toBe(carriedOut.length);
        for (const c of carriedOut) expect(approvals.get(c.planId)).toBe(c.key);
        done += carriedOut.length;
      }),
      { numRuns: 800 },
    );
    // The walk has to get somewhere, or it proves nothing.
    expect(done).toBeGreaterThan(100);
  });
});

describe("a gate that runs", () => {
  /** A clock that moves only when told to. */
  function world(host: Partial<GateHost> = {}, initial?: GateState) {
    let now = 0;
    let ids = 0;
    const waits = new Set<{ at: number; wake: () => void }>();
    const log: string[] = [];
    const sent: ExecuteRequest[] = [];
    const gate = createGate(
      { prepare: () => plan(), execute: (r) => (sent.push(r), log.push("execute"), { status: "done" }), ...host },
      {
        now: () => now,
        newId: () => `k${++ids}`,
        later(wake, ms) {
          const w = { at: now + ms, wake };
          waits.add(w);
          return () => void waits.delete(w);
        },
        save: (s) => log.push(`save ${s?.status}`),
        ...(initial ? { initial } : {}),
      },
    );
    const flush = async () => {
      for (let i = 0; i < 6; i++) await Promise.resolve();
    };
    const wait = async (ms: number) => {
      const end = now + ms;
      for (;;) {
        const next = [...waits].filter((w) => w.at <= end).sort((a, b) => a.at - b.at)[0];
        if (!next) break;
        now = next.at;
        waits.delete(next);
        next.wake();
        await flush();
      }
      now = end;
    };
    const ready = async () => {
      gate.prepare();
      await flush();
      gate.shown(gate.getState().plan!.id);
      await wait(DWELL);
    };
    return { gate, wait, flush, ready, log, sent, waits };
  }

  it("saves the key before anything is sent", async () => {
    const w = world();
    await w.ready();
    w.gate.approve("p1");
    w.gate.approve("p1");
    await w.flush();
    expect(w.log).toEqual(["save unknown", "execute", "save done"]);
    expect(w.sent).toEqual([{ planId: "p1", fingerprint: "v1", key: "k1", try: 1 }]);
    expect(w.waits.size).toBe(0);
  });

  it("wakes itself to open, to expire and to stop waiting", async () => {
    const w = world({ execute: () => new Promise(() => {}) });
    await w.ready();
    expect(w.gate.getState().open).toBe(true);
    await w.wait(60_000);
    expect(w.gate.getState().status).toBe("expired");
    const v = world({ execute: () => new Promise(() => {}) });
    await v.ready();
    v.gate.approve("p1");
    await v.wait(TIMEOUT);
    expect(v.gate.getState().status).toBe("unknown");
  });

  it("takes a throw for no word at all, in either half (G7)", async () => {
    const bad = () => {
      throw new Error("ECONNRESET");
    };
    const w = world({ execute: bad });
    await w.ready();
    w.gate.approve("p1");
    await w.flush();
    expect(w.gate.getState()).toMatchObject({ status: "unknown" });
    const v = world({ prepare: bad });
    v.gate.prepare();
    await v.flush();
    expect(v.gate.getState()).toMatchObject({ status: "failed", during: "prepare" });
    expect(v.gate.getState().said).toBeUndefined();
  });

  it("stands for longer than a timer can count", async () => {
    const w = world({ prepare: () => plan("p1", { expiresAt: at(9_999_999 + 40 * 86_400_000) }) });
    await w.ready();
    await w.wait(30 * 86_400_000);
    expect(w.gate.getState()).toMatchObject({ status: "ready", open: true });
    await w.wait(10 * 86_400_000);
    expect(w.gate.getState().status).toBe("expired");
    expect(nextWake(w.gate.getState(), {})).toBeUndefined();
  });
});
