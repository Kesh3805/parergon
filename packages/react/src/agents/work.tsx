"use client";
/** What an agent is going to do, what it did and how long that took, one call it made, and work that goes on without you. */
import { formatNumber } from "../catalog/format.js";
import { any, Bar, Dropped, Facts, Head, isRecord, list, num, Quiet, text } from "../packs/card.js";
import { percent, plural, vars } from "../sets/shared.js";
import { Alert, listed, Mark, More, one, pack, Raw, STATUS, stood, stoodWord, Standing, TICKED, took, tookOf, when, wordOf, type Stood, type Timed } from "./shared.js";

const STEP = { name: text(["title", "task", "step", "label"], true), ...TICKED, who: text(["agent", "owner", "assignee"]), note: text(["detail", "result", "reason"]) };

const TaskPlan = one(
  "TaskPlan",
  "What an agent means to do, step by step, and how far it is. It counts the steps. steps: {name, status, who, note}.",
  { goal: text(["objective", "task", "title", "name"], true), steps: list(["plan", "tasks"], true, STEP), updated: text(["updatedAt"]) },
  (r, { id, read, hides }) => {
    const steps = r.steps!.map((x) => read(x, STEP)).filter((x) => x.name !== undefined).map((x) => ({ ...x, stood: stood(x) }));
    const stages = steps.map((x) => x.stood.stage ?? "other");
    const hidden = hides(["status", "conclusion", "error", "finished"], STEP) || hides(["steps"]);
    const done = stages.filter((x) => x === "done").length;
    const whole = steps.length === r.steps!.length && steps.every((x) => !x.stood.lost);
    return (
      <>
        <Head id={id} name={r.goal} under={hidden ? "Part of the plan is withheld" : !whole ? (steps.length === r.steps!.length ? "How far it is could not be read" : undefined) : steps.length > 0 ? `${done} of ${plural(steps.length, "step")} done` : "No steps"} />
        {!hidden && whole && steps.length > 1 && steps.length <= 40 ? (
          <span className="prg-a-way" aria-hidden="true">
            {stages.map((x, i) => (
              <i key={i} data-stage={x} style={vars({ "--prg-i": i })} />
            ))}
          </span>
        ) : null}
        <ol className="prg-a-steps">
          {steps.map((x, i) => (
            <li key={i} data-stage={stages[i]}>
              <Mark stage={stages[i]!} />
              <div>
                <span className="prg-a-step">
                  <bdi>{x.name}</bdi>
                  {/* The tick and the bar say done already: the word is kept for those who do not see them. */}
                  <small className={stages[i] === "done" ? "prg-sr" : undefined}>{stoodWord(x.stood)}</small>
                </span>
                {x.stood.error ? <Alert>{x.stood.error}</Alert> : null}
                {x.who || x.note ? <small>{[x.who, x.note].filter(Boolean).join(": ")}</small> : null}
              </div>
            </li>
          ))}
        </ol>
        <Dropped count={r.steps!.length - steps.length} what="step" />
        {r.updated ? <Quiet>{`Updated ${when(r.updated).text}`}</Quiet> : null}
      </>
    );
  },
  "planning",
);

const TIMES = { started: text(["startedAt", "start"]), ended: text(["endedAt", "finishedAt", "finished", "end"]), seconds: num(["durationSeconds", "duration_s", "secs"]), ms: num(["durationMs", "duration_ms", "latencyMs", "latency_ms"]) };
const CALL = { tool: any(["toolName", "function", "name"], true), ...STATUS, ...TIMES, input: any(["arguments", "args", "parameters"]), output: any(["result", "response"]), attempts: num(["tries"]) };
const PASSED = { name: text(["title", "task", "step", "label"], true), ...TICKED, note: text(["detail", "summary"]), ...TIMES, calls: list(["toolCalls"], false, CALL) };
/** Calls shown for a step, and steps shown for a run, before the rest folds away. */
const [FEW, MOST] = [3, 10];
/** A call as some services nest it: { function: { name, arguments } }. */
const callOf = <C extends Timed & { readonly tool?: unknown; readonly input?: unknown; readonly output?: unknown; readonly status?: unknown; readonly conclusion?: unknown; readonly error?: unknown }>(c: C) => {
  const of = isRecord(c.tool) ? c.tool : {};
  return { name: wordOf(c.tool), input: c.input ?? of["arguments"] ?? of["input"], output: c.output, took: tookOf(c), stood: stood(c) };
};
const NOTHING = "Nothing is recorded about what went in or came out.";

