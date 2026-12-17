"use client";
/** What an agent does without being asked: work on a schedule, what happened, and what it noticed. */
import { any, Dropped, Facts, flag, Head, lines, list, Pill, Quiet, text, unread } from "../packs/card.js";
import { plural, vars } from "../sets/shared.js";
import { words } from "../statement.js";
import { Alert, Answers, capital, inTime, isOpen, Lines, linesOf, listed, many, More, one, pack, plainly, stood, STATUS, tally, when } from "./shared.js";

const RUN = { at: text(["time", "started", "startedAt", "date"], true), ...STATUS, status: any(["state", "result"]) };

const Automation = one(
  "Automation",
  "Work that repeats, or starts when something happens: when, what it does, whether it is on, and how the last runs went. runs: {at, status}.",
  { name: text(["title"], true), when: text(["schedule", "trigger", "cadence"], true), does: text(["task", "action", "description"]), on: flag(["enabled", "isActive"]), next: text(["nextRun", "nextRunAt"]), timezone: text(["tz", "timeZone"]), runs: list(["history", "recentRuns"], false, RUN) },
  (r, { id, read, hides }) => {
    const all = (r.runs ?? []).map((x) => read(x, RUN)).map((x) => ({ at: x.at, stage: stood(x).stage })).filter((x) => x.at !== undefined && x.stage !== undefined);
    const lost = (r.runs?.length ?? 0) - all.length;
    // One that is still to come is not a run yet.
    const { rows, sure } = inTime(all.filter((x) => x.stage !== "todo"), (x) => x.at);
    const runs = rows.slice(-30);
    const stages = runs.map((x) => x.row.stage!);
    const whole = runs.length > 0 && lost === 0 && !hides(["runs"]) && !hides(["status", "conclusion", "error", "at"], RUN);
    const last = whole && sure ? runs.at(-1) : undefined;
    const off = r.on === false;
    return (
      <>
        <Head id={id} name={r.name} under={r.when} aside={r.on === undefined ? null : <Pill tone={off ? undefined : "good"}>{off ? "Off" : "On"}</Pill>} />
        {r.does ? <p>{r.does}</p> : null}
        {last?.row.stage === "failed" ? <Alert>The last run failed.</Alert> : null}
        {whole ? (
          <div className="prg-a-runs">
            {sure ? (
              <span aria-hidden="true">
                {stages.map((x, i) => (
                  <i key={i} data-stage={x} style={vars({ "--prg-i": i })} />
                ))}
              </span>
            ) : null}
            <Quiet>{runs.length === 1 ? `One run: ${tally(stages)}` : `${sure ? "Last " : ""}${runs.length} runs: ${tally(stages)}`}</Quiet>
          </div>
        ) : null}
        {whole && !sure ? <p className="prg-x-note">Which run was the last is not certain from these times.</p> : null}
        <Dropped count={lost} what="run" />
        <Facts of={[["Last run", last && when(last.row.at).text], ["Next run", off ? "None while it is off" : r.next && when(r.next).text], ["Time zone", r.timezone]]} />
      </>
    );
  },
);

const levelOf = (v = "") => (/^(critical|error|high|urgent|severe|fatal|emergency|alert|blocker|crit|p[01]|sev[01]|s[01])$/.test(plainly(v)) ? "bad" : /^(warn|warning|medium|p2|sev2|s2)$/.test(plainly(v)) ? "warn" : undefined);
const SHOWN = 8;

