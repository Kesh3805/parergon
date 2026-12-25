"use client";
/**
 * An answer that can be changed where it stands: what narrowed it can be taken away, and one can go on from it. Neither
 * asks a model. The look is in `@parergon/react/ask.css`, after `styles.css`.
 */
import { keyOf, openAnswer, type Ask, type DeskAnswer, type OpenAnswer, type Part, type Step, type TalkOptions, type Turn } from "@parergon/core/ask";
import { useMemo, useRef, useState } from "react";
import { ParergonMessage } from "../message.js";
import { useParergon } from "../provider.js";

export interface AskAnswerProps {
  /** What the desk's tool gave back, or a turn of a talk. */
  readonly answer: DeskAnswer | Turn;
  /** The tool result it was worked out from: `resultOf(messages, answer.source)`. */
  readonly data: unknown;
  /** As the desk was given them. */
  readonly options?: Omit<TalkOptions, "say" | "tries">;
  /** Called with the ask that is shown now, so a chat can keep it for the next question. */
  readonly onChange?: (ask: Ask) => void;
  readonly className?: string;
}

export function AskAnswer({ answer, data, options, onChange, className }: AskAnswerProps) {
  const { theme, brandStyle, brandName, motion } = useParergon();
  // By what it says: a chat makes its messages anew with each word that arrives, and what was changed here must stay.
  const first = useMemo(() => openAnswer(answer, data, options), [keyOf(answer), JSON.stringify(options)]);
  const [now, setNow] = useState<{ readonly of: OpenAnswer | undefined; readonly at: OpenAnswer | undefined }>({ of: first, at: first });
  // Another answer in its place starts from itself.
  const at = now.of === first ? now.at : first;
  const ref = useRef<HTMLDivElement>(null);
  const id = "message" in answer ? answer.message.id : "answer";
  // The same message in the same place, so a chart moves from one answer to the next.
  const message = useMemo(() => (at ? { ...at.turn.message, id } : undefined), [at, id]);
  if (!at || !message) return null;
  const { turn, back } = at;
  const show = (next: OpenAnswer) => {
    setNow({ of: first, at: next });
    ref.current?.focus({ preventScroll: true }); // The button pressed may be gone.
    if (next.turn.ok) onChange?.(next.turn.ask);
  };
  const go = (to: Part | Step) => show(at.go(to));
  const words = message.parts[0];
  return (
    <div className={className ? `prg-message prg-ask ${className}` : "prg-message prg-ask"} data-parergon-theme={theme} data-parergon-brand={brandName} data-prg-motion={motion} style={brandStyle} ref={ref} tabIndex={-1} role="group" aria-label={turn.question || "Answer"}>
      {turn.ok && turn.parts.length ? (
        <div className="prg-ask-parts" role="group" aria-label="How it was read">
          {turn.parts.map((p, i) => (
            <button key={`${i} ${p.text}`} type="button" className="prg-ask-part" aria-label={`Take away: ${p.text}`} onClick={() => go(p)}>
              {p.text}
              <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6" /></svg>
            </button>
          ))}
        </div>
      ) : null}
      <ParergonMessage message={message} mode="planned" />
      {turn.ok && (turn.next.length || back) ? (
        <div className="prg-ask-next" role="group" aria-label="Go on">
          {back ? (
            <button type="button" className="prg-ask-back" onClick={() => show(back)}>
              <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M7.5 2.5L4 6l3.5 3.5" /></svg>
              Back
            </button>
          ) : null}
          {turn.next.map((s) => (
            <button key={s.text} type="button" className="prg-ask-step" onClick={() => go(s)}>{s.text}</button>
          ))}
        </div>
      ) : null}
      <p className="prg-sr" role="status">{back && words?.type === "text" ? words.text : ""}</p>
    </div>
  );
}

export * from "@parergon/core/ask";
