/** Answers from a model, where the site has one behind it. Everywhere else the Studio replays its recorded answers. */
import type { Surface } from "@parergon/core";
import { useSyncExternalStore } from "react";
import { EXAMPLES, type MessageExample } from "./examples.js";
import { LIVE_DATA } from "./live-data.js";

let live = false;
const listeners = new Set<() => void>();
void fetch(new URL("/api/live", location.origin))
  .then((r) => (r.ok && /json/.test(r.headers.get("content-type") ?? "") ? (r.json() as Promise<{ live?: unknown }>) : { live: false }))
  .then(
    (r) => {
      live = r.live === true;
      if (live) for (const listener of listeners) listener();
    },
    () => {}, // No model behind this page.
  );

export const useLive = (): boolean =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => live,
  );

const base = (id: string, title: string, summary: string) => ({ id, group: "Text" as const, kind: "message" as const, title, summary, prompt: "", keywords: [] });
const tries = () => `Try one of these, which have a recorded answer:\n\n${EXAMPLES.slice(0, 4).map((e) => `- *${e.prompt}*`).join("\n")}`;

/** What stands in the chat until the model has answered. */
export const waiting = (id: string): MessageExample => ({ ...base(id, "Live answer", "A model is planning this answer."), payload: { mode: "markdown", message: "" } });

const WHY: Record<string, string> = {
  pace: "That was a lot of questions at once. Wait a minute, then ask again.",
  visitor: "You have had today's live answers. They start again tomorrow.",
  site: "Today's live answers are used up. They start again tomorrow.",
  refused: "The model answered twice with a plan that did not pass the checks, so nothing from it is shown.",
  question: "That question is too long. Ask it in under 300 characters.",
};

/** What happened to the answer before it was shown, in a few words. Nothing when there is nothing to tell. */
const checkedAs = ({ mended, reading }: { mended?: boolean; reading?: string }): string =>
  reading === "changed" ? "Changed after a second reading" : reading === "agreed" ? "Read twice" : reading === "kept" ? "Questioned, and kept" : mended ? "Sent back once" : "";

/** The model's plan as an answer like any other: it is streamed, checked and drawn by the same engine. */
export async function askLive(id: string, question: string): Promise<{ readonly live: "answered" | "failed"; readonly example: MessageExample; readonly checked?: string }> {
  let why = "";
  try {
    const response = await fetch(new URL("/api/ask", location.origin), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question }), signal: AbortSignal.timeout(50_000) });
    const said = (await response.json()) as { text?: string; surface?: Surface; mended?: boolean; reading?: string; error?: string };
    if (response.ok)
      return { live: "answered", checked: checkedAs(said), example: {
        ...base(id, "Live answer", "Planned by Gemini, and drawn from sample data it was not shown."),
        payload: {
          mode: "planned",
          data: LIVE_DATA,
          message: { id, status: "complete", parts: [...(said.text ? [{ type: "text" as const, id: "text", text: said.text }] : []), ...(said.surface ? [{ type: "surface" as const, id: said.surface.id, surface: said.surface }] : [])] },
        },
      } };
    why = said.error ?? "";
  } catch {
    /* Offline, or too slow. */
  }
  return { live: "failed", example: { ...base(id, "No live answer", "The model could not be asked."), payload: { mode: "markdown", message: `${WHY[why] ?? "The model could not be reached. Ask again in a moment."}\n\n${tries()}` } } };
}
