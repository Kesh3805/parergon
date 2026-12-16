import { useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { useWidth } from "./overlay.js";
import type { Model } from "./model.js";
import { eventLabel, payloadOf, trackOf, type Track } from "./trace.js";

const TRACKS: readonly { id: Track; label: string; hint: string }[] = [
  { id: "text", label: "Text", hint: "text.delta: streamed prose" },
  { id: "surface", label: "Surface", hint: "surface.snapshot and surface.patch: UI specs" },
  { id: "data", label: "Data", hint: "data.patch: host data the UI binds to" },
  { id: "life", label: "Lifecycle", hint: "message.start, message.end and host action calls" },
];


export const SPEEDS = [0.25, 1, 4, "instant"] as const;
export type Speed = (typeof SPEEDS)[number];
const speedLabel = (s: Speed) => (s === "instant" ? "Instant" : `${s}×`);

/** Short names that fit inside a wide mark. */
const SHORT: Record<string, string> = {
  "text.delta": "text",
  "surface.snapshot": "snapshot",
  "surface.patch": "patch",
  "data.patch": "data",
  "message.start": "start",
  "message.end": "end",
};

/**
 * The event timeline for the answer in the devtools: every event on four tracks. Answers stream on
 * their own in the chat; dragging here travels back through what the engine did.
 */
export function Timeline({ model, live, speed, onSpeed }: { model: Model; live: boolean; speed: Speed; onSpeed: (s: Speed) => void }) {
  const playing = live;
  const { steps, position, setPosition } = model;
  const n = steps.length;
  const strip = useRef<HTMLDivElement>(null);
  const width = useWidth(strip);
  const slot = n > 0 ? width / n : 0;
  const [hover, setHover] = useState<number | undefined>();
  const [dragging, setDragging] = useState(false);
  const current = position > 0 ? steps[position - 1] : undefined;
  const refusals = steps.filter((s) => s.refused).length;

  const positionAt = (clientX: number) => {
    const el = strip.current;
    if (!el || n === 0) return 0;
    const x = clientX - el.getBoundingClientRect().left;
    return Math.max(0, Math.min(n, Math.round(x / slot)));
  };
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    setDragging(true);
    setPosition(positionAt(e.clientX));
    const move = (ev: PointerEvent) => setPosition(positionAt(ev.clientX));
    const up = () => {
      setDragging(false);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
  };
  const key = (e: KeyboardEvent) => {
    const next = e.key === "ArrowLeft" || e.key === "ArrowDown" ? position - 1 : e.key === "ArrowRight" || e.key === "ArrowUp" ? position + 1 : e.key === "Home" ? 0 : e.key === "End" ? n : undefined;
    if (next === undefined) return;
    e.preventDefault();
    e.stopPropagation();
    setPosition(Math.max(0, Math.min(n, next)));
  };
  const hovered = hover !== undefined ? steps[hover] : undefined;

  return (
    <div className="seismo">
      <div className="seismo-controls">
        <button type="button" className="icon" onClick={() => setPosition(Math.max(0, position - 1))} aria-disabled={position === 0} aria-label="Step back" title="Step back (←)">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3.5 5.5 8l4.5 4.5" /></svg>
        </button>
        <button type="button" className="icon" onClick={() => setPosition(Math.min(n, position + 1))} aria-disabled={position >= n} aria-label="Step forward" title="Step forward (→)">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 3.5 10.5 8 6 12.5" /></svg>
        </button>
        <span className="seismo-count" role={live ? undefined : "status"}>
          Event <b>{position}</b> of {n}
        </span>
        {refusals > 0 ? (
          <span className="seismo-refusals" title="Jump between refusals with N and P">
            {refusals} {refusals === 1 ? "refusal" : "refusals"}
          </span>
        ) : null}
        <span className="spacer" />
        {live ? (
          <span className="live-tag">
            <span className="dot" aria-hidden="true" />
            Streaming
          </span>
        ) : position < n ? (
          <button type="button" onClick={(e) => {
            setPosition(n);
            e.currentTarget.closest(".seismo")?.querySelector<HTMLElement>("[role=slider]")?.focus({ preventScroll: true });
          }} title="Show the finished answer (End)">
            Jump to end
          </button>
        ) : null}
        <div className="seg speed" role="group" aria-label="Answer streaming speed">
          {SPEEDS.map((s) => (
            <button key={s} type="button" aria-pressed={speed === s} onClick={() => onSpeed(s)} title={`Stream answers at ${speedLabel(s).toLowerCase()} (S cycles)`}>
              {speedLabel(s)}
            </button>
          ))}
        </div>
      </div>
      <div className="seismo-body">
        <div className="seismo-labels">
          {TRACKS.map((t) => (
            <span key={t.id} data-track={t.id} title={t.hint}>
              <i aria-hidden="true" />
              {t.label}
            </span>
          ))}
        </div>
        <div
          className={`seismo-strip${dragging ? " dragging" : ""}${playing ? " playing" : ""}`}
          ref={strip}
          role="slider"
          tabIndex={0}
          aria-label="Event timeline"
          aria-valuemin={0}
          aria-valuemax={n}
          aria-valuenow={position}
          aria-valuetext={current ? `After event ${position} of ${n}: ${current.event.type}${current.refused ? ", refused" : ""}` : `Before the first of ${n} events`}
          onPointerDown={down}
          onKeyDown={key}
          onPointerMove={(e) => {
            const el = strip.current;
            if (!el || n === 0) return;
            const i = Math.floor((e.clientX - el.getBoundingClientRect().left) / slot);
            setHover(i >= 0 && i < n ? i : undefined);
          }}
          onPointerLeave={() => setHover(undefined)}
        >
          {TRACKS.map((t) => (
            <div key={t.id} className="seismo-track" data-track={t.id} />
          ))}
          {steps.map((s) => {
            const track = trackOf(s.event);
            const row = TRACKS.findIndex((t) => t.id === track);
            const w = Math.max(3, slot - 2);
            return (
              <span key={s.index} className={`mark${s.index >= position ? " future" : ""}${s.refused ? " refused" : ""}`} data-track={track} style={{ left: s.index * slot + 1, width: w, top: `calc(${row} * var(--track-h) + 6px)` }}>
                {w >= 52 ? <span className="mark-text">{s.refused ? "refused" : SHORT[s.event.type]}</span> : null}
                {w >= 8 ? (
                  <span className="mark-chars" aria-hidden="true">
                    {payloadOf(s.event).slice(0, Math.floor((w - 4) / 5.75))}
                  </span>
                ) : null}
              </span>
            );
          })}
          {steps
            .filter((s) => s.refused)
            .map((s) => (
              <span key={`r${s.index}`} className="refusal" style={{ left: s.index * slot + slot / 2 - 1 }} />
            ))}
          {model.actions.map((a) => (
            <span key={`a${a.id}`} className="action-mark" style={{ left: Math.max(4, Math.min(width - 4, a.at * slot)) }} title={`${a.action} called at event ${a.at}`} />
          ))}
          <span className="playhead" style={{ left: Math.max(1, Math.min(position * slot, width - 1)) }} />
          {hovered ? (
            <span className="seismo-tip" style={{ left: Math.min(Math.max(0, (hover ?? 0) * slot), Math.max(0, width - 280)) }} role="tooltip">
              <b>#{hovered.index + 1}</b> {hovered.event.type} <span>{eventLabel(hovered.event)}</span>
              {hovered.refused ? <em>Refused</em> : null}
            </span>
          ) : null}
        </div>
      </div>
      <p className="seismo-caption" data-refused={current?.refused || undefined}>
        {current ? (
          <>
            <span className="cap-n">#{position}</span>
            <code>{current.event.type}</code>
            <span className="cap-label">{eventLabel(current.event)}</span>
            {current.refused ? <span className="cap-flag">Refused: {current.diagnostics.find((d) => d.severity === "error")?.message}</span> : null}
          </>
        ) : (
          <span className="quiet">
            Before the first event. Drag along the tracks or press <kbd>→</kbd> to step through the answer.
          </span>
        )}
      </p>
    </div>
  );
}
