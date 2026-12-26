"use client";
/**
 * An answer that can be changed where it stands: what narrowed it can be taken away, and one can go on from it. Neither
 * asks a model. The look is in `@parergon/react/ask.css`, after `styles.css`. A server takes `createDesk` from
 * `@parergon/react/ask/server`: from here, Next.js would only let the browser call it.
 */
import { answerIn, cameToNothing, keepAsk, keyOf, openAnswer, resultOf, type Ask, type Choice, type DeskAnswer, type LoadAnswer, type OpenAnswer, type Part, type Step, type TalkOptions, type Turn } from "@parergon/core/ask";
import { useEffect, useMemo, useRef, useState } from "react";
import { ParergonMessage } from "../message.js";
import { useParergon } from "../provider.js";

export interface AskAnswerProps {
  /** What the desk's tool gave back, or a turn of a talk. */
  readonly answer: DeskAnswer | Turn;
  /** The tool result it was worked out from: `resultOf(messages, answer.source)`. */
  readonly data?: unknown;
  /**
   * For an answer worked out in a database: sends the question and the new ask to your server, which gives back what
   * `source.answer` gave it. Without it such an answer has no buttons.
   */
  readonly load?: LoadAnswer;
  /** As the desk was given them. */
  readonly options?: Omit<TalkOptions, "say" | "tries">;
  /** Called with the ask that is shown now, so a chat can keep it for the next question. */
  readonly onChange?: (ask: Ask) => void;
  readonly className?: string;
}

export function AskAnswer({ answer, data, load, options, onChange, className }: AskAnswerProps) {
  const { theme, brandStyle, brandName, motion } = useParergon();
  const latest = useRef(load);
  useEffect(() => { latest.current = load; });
  // By what it says: a chat makes its messages anew with each word that arrives, and what was changed here must stay.
  const first = useMemo(() => openAnswer(answer, data, options, load && ((q, ask) => latest.current!(q, ask))), [keyOf(answer), JSON.stringify(options), data === undefined, !load]);
  const [now, setNow] = useState<{ readonly of: OpenAnswer | undefined; readonly at: OpenAnswer | undefined; readonly pressed?: true; readonly wait?: "waiting" | "failed" }>({ of: first, at: first });
  // Another answer in its place starts from itself.
  const at = now.of === first ? now.at : first;
  const pressed = now.of === first && now.pressed;
  const ref = useRef<HTMLDivElement>(null);
  /** Counts presses, so that a slow answer does not take the place of a newer one. */
  const asked = useRef(0);
  useEffect(() => {
    const to = first?.later;
    if (!first || !to) return;
    const mine = ++asked.current;
    void Promise.resolve(first.go(to)).then((n) => { if (mine === asked.current) setNow({ of: first, at: n }); }, () => {});
    return () => void asked.current++;
  }, [first]);
  // What was pressed stood under the answer, and a tall one starts out of sight.
  useEffect(() => {
    if (pressed) ref.current?.querySelector(".prg-markdown")?.scrollIntoView?.({ block: "nearest" });
  }, [at, pressed]);
  const id = "message" in answer ? answer.message.id : "answer";
  // The same message in the same place, so a chart moves from one answer to the next.
  const message = useMemo(() => (at ? { ...at.turn.message, id } : undefined), [at, id]);
  if (!at || !message) return null;
  const { turn, back } = at;
  const wait = now.of === first ? now.wait : undefined;
  const show = (next: OpenAnswer) => {
    asked.current++;
    setNow({ of: first, at: next, pressed: true });
    // The button pressed may be gone. A list that was chosen from stays, and so does the keyboard.
    if (!(document.activeElement instanceof HTMLSelectElement && ref.current?.contains(document.activeElement))) ref.current?.focus({ preventScroll: true });
    if (next.turn.ok) onChange?.(next.turn.ask);
  };
  const go = (to: Part | Step) => {
    const next = at.go(to);
    if (!(next instanceof Promise)) return show(next);
    // The last press is the one that counts.
    const mine = ++asked.current;
    const still = (wait: "waiting" | "failed") => setNow((n) => (n.of === first ? { ...n, wait } : { of: first, at, wait }));
    still("waiting");
    next.then((n) => { if (mine === asked.current) show(n); }, () => { if (mine === asked.current) still("failed"); });
  };
  const words = message.parts[0];
  return (
    <div className={className ? `prg-message prg-ask ${className}` : "prg-message prg-ask"} data-parergon-theme={theme} data-parergon-brand={brandName} data-prg-motion={motion} style={brandStyle} ref={ref} tabIndex={-1} aria-busy={wait === "waiting" || undefined} role="group" aria-label={turn.question || "Answer"}>
      {turn.ok && (turn.parts.length || turn.choices?.length) ? (
        <div className="prg-ask-parts" role="group" aria-label="How it was read">
          {turn.choices?.map((c) => <Choose key={c.part} choice={c} go={go} />)}
          {turn.parts.map((p, i) => (
            <button key={`${i} ${p.text}`} type="button" className="prg-ask-part" aria-label={`Take away: ${p.text}`} onClick={() => go(p)}>
              {p.text}
              <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" /></svg>
            </button>
          ))}
        </div>
      ) : null}
      <ParergonMessage message={message} mode="planned" />
      {back || turn.next?.length ? (
        <div className="prg-ask-next" role="group" aria-label={turn.ok || !turn.next?.some((s) => s.reading) ? "Go on" : "Which is meant"}>
          {back ? (
            <button type="button" className="prg-ask-back" onClick={() => show(back)}>
              <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M7.5 2.5L4 6l3.5 3.5" /></svg>
              Back
            </button>
          ) : null}
          {(turn.next ?? []).map((s) => (
            <button key={s.text} type="button" className="prg-ask-step" onClick={() => go(s)}>{s.text}</button>
          ))}
        </div>
      ) : null}
      {wait === "failed" ? <p className="prg-ask-failed" role="alert">That could not be looked up. Try again.</p> : null}
      <p className="prg-sr" role="status">{wait === "waiting" ? "Looking it up" : pressed && words?.type === "text" ? words.text : ""}</p>
    </div>
  );
}

