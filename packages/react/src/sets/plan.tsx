"use client";
/** Time, and things to do: a day, a plan, a message to send, a question to ask next, cards to learn from. */
import { useEffect, useRef, useState } from "react";
import { UNAVAILABLE } from "../actions.js";
import { formatCell, formatDate, formatPoint, rowsOf, stateOf, STATE_LABEL } from "../catalog/format.js";
import { ActionFeedback, busy } from "../catalog/action-feedback.js";
import { actionRef, s } from "../catalog/schema.js";
import { words } from "../statement.js";
import type { Catalog } from "../types.js";
import { LeftOut, None, Panel, plural, sizeOf, Tag, vars, type P } from "./shared.js";

const rows = s.array(s.any()).optional();
const given = (v: unknown) => v !== undefined && v !== null && v !== "";

/* Schedule ------------------------------------------------------------------------------------- */

const lasting = (minutes: number) => [minutes >= 60 ? `${Math.floor(minutes / 60)} h` : "", minutes % 60 || minutes === 0 ? `${minutes % 60} min` : ""].filter(Boolean).join(" ");

/** "09:30" or "2026-06-03T09:30", as written: no time zone is guessed. */
function clock(value: unknown): { readonly day: string; readonly minute: number; readonly text: string } | undefined {
  const [, day = "", h, m] = typeof value === "string" ? (/^(?:(\d{4}-\d\d-\d\d)T)?([01]\d|2[0-4]):([0-5]\d)/.exec(value) ?? []) : [];
  return h === undefined ? undefined : { day, minute: Number(h) * 60 + Number(m), text: `${h}:${m}` };
}

function Schedule({ props, node, idPrefix }: P<{ title: string; data: unknown; name: string; start: string; end: string; detail?: string }>) {
  const events = rowsOf(props.data)
    .flatMap((r) => {
      const [from, to] = [clock(r[props.start]), clock(r[props.end])];
      return from && to && from.day === to.day && to.minute >= from.minute ? [{ name: formatPoint(r[props.name]), detail: props.detail ? r[props.detail] : undefined, from, to }] : [];
    })
    .sort((a, b) => a.from.day.localeCompare(b.from.day) || a.from.minute - b.from.minute || a.to.minute - b.to.minute);
  const days = [...new Set(events.map((e) => e.from.day))];
  return (
    <Panel kind="schedule" title={props.title} idPrefix={idPrefix}>
      {events.length === 0 ? <None node={node} text="Nothing planned" /> : null}
      {days.map((day) => {
        let until = -1;
        return (
          <div key={day}>
            {day ? <h4>{formatDate(day)}</h4> : null}
            <ol>
              {events
                .filter((e) => e.from.day === day)
                .map((e, i) => {
                  const free = until < 0 ? 0 : e.from.minute - until;
                  const long = e.to.minute - e.from.minute;
                  until = Math.max(until, e.to.minute);
                  return (
                    <li key={i} style={vars({ "--prg-long": Math.min(Math.max(long, 30), 150), "--prg-i": i })}>
                      {free > 0 ? <span className="prg-schedule-free"><bdi>{lasting(free)} free</bdi></span> : null}
                      <span className="prg-schedule-time">
                        <span>{e.from.text}</span>
                        <span className="prg-sr"> to </span>
                        <span>{e.to.text}</span>
                      </span>
                      <span className="prg-schedule-block" data-over={free < 0 || undefined}>
                        <strong>{e.name}</strong>
                        {given(e.detail) ? <span>{formatCell(e.detail)}</span> : null}
                        <span>
                          <bdi>{lasting(long)}</bdi>
                          {free < 0 ? <em>Overlaps</em> : null}
                        </span>
                      </span>
                    </li>
                  );
                })}
            </ol>
          </div>
        );
      })}
      <LeftOut count={sizeOf(props.data) - events.length} what="has no start and end on one day" />
    </Panel>
  );
}

/* Roadmap -------------------------------------------------------------------------------------- */

