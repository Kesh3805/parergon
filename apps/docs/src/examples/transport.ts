import type { EngineStore } from "@parergon/react";

/** Reads one JSON event per line from your server and hands each to the store. */
export async function follow(url: string, store: EngineStore, signal: AbortSignal) {
  const response = await fetch(url, { signal });
  if (!response.ok || !response.body) throw new Error(`The answer could not be loaded (${response.status}).`);
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = "";
  for (;;) {
    const { done, value } = await reader.read();
    const lines = (rest + (value ?? "")).split("\n");
    rest = done ? "" : lines.pop()!;
    // dispatch() takes anything: what is not a valid event is refused and reported.
    store.dispatch(lines.filter(Boolean).map((line): unknown => parse(line)));
    if (done) return;
  }
}

function parse(line: string): unknown {
  try {
    return JSON.parse(line);
  } catch {
    return undefined;
  }
}
