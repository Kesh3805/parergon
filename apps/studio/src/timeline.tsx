import { useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { useWidth } from "./canvas.js";
import type { Model } from "./model.js";
import { eventLabel, trackOf, type Track } from "./trace.js";

const TRACKS: readonly { id: Track; label: string }[] = [
  { id: "text", label: "Text" },
  { id: "surface", label: "Surface" },
  { id: "data", label: "Data" },
  { id: "life", label: "Lifecycle" },
];

/** The Seismograph: every event on four tracks, one playhead that drives the whole Studio. */
export function Seismograph({ model, playing, onPlay }: { model: Model; playing: boolean; onPlay: () => void }) {
  const { steps, position, setPosition } = model;
  const n = steps.length;
  const strip = useRef<HTMLDivElement>(null);
  const width = useWidth(strip);
  const slot = n > 0 ? width / n : 0;
  const [hover, setHover] = useState<number | undefined>();
  const [dragging, setDragging] = useState(false);
  const current = position > 0 ? steps[position - 1] : undefined;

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
        <button type="button" className="icon" onClick={() => setPosition(Math.max(0, position - 1))} disabled={position === 0} aria-label="Step back" title="Step back (←)">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 3v10M13 3 6 8l7 5z" /></svg>
        </button>
        <button type="button" className="icon play" onClick={onPlay} aria-label={playing ? "Pause" : position >= n ? "Replay from the start" : "Play"} title="Play / pause (Space)">
          {playing ? (
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3v10M11 3v10" /></svg>
          ) : (
            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3l8 5-8 5z" /></svg>
          )}
        </button>
        <button type="button" className="icon" onClick={() => setPosition(Math.min(n, position + 1))} disabled={position >= n} aria-label="Step forward" title="Step forward (→)">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M12 3v10M3 3l7 5-7 5z" /></svg>
        </button>
        <span className="seismo-count">
          <b>{position}</b>/{n}
        </span>
      </div>
      <div className="seismo-labels" aria-hidden="true">
        {TRACKS.map((t) => (
          <span key={t.id} data-track={t.id}>
            {t.label}
          </span>
        ))}
      </div>
      <div
        className={`seismo-strip${dragging ? " dragging" : ""}${playing ? " playing" : ""}`}
        ref={strip}
        role="slider"
        tabIndex={0}
        aria-label="Playhead"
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
          return (
            <span key={s.index} className={`mark${s.index >= position ? " future" : ""}`} data-track={track} style={{ left: s.index * slot + 1, width: Math.max(3, slot - 2), top: `calc(${row} * var(--track-h) + 5px)` }}>
              {s.refused ? <span className="notch" /> : null}
            </span>
          );
        })}
        {steps.filter((s) => s.refused).map((s) => (
          <span key={`r${s.index}`} className="refusal" style={{ left: s.index * slot + slot / 2 - 1 }} />
        ))}
        <span className="playhead" style={{ left: Math.max(1, Math.min(position * slot, width - 1)) }} />
        {hovered ? (
          <span className="seismo-tip" style={{ left: Math.min(Math.max(0, (hover ?? 0) * slot), Math.max(0, width - 260)) }} role="tooltip">
            <b>#{hovered.index + 1}</b> {hovered.event.type} <span>{eventLabel(hovered.event)}</span>
            {hovered.refused ? <em>Refused</em> : null}
          </span>
        ) : null}
      </div>
    </div>
  );
}