const DAY = 86_400_000;
const dayOf = (v: unknown) => (typeof v === "string" && v.length === 10 && formatDate(v) ? Date.parse(v) : undefined);

/** From one day to another, with the first year only when it is not the second. */
const spell = (from: string, to: string) => (from === to ? formatDate(to) : `${formatDate(from, from.slice(0, 4) !== to.slice(0, 4))} to ${formatDate(to)}`);

function Roadmap({ props, node, idPrefix }: P<{ title: string; data: unknown; name: string; start: string; end: string; detail?: string }>) {
  const spans = rowsOf(props.data).flatMap((r) => {
    const [from, to] = [dayOf(r[props.start]), dayOf(r[props.end])];
    if (from === undefined || to === undefined || to < from) return [];
    return [{ name: formatPoint(r[props.name]), detail: props.detail ? r[props.detail] : undefined, from, to, dates: spell(r[props.start] as string, r[props.end] as string) }];
  });
  const leftOut = <LeftOut count={sizeOf(props.data) - spans.length} what="has no start and end date" />;
  if (spans.length === 0) {
    return (
      <Panel kind="roadmap" title={props.title} idPrefix={idPrefix}>
        <None node={node} text="Nothing planned" />
        {leftOut}
      </Panel>
    );
  }
  const low = Math.min(...spans.map((x) => x.from));
  const high = Math.max(...spans.map((x) => x.to)) + DAY; // The last day is part of the plan.
  const at = (t: number) => (t - low) / (high - low);
  const first = new Date(low);
  const months = Math.ceil((high - low) / (28 * DAY));
  // A month with its year takes twice the room.
  const every = Math.ceil(months / (months > 12 ? 4 : 7));
  const ticks = Array.from({ length: Math.ceil(months / every) }, (_, i) => Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1 + i * every, 1)).filter((t) => t < high);
  if (at(ticks[0] ?? high) > 0.12) ticks.unshift(low); // The month it starts in, when its name has room.
  return (
    <Panel kind="roadmap" title={props.title} idPrefix={idPrefix}>
      <div className="prg-roadmap-field">
        <div className="prg-roadmap-ticks" aria-hidden="true">
          {ticks.map((t) => (
            <span key={t} data-late={at(t) > (months > 12 ? 0.76 : 0.88) || undefined} style={vars({ "--prg-a": at(t) })}>
              {formatDate(new Date(t).toISOString().slice(0, 7), months > 12)}
            </span>
          ))}
        </div>
        <ol>
          {spans.map((x, i) => (
            <li key={`${i} ${x.name}`}>
              <span className="prg-roadmap-text">
                <strong>{x.name}</strong>
                <span>
                  {x.dates}
                  {given(x.detail) ? `. ${formatCell(x.detail)}` : ""}
                </span>
              </span>
              <span className="prg-roadmap-track" aria-hidden="true" style={vars({ "--prg-a": at(x.from), "--prg-b": at(x.to + DAY), "--prg-i": i })}>
                <i />
              </span>
            </li>
          ))}
        </ol>
      </div>
      {leftOut}
    </Panel>
  );
}

/* Draft ---------------------------------------------------------------------------------------- */