const RunLog = one(
  "RunLog",
  "What an agent did, in order, with the calls it made and how long each step took. It finds the slowest step. steps: {name, status, started and ended or seconds, note, calls: {tool, status, input, output, error}}.",
  { title: text(["name", "run", "task"], true), steps: list(["events", "spans"], true, PASSED), ...STATUS, started: TIMES.started, ended: TIMES.ended },
  (r, { id, read, hides, within }) => {
    const steps = r.steps!.map((x) => read(x, PASSED)).filter((x) => x.name !== undefined).map((x) => ({ ...x, took: tookOf(x), stood: stood(x), tools: (x.calls ?? []).map((c) => callOf(read(c, CALL))) }));
    const timed = steps.length > 1 && steps.length === r.steps!.length && steps.every((x) => x.took !== undefined) && !hides(["steps"]) && !hides(["seconds", "ms", "started", "ended"], PASSED);
    const most = Math.max(...steps.map((x) => x.took ?? 0), 0);
    const slow = timed && most > 0 ? steps.filter((x) => x.took === most) : [];
    const whole = tookOf(r);
    const calls = steps.reduce((n, x) => n + x.tools.length, 0);
    const call = (c: (typeof steps)[number]["tools"][number], n: number) => {
      return (
        <details key={n} className="prg-a-call">
          <summary>
            <code>{c.name ?? "A call without a name"}</code>
            <small>{listed(c.stood.stage !== "done" && stoodWord(c.stood), c.took !== undefined && took(c.took))}</small>
          </summary>
          {c.stood.error ? <Alert>{c.stood.error}</Alert> : null}
          <Raw name="Sent" value={c.input} />
          <Raw name="Came back" value={c.output} />
          {within(["input", "output", "tool"], CALL) ? <p className="prg-x-note">Part of this is withheld.</p> : c.input === undefined && c.output === undefined && !c.stood.error ? <p className="prg-x-note">{NOTHING}</p> : null}
        </details>
      );
    };
    /** What a fold may not hide: what failed, and what waits for someone. */
    const told = (of: readonly Stood[]) =>
      listed(...(["failed", "waiting"] as const).map((k) => [of.filter((x) => x.stage === k).length, k] as const).map(([n, k]) => n > 0 && `${n} ${k}`));
    // The end of a long run is what it came to, so the beginning is what folds away.
    const early = steps.length > MOST + 1 ? steps.slice(0, -MOST) : [];
    const draw = (some: typeof steps) => (
      <ol className="prg-a-steps">
        {some.map((x, i) => (
          <li key={i} data-stage={x.stood.stage ?? "other"}>
            <Mark stage={x.stood.stage ?? "other"} />
            <div>
              <span className="prg-a-step">
                <bdi>{x.name}</bdi>
                <small>{listed(x.stood.stage === "done" && x.took !== undefined ? undefined : stoodWord(x.stood), x.took !== undefined && took(x.took))}</small>
              </span>
              {timed && most > 0 ? <Bar share={x.took! / most} i={i} /> : null}
              {x.stood.error ? <Alert>{x.stood.error}</Alert> : null}
              {x.note ? <small>{x.note}</small> : null}
              {x.tools.slice(0, FEW + 1 === x.tools.length ? FEW + 1 : FEW).map(call)}
              {x.tools.length > FEW + 1 ? <More says={listed(`${x.tools.length - FEW} more calls`, told(x.tools.slice(FEW).map((c) => c.stood)))}>{x.tools.slice(FEW).map(call)}</More> : null}
            </div>
          </li>
        ))}
      </ol>
    );
    return (
      <>
        <Head id={id} over={r.started && when(r.started).text} name={r.title} under={listed(plural(steps.length, "step"), calls > 0 && plural(calls, "tool call"), whole !== undefined && took(whole))} aside={<Standing of={stood(r)} />} />
        {stood(r).error ? <Alert>{stood(r).error}</Alert> : null}
        {early.length > 0 ? <More says={listed(plural(early.length, "earlier step"), told(early.flatMap((x) => [x.stood, ...x.tools.map((c) => c.stood)])))}>{draw(early)}</More> : null}
        {draw(steps.slice(early.length))}
        <Dropped count={r.steps!.length - steps.length} what="step" />
        {slow.length === 1 ? <Quiet>{`Slowest: ${slow[0]!.name}, ${took(most)}`}</Quiet> : null}
      </>
    );
  },
);

