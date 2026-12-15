/** Replays a recorded answer through a real engine store, event by event, the way a transport would. */
import type { JsonValue, NormalizedMessageInput, StreamEvent } from "@parergon/core";
import type { EngineStore } from "@parergon/react";
import type { Answer } from "./conversations";

/** A few words per delta, ending on whitespace, like a model's token stream. */
function chunks(text: string): string[] {
  const out: string[] = [];
  let cur = "";
  for (const w of text.match(/\S+\s*|\s+/g) ?? [text]) {
    cur += w;
    if (cur.length >= 10 || w.includes("\n")) [out[out.length], cur] = [cur, ""];
  }
  if (cur) out.push(cur);
  return out;
}

export function eventsOf(answer: Answer, messageId: string): StreamEvent[] {
  const input: NormalizedMessageInput = answer.message;
  const env = (seq: number) => ({ v: 1 as const, messageId, streamId: "showcase", seq });
  let seq = 0;
  const events: StreamEvent[] = [];
  const data = (answer.data ?? input.data) as JsonValue | undefined;
  events.push({ ...env(seq++), type: "message.start", ...(data === undefined ? {} : { data }) } as StreamEvent);
  for (const part of input.parts) {
    if (part.type === "text") for (const delta of chunks(part.text)) events.push({ ...env(seq++), type: "text.delta", partId: part.id, delta });
    else if (part.type === "surface") events.push({ ...env(seq++), type: "surface.snapshot", surface: part.surface });
  }
  events.push({ ...env(seq++), type: "message.end" } as StreamEvent);
  return events;
}

const pause = (e: StreamEvent) => (e.type === "text.delta" ? 28 : e.type === "message.start" ? 450 : 360);

/** Plays events into the store; returns a cancel function. Reduced motion delivers at once. */
export function play(store: EngineStore, events: readonly StreamEvent[], instant: boolean): () => void {
  if (instant) {
    store.dispatch(events);
    return () => {};
  }
  let i = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const next = () => {
    const e = events[i++];
    if (!e) return;
    store.dispatch([e]);
    if (i < events.length) timer = setTimeout(next, pause(events[i]!));
  };
  timer = setTimeout(next, pause(events[0]!));
  return () => clearTimeout(timer);
}