function Draft({ props, node, state, action, idPrefix }: P<{ title: string; text: string; values?: Record<string, unknown>; stateKey: string; onSend?: unknown; sendLabel?: string }>) {
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState(false);
  const send = useRef<HTMLButtonElement>(null);
  const a = action("onSend");
  const parts = props.text.split(/\{(\w+)\}/);
  const known = (name: string) => {
    const v = props.values?.[name];
    return typeof v === "string" || typeof v === "number" ? formatCell(v) : "";
  };
  const value = (name: string) => typed[name] ?? known(name);
  const left = [...new Set(parts.filter((_, i) => i % 2 === 1))].filter((name) => value(name).trim() === "");
  const whole = parts.map((part, i) => (i % 2 ? value(part) : part)).join("");
  // Your app's action reads the message from state, as it reads any other control.
  const next = left.length === 0 ? whole : null;
  const shared = state.get(props.stateKey);
  useEffect(() => {
    if (shared !== next) state.set(props.stateKey, next);
  }, [shared, next, props.stateKey]);
  const copy = () =>
    void navigator.clipboard?.writeText(whole).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      },
      () => {},
    );
  const blocked = next === null || shared !== next || busy(a.state) || a.state === UNAVAILABLE;
  return (
    <Panel kind="draft" title={props.title} idPrefix={idPrefix}>
      <p className="prg-draft-text">
        {parts.map((part, i) => {
          if (i % 2 === 0) return part;
          const from = stateOf(node, `/values/${part}`);
          return (
            <input
              key={i}
              value={value(part)}
              aria-label={words(part)}
              placeholder={from === "loading" || from === "suppressed" ? STATE_LABEL[from] : words(part)}
              size={Math.max(value(part).length, words(part).length, 3)}
              data-yours={(part in typed && typed[part] !== known(part)) || undefined}
              onChange={(e) => setTyped((old) => ({ ...old, [part]: e.target.value }))}
            />
          );
        })}
      </p>
      <div className="prg-draft-foot">
        <span role="status">
          <bdi>{left.length === 0 ? "" : `${plural(left.length, "blank")} left: ${left.map(words).join(", ")}`}</bdi>
        </span>
        <button type="button" className="prg-button" data-variant="secondary" onClick={copy}>
          {copied ? "Copied" : "Copy"}
        </button>
        {props.onSend ? (
          <span className="prg-action">
            <button ref={send} type="button" className="prg-button" data-variant="primary" aria-disabled={blocked || undefined} onClick={() => !blocked && a.run()}>
              {props.sendLabel ?? "Send"}
            </button>
            <ActionFeedback action={a} trigger={send} />
          </span>
        ) : null}
      </div>
    </Panel>
  );
}

/* Ask ------------------------------------------------------------------------------------------ */

function Ask({ props, node, state, action, idPrefix }: P<{ title: string; questions?: readonly unknown[]; stateKey: string; onAsk: unknown }>) {
  const [asked, setAsked] = useState<string>();
  const trigger = useRef<HTMLButtonElement>(null);
  const a = action("onAsk");
  const questions = [...new Set((props.questions ?? []).filter((q): q is string => typeof q === "string" && q !== ""))];
  const blocked = busy(a.state) || a.state === UNAVAILABLE;
  // The action reads the question from state, so it is sent once state holds it.
  const held = state.get(props.stateKey);
  useEffect(() => {
    if (asked === undefined || held !== asked) return;
    setAsked(undefined);
    a.run();
  }, [asked, held]);
  return (
    <Panel kind="ask" title={props.title} idPrefix={idPrefix}>
      {questions.length === 0 ? <None node={node} pointer="/questions" text="No questions" /> : null}
      <ul>
        {questions.map((q) => (
          <li key={q}>
            <button
              type="button"
              aria-disabled={blocked || undefined}
              onClick={(e) => {
                if (blocked) return;
                trigger.current = e.currentTarget;
                setAsked(q);
                state.set(props.stateKey, q);
              }}
            >
              {q}
            </button>
          </li>
        ))}
      </ul>
      <ActionFeedback action={a} trigger={trigger} />
    </Panel>
  );
}

/* Flashcards ----------------------------------------------------------------------------------- */