/** What `useChat()` gives back, as far as this needs it. */
export interface AskChat<M extends { readonly parts: readonly unknown[] }> {
  readonly messages: readonly M[];
  readonly setMessages: (change: (all: M[]) => M[]) => void;
  readonly status?: string;
}
export interface AskPartProps<M extends { readonly parts: readonly unknown[] }> extends Pick<AskAnswerProps, "load" | "options" | "className"> {
  /** A part of a message. Any that is not an answer draws nothing. */
  readonly part: M["parts"][number];
  /** What `useChat()` gave back. */
  readonly chat: AskChat<M>;
}
/** An answer in a chat: finds the rows it stands on, and keeps what it is changed to for the next question. */
export function AskPart<M extends { readonly parts: readonly unknown[] }>({ part, chat, ...rest }: AskPartProps<M>) {
  const answer = answerIn(part);
  if (!answer) return null;
  if ("problems" in answer) return cameToNothing(chat.messages, part, chat.status) ? <p className="prg-ask-none" role="status">No answer came of that. Try asking it another way.</p> : null;
  return <AskAnswer {...rest} answer={answer} data={"source" in answer ? resultOf(chat.messages, answer.source) : undefined} onChange={(ask) => chat.setMessages((all) => keepAsk(all, part, ask))} />;
}

/** The browser's own list, laid over the words, so that a phone, a keyboard and a screen reader have what they are used to. */
const Choose = ({ choice: { label, options, now }, go }: { readonly choice: Choice; readonly go: (to: Step) => void }) => (
  <span className="prg-ask-choice">
    <span aria-hidden="true">{options[now]!.text}</span>
    <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.75L6 7.75l3-3" /></svg>
    <select aria-label={label} value={now} onChange={(e) => go(options[Number(e.currentTarget.value)]!)}>
      {options.map((o, i) => <option key={o.text} value={i}>{o.text}</option>)}
    </select>
  </span>
);

export * from "@parergon/core/ask";