const EventFeed = many(
  "EventFeed",
  "What happened, newest first and by day. The same thing several times in a row is told once, with how often.",
  { event: text(["message", "what", "title", "summary"], true), at: text(["time", "timestamp", "when", "createdAt", "date"], true), source: text(["service", "from", "by"]), level: text(["severity", "priority"]), detail: text(["note", "body"]) },
  (rows, { title, id }) => {
    const { rows: old, sure, known } = inTime(rows, (r) => r.at);
    const order = known ? [...old].reverse() : old;
    const told: { readonly r: (typeof rows)[number]; readonly at: string; readonly day: string; first: string; times: number }[] = [];
    for (const { row: r, at } of order) {
      const [last, day] = [told.at(-1), when(at).date ?? ""];
      if (last?.day === day && (["event", "source", "detail", "level"] as const).every((k) => last.r[k] === r[k])) Object.assign(last, { first: at!, times: last.times + 1 });
      else told.push({ r, at: at!, day, first: at!, times: 1 });
    }
    const draw = (some: typeof told) =>
      some.reduce<(typeof told)[]>((days, x) => (days.at(-1)?.[0]!.day === x.day ? days.at(-1)!.push(x) : days.push([x]), days), []).map((of, d) => (
        <div key={d}>
          {of[0]!.day ? <h4>{of[0]!.day}</h4> : null}
          <ol className="prg-a-feed">
            {of.map((x, i) => (
              <li key={i} data-level={levelOf(x.r.level)}>
                <small>{x.day ? when(x.at).clock : x.at}</small>
                <div>
                  <bdi>{x.r.event}</bdi>
                  {x.times > 1 ? <small>{`${x.times} times, ${known ? `first at ${when(x.first).clock ?? when(x.first).text}` : "one after another"}`}</small> : null}
                  <small>{listed(x.r.level && capital(words(x.r.level)), x.r.source, x.r.detail)}</small>
                </div>
              </li>
            ))}
          </ol>
        </div>
      ));
    return (
      <>
        <Head id={id} name={title ?? "What happened"} under={plural(rows.length, "event")} />
        {sure ? null : <p className="prg-x-note">{known ? "Not every time here says its zone, so the order may be off." : "Not every time here could be read, so these stay in the order they came in."}</p>}
        {draw(told.slice(0, SHOWN))}
        {told.length > SHOWN ? (
          <More says={listed(`${told.length - SHOWN} ${known ? "earlier" : "more"}`, told.slice(SHOWN).some((x) => levelOf(x.r.level) === "bad") && "some serious")}>{draw(told.slice(SHOWN))}</More>
        ) : null}
      </>
    );
  },
);

const Insight = one(
  "Insight",
  'Something an agent noticed without being asked, what it rests on, and what it suggests. evidence: a list of texts. onAccept and onDismiss name the same action, with exactly these payloads: {"id": DATA, "answer": "accept"} and {"id": DATA, "answer": "dismiss"}, where DATA is the id of this very record.',
  { insight: text(["noticed", "observation", "headline"], true), id: text(["insightId"]), about: text(["topic", "subject"]), why: text(["because", "reason", "rationale"]), evidence: lines(["signals", "basedOn"]), suggestion: text(["recommendation", "suggestedAction", "nextStep"]), seen: text(["noticedAt", "createdAt", "at"]), status: text(["state", "decision"]) },
  (r, { id, act, hides, within, raw, kept }) => {
    const part = within(["why", "evidence"]);
    const over = r.status !== undefined && !isOpen(r.status) && !/^(active|seen|shown)$/.test(plainly(r.status));
    const lost = linesOf(r.evidence).length < (r.evidence?.length ?? 0) || unread(r, "why", "evidence", "suggestion", "status");
    return (
    <>
      <Head id={id} over={listed(r.about, r.seen && when(r.seen).text)} name={r.insight} aside={over ? <Pill>{capital(words(r.status!))}</Pill> : null} />
      {r.why ? <p>{r.why}</p> : null}
      <Lines name="Based on" of={r.evidence} />
      {part ? <p className="prg-x-note">Part of what this rests on is withheld.</p> : unread(r, "why", "evidence") ? <p className="prg-x-note">Part of what this rests on could not be read.</p> : !r.why && linesOf(r.evidence).length === 0 ? <p className="prg-x-note">It does not say what this rests on.</p> : null}
      {r.suggestion ? (
        <div className="prg-a-suggests">
          <small>Suggestion</small>
          <bdi>{r.suggestion}</bdi>
        </div>
      ) : null}
      {over || part || lost || within(["insight", "suggestion", "status"]) || hides([]) ? null : <Answers id={r.id} about={raw} kept={kept} choices={[...(r.suggestion ? [{ act: act("onAccept"), label: "Do this", answer: "accept", sent: "Your answer was sent", primary: true }] : []), { act: act("onDismiss"), label: "Not now", answer: "dismiss", sent: "Your answer was sent" }]} />}
    </>
    );
  },
  "interactive",
  ["onAccept", "onDismiss"],
);

export const automationPack = pack("Automations", "Work that repeats, what happened, and what was noticed.", { Automation, EventFeed, Insight });