function Flashcards({ props, node, idPrefix }: P<{ title: string; cards?: readonly unknown[] }>) {
  const cards = rowsOf(props.cards).flatMap((c) => (typeof c["front"] === "string" && typeof c["back"] === "string" ? [{ front: c["front"], back: c["back"] }] : []));
  /** Which cards are still to be known, in the order they come up. */
  const [queue, setQueue] = useState<readonly number[]>();
  const [turned, setTurned] = useState(false);
  const card = useRef<HTMLButtonElement>(null);
  const left = (queue ?? cards.map((_, i) => i)).filter((i) => i < cards.length);
  const now = cards[left[0] ?? -1];
  const next = (again: boolean) => {
    setQueue(again ? [...left.slice(1), left[0]!] : left.slice(1));
    setTurned(false);
    card.current?.focus();
  };
  if (cards.length === 0) {
    return (
      <Panel kind="flash" title={props.title} idPrefix={idPrefix}>
        <None node={node} pointer="/cards" text="No cards" />
      </Panel>
    );
  }
  const known = cards.length - left.length;
  return (
    <Panel kind="flash" title={props.title} idPrefix={idPrefix} aside={<Tag>{`${known} of ${cards.length} known`}</Tag>}>
      <div className="prg-flash-known" aria-hidden="true">
        <i style={vars({ "--prg-share": known / cards.length })} />
      </div>
      <button
        ref={card}
        type="button"
        className="prg-flash-card"
        data-turned={turned || undefined}
        onClick={() => {
          if (now) setTurned(!turned);
          else setQueue(undefined);
        }}
      >
        {/* Keyed by the card: the next one is dealt, so its answer is never on the back of this one as it
            turns. Both sides take part in the layout, so it is as tall as the longer and never jumps. */}
        <span className="prg-flash-in" key={`${left[0] ?? ""} ${left.length}`}>
          <span className="prg-flash-side" aria-hidden={turned || undefined}>
            <span>{now ? now.front : "You know them all"}</span>
            <small>{now ? "Turn over" : "Start again"}</small>
          </span>
          {now ? (
            <span className="prg-flash-side" data-back="" aria-hidden={!turned || undefined}>
              <span>{now.back}</span>
            </span>
          ) : null}
        </span>
      </button>
      <div className="prg-flash-foot">
        <button type="button" className="prg-button" data-variant="secondary" disabled={!turned} onClick={() => next(true)}>
          Again
        </button>
        <button type="button" className="prg-button" data-variant="primary" disabled={!turned} onClick={() => next(false)}>
          Knew it
        </button>
      </div>
    </Panel>
  );
}

const title = { a11y: { nameProp: "title" } } as const;
const timed = { title: s.string(), data: rows, name: s.string(), start: s.string(), end: s.string(), detail: s.string().optional() };

export const planSet: Catalog = Object.freeze({
  Schedule: {
    definition: { type: "Schedule", role: "planning", description: "A day, or days, in order: each block as tall as it is long, with free time and overlaps worked out. start, end: fields of HH:MM or YYYY-MM-DDTHH:MM.", props: s.object(timed), bindable: ["data"], requiresBinding: ["data"], ...title },
    component: Schedule as never,
  },
  Roadmap: {
    definition: { type: "Roadmap", role: "planning", description: "Work that takes days or months, on one time scale. start, end: fields of YYYY-MM-DD dates.", props: s.object(timed), bindable: ["data"], requiresBinding: ["data"], ...title },
    component: Roadmap as never,
  },
  Draft: {
    definition: {
      type: "Draft",
      role: "interactive",
      description: "A message to finish and send. text holds {blanks}; values fills those the data knows; the reader types the rest. onSend gets the whole text from stateKey.",
      props: s.object({ title: s.string(), text: s.string(), values: s.any().optional(), stateKey: s.string(), onSend: actionRef().optional(), sendLabel: s.string().optional() }),
      bindable: ["values"],
      requiresBindings: ["values"],
      actionProps: ["onSend"],
      ...title,
    },
    component: Draft as never,
  },
  Ask: {
    definition: { type: "Ask", role: "interactive", description: "Questions the reader may ask next, as buttons. onAsk gets the one pressed from stateKey.", props: s.object({ title: s.string(), questions: s.array(s.any()).optional(), stateKey: s.string(), onAsk: actionRef() }), bindable: ["questions"], actionProps: ["onAsk"], ...title },
    component: Ask as never,
  },
  Flashcards: {
    definition: { type: "Flashcards", role: "interactive", description: "Cards to learn from: turn one over, then say whether you knew it. cards: {front, back}, written or from the data.", props: s.object({ title: s.string(), cards: s.array(s.any()).optional() }), bindable: ["cards"], ...title },
    component: Flashcards as never,
  },
} as Catalog);