const ToolCall = one("ToolCall", "One call to a tool: what went in, what came back, how long it took, and why it failed.", CALL, (given, { id, within }) => {
  const r = { ...given, ...callOf(given) };
  return (
    <>
      <Head id={id} over={r.started && when(r.started).text} name={<code>{r.name ?? "A call without a name"}</code>} under={listed(r.took !== undefined && took(r.took), r.attempts !== undefined && r.attempts > 1 && `${formatNumber(r.attempts)} attempts`)} aside={<Standing of={r.stood} />} />
      {r.stood.error ? <Alert>{r.stood.error}</Alert> : null}
      <Raw name="Sent" value={r.input} />
      <Raw name="Came back" value={r.output} />
      {within(["input", "output", "tool", "error"]) ? <p className="prg-x-note">Part of this is withheld.</p> : r.input === undefined && r.output === undefined && !r.stood.error ? <p className="prg-x-note">{NOTHING}</p> : null}
    </>
  );
});

const BackgroundRun = one(
  "BackgroundRun",
  "Work that goes on while the reader does something else: how far it is, what it is doing, and when it last reported. done, total: how many of how many.",
  { title: text(["name", "task"], true), ...STATUS, status: any(["state"], true), done: num(["completed", "processed"]), total: num(), now: text(["current", "currentStep", "doing"]), next: text(["nextStep"]), started: text(["startedAt"]), updated: text(["updatedAt", "lastUpdate", "heartbeat"]), ended: text(["endedAt", "finishedAt"]) },
  (r, { id, hides }) => {
    const known = r.done !== undefined && r.total !== undefined && r.total > 0 && r.done >= 0 && !hides(["done", "total"]);
    const at = stood(r);
    const stage = at.stage;
    const over = stage === "done" || stage === "failed" || stage === "skipped";
    return (
      <>
        <Head id={id} name={r.title} under={over ? undefined : r.now} aside={<Standing of={at} />} />
        {at.error ? <Alert>{at.error}</Alert> : null}
        {known ? (
          <div className="prg-a-far">
            <Bar share={r.done! / r.total!} />
            <Quiet>{listed(`${formatNumber(r.done!)} of ${formatNumber(r.total!)}`, r.done! > r.total! ? "more than expected" : percent(r.done!, r.total!))}</Quiet>
          </div>
        ) : null}
        {stage === "done" && known && r.done! < r.total! ? <p className="prg-x-note">It says it is done, but the count is short.</p> : null}
        <Facts of={[["Started", r.started && when(r.started).text], ["Finished", r.ended && when(r.ended).text], ["Last report", over ? undefined : r.updated && when(r.updated).text], ["Next", over ? undefined : r.next]]} />
        {stage === "running" && !r.updated ? <p className="prg-x-note">{hides(["updated"]) ? "When it last reported is withheld." : "It does not say when it last reported."}</p> : null}
      </>
    );
  },
);

export const workPack = pack("Agent work", "Plans, what was done, calls to tools, and work in the background.", { TaskPlan, RunLog, ToolCall, BackgroundRun });
