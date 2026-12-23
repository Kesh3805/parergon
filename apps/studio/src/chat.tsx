/**
 * The chat: each user question gets an answer that streams into its own engine store, event by event. Most are
 * recorded. Where the site has a model behind it (live.ts), a question without a recording is put to it.
 */
import type { Diagnostic, EngineStore, Policy, Registry } from "@parergon/core";
import { ParergonMessage, ParergonProvider, type Brand, type HostAction, type Theme } from "@parergon/react";
import { memo, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { EXAMPLES, type Example, type MessageExample } from "./examples.js";
import { everything } from "./everything.js";
import type { Picks } from "./App.js";
import type { DockTab, Selection } from "./model.js";
import { boxOf, nodeElement, Outline, selectionFrom, useMore, type Box } from "./overlay.js";
import { makeStore, refusedSurfaces, type Scenario, type Step } from "./trace.js";

export interface Turn {
  readonly id: string;
  readonly prompt: string;
  readonly example: Example;
  /** The scenario JSON this answer replays; editable in the Source tab. */
  readonly payload: unknown;
  /** False when the question matched no recorded answer and the Studio said so. */
  readonly matched: boolean;
  /** Put to a model: still waiting for it, answered by it, or not answered. */
  readonly live?: "waiting" | "answered" | "failed";
  /** What a live answer went through before it was shown. */
  readonly checked?: string;
}

export interface Run {
  readonly turn: Turn;
  readonly scenario: Scenario;
  readonly steps: readonly Step[];
}

/** Everyday words say little about which answer is meant: one alone never routes a question. */
const COMMON = new Set(["type", "check", "code", "table", "going", "summary", "chart", "filter", "monthly", "error", "rate", "open", "issue", "support", "plan", "button", "action", "workspace", "delete", "source", "growth", "tool", "link", "north", "south", "release", "pro", "high", "math", "trend", "slow", "slower", "overview", "priority", "so far"]);

/** The recorded answer to exactly this question. A model answers anything else better than a near match would. */
export const recordedFor = (text: string): Example | undefined => EXAMPLES.find((e) => e.prompt.toLowerCase() === text.trim().toLowerCase());

/** The recorded answer a typed question is about, or undefined when that is not clear. */
export function matchPrompt(text: string): Example | undefined {
  const asked = text.trim().toLowerCase();
  const q = ` ${asked.replace(/[^a-z0-9%\s]/g, " ").replace(/\s+/g, " ")} `;
  const scored = EXAMPLES.map((e) => ({
    e,
    score: e.prompt.toLowerCase() === asked ? 100 : e.keywords.reduce((n, k) => n + (q.includes(` ${k} `) || q.includes(` ${k}s `) ? (COMMON.has(k) ? 1 : 2) : 0), 0),
  })).sort((a, b) => b.score - a.score);
  return scored[0]!.score >= 2 && scored[0]!.score > scored[1]!.score ? scored[0]!.e : undefined;
}

/** The honest reply when nothing matches: this Studio replays recorded answers. */
export function offlineExample(id: string): MessageExample {
  const tries = EXAMPLES.slice(0, 4)
    .map((e) => `- *${e.prompt}*`)
    .join("\n");
  return {
    id,
    group: "Text",
    kind: "message",
    title: "No recorded answer",
    summary: "The Studio runs offline and has no answer recorded for this question.",
    prompt: "",
    keywords: [],
    payload: {
      mode: "markdown",
      message: `I can't answer that here. This Studio runs offline: every answer is a recorded scenario replayed through the real engine, and no model is called.\n\nTry one of these:\n\n${tries}`,
    },
  };
}

/**
 * A store that follows `position`. Moving forward dispatches only the new events, so the answer
 * streams through the same reducer path a live transport uses. Moving back rebuilds it.
 */
function useLiveStore(scenario: Scenario, position: number, registry: Registry, policy: Policy): EngineStore {
  const ref = useRef<{ scenario: Scenario; pos: number; store: EngineStore } | null>(null);
  if (!ref.current || ref.current.scenario !== scenario || position < ref.current.pos) {
    const store = makeStore(registry, policy);
    if (position > 0) store.dispatch(scenario.events.slice(0, position));
    ref.current = { scenario, pos: position, store };
  }
  const live = ref.current;
  useLayoutEffect(() => {
    if (position > live.pos) {
      live.store.dispatch(scenario.events.slice(live.pos, position));
      live.pos = position;
    }
  }, [live, position, scenario]);
  return live.store;
}

const CONTROLS = "a, button, input, select, textarea, label, summary, [role=button], [role=slider], [role=switch], [role=radio], [role=tab], [role=option], [contenteditable]";

/** Memoised: while one answer streams, the answers above it do not re-render. */
export const ChatTurn = memo(function ChatTurn({
  run,
  position,
  streaming,
  active,
  inspect,
  textOnly,
  brand,
  theme,
  resolved,
  actions,
  registry,
  policy,
  selection,
  peek,
  pointable,
  onPicks,
  follow,
  onSelect,
  onActivate,
  onReplay,
  onRenderDiagnostic,
}: {
  run: Run;
  position: number;
  streaming: boolean;
  active: boolean;
  inspect: boolean;
  textOnly: boolean;
  brand: Brand | undefined;
  theme: Theme;
  resolved: "light" | "dark";
  actions: Record<string, HostAction>;
  registry: Registry;
  policy: Policy;
  selection: Selection | undefined;
  /** A part pointed at in the devtools. */
  peek: Selection | undefined;
  /** Whether a part can be clicked without Inspect. Controls keep their own clicks. */
  pointable: boolean;
  onPicks: ((turnId: string, picks: Picks) => void) | undefined;
  follow: boolean;
  onSelect: (turnId: string, s: Selection | undefined) => void;
  onActivate: (turnId: string, tab?: DockTab) => void;
  onReplay: (turnId: string) => void;
  onRenderDiagnostic: ((d: Diagnostic) => void) | undefined;
}) {
  const { turn, scenario, steps } = run;
  const select = (s: Selection | undefined) => onSelect(turn.id, s);
  const activate = (tab?: DockTab) => onActivate(turn.id, tab);
  const store = useLiveStore(scenario, position, registry, policy);
  const version = useSyncExternalStore(store.subscribe, store.getVersion);
  const message = store.getMessage(scenario.messageId);
  void version;
  const sheet = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<(Selection & { type: string; box: Box }) | undefined>();
  const refused = refusedSurfaces(steps, position, message);
  const shown = message?.parts.some((p) => (p.type === "text" ? p.text.length > 0 : true)) ?? false;
  // A surface arriving is plain to see. What changes inside one is not.
  const changed = streaming && position > 0 && steps[position - 1]?.event.type !== "surface.snapshot" ? (steps[position - 1]?.nodes ?? []).filter((c) => c.change !== "removed") : [];
  const done = turn.live !== "waiting" && position >= steps.length;

  // What the reader picks lives in this answer's own store; the devtools are told, so they explain the same answer.
  useEffect(() => {
    if (!onPicks || streaming || !message) return;
    onPicks(turn.id, Object.fromEntries(message.parts.flatMap((p) => (p.type === "surface" ? [[p.surface.id, store.getLocalState(message.id, p.surface.id)] as const] : []))) as Picks);
  }, [onPicks, streaming, message, store, version, turn.id]);

  /** The part under the pointer that explains itself: not a control, and not one that only holds others. */
  const pointedAt = (target: EventTarget | null) => {
    if (inspect) return selectionFrom(target);
    if (!pointable || textOnly || streaming || !(target instanceof Element) || target.closest(CONTROLS)) return undefined;
    const s = selectionFrom(target);
    return s && sheet.current && !nodeElement(sheet.current, s)?.querySelector("[data-prg-node]") ? s : undefined;
  };
  const onMove = (e: ReactPointerEvent) => {
    if (!sheet.current) return;
    const s = pointedAt(e.target);
    if (!s) return setHover(undefined);
    if (hover?.nodeId === s.nodeId && hover.surfaceId === s.surfaceId) return;
    const box = boxOf(sheet.current, nodeElement(sheet.current, s));
    setHover(box ? { ...s, box } : undefined);
  };

  return (
    <li className="turn">
      <div className="frame">
      <h2 className="bubble">{turn.prompt}</h2>
      <article className="answer" data-active={active || undefined} aria-label={`Answer to: ${turn.prompt}`}>
        <div className="answer-main">
          <div
            className={`sheet answer-body${inspect ? " inspecting" : ""}`}
            data-streaming={streaming && shown ? "" : undefined}
            ref={sheet}
            data-theme={resolved}
            onPointerMove={onMove}
            onPointerLeave={() => setHover(undefined)}
            onPointerDown={(e) => e.pointerType !== "mouse" && onMove(e)}
            onClickCapture={(e) => {
              if (!inspect) return;
              const s = selectionFrom(e.target);
              e.preventDefault();
              e.stopPropagation();
              activate();
              select(s ? { surfaceId: s.surfaceId, nodeId: s.nodeId } : undefined);
            }}
            onClick={(e) => {
              if (inspect || e.defaultPrevented || !getSelection()?.isCollapsed) return;
              const s = pointedAt(e.target);
              if (!s) return;
              activate("nodes");
              select({ surfaceId: s.surfaceId, nodeId: s.nodeId });
            }}
          >
            {scenario.error ? (
              <p className="sheet-error">This scenario could not be turned into events: {scenario.error}</p>
            ) : (
              <>
                {!shown && !done ? (
                  <span className="thinking" role="status" aria-label="Answer is streaming">
                    <span className="pulse" aria-hidden="true" />
                  </span>
                ) : null}
                {position > 0 ? (
                  <ParergonProvider registry={everything} theme={theme} actions={actions} {...(brand ? { brand } : {})} {...(onRenderDiagnostic ? { onDiagnostic: onRenderDiagnostic } : {})}>
                    <ParergonMessage
                      key={scenario.messageId}
                      store={store}
                      messageId={scenario.messageId}
                      mode={textOnly ? "markdown" : scenario.mode}
                      {...(scenario.descriptors ? { descriptors: scenario.descriptors } : {})}
                      {...(onRenderDiagnostic ? { onDiagnostic: onRenderDiagnostic } : {})}
                    />
                  </ParergonProvider>
                ) : null}
                {textOnly
                  ? null
                  : refused.map((r) => {
                      const reasons = r.diagnostics.filter((d) => d.severity === "error" && d.code !== "surface.invalid").length;
                      return (
                        <div key={r.surfaceId} className="refused-slot">
                          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5 14.5 13h-13zM8 6v3.5M8 11.2v.3" /></svg>
                          <span>
                            Surface <code>#{r.surfaceId}</code> refused{reasons > 0 ? ` · ${reasons} ${reasons === 1 ? "reason" : "reasons"}` : ""}. Nothing from it rendered.
                          </span>
                          <span className="spacer" />
                          <button
                            type="button"
                            className="link"
                            onClick={() => {
                              activate();
                              select({ surfaceId: r.surfaceId, nodeId: r.surfaceId, refused: true });
                            }}
                          >
                            Why
                          </button>
                        </div>
                      );
                    })}
              </>
            )}
            {active ? <Outline sheet={sheet} selection={selection?.refused ? undefined : selection} kind="selected" deps={`${scenario.messageId}:${position}:${textOnly}`} follow={follow} /> : null}
            {changed.map((c) => (
              <Outline key={`${position}:${c.surfaceId}:${c.nodeId}`} sheet={sheet} selection={c} kind="flash" deps={`${position}`} />
            ))}
            {peek && !(selection?.nodeId === peek.nodeId && selection.surfaceId === peek.surfaceId) ? <Outline sheet={sheet} selection={peek} kind="peek" deps={`${position}`} /> : null}
            {hover && !inspect ? <div className="xray soft" style={hover.box} aria-hidden="true" /> : null}
            {inspect && hover ? (
              <div className="xray" style={hover.box} aria-hidden="true">
                <span className="xray-tag">
                  {hover.type} <span>#{hover.nodeId}</span>
                </span>
              </div>
            ) : null}
          </div>
          <div className="answer-meta">
            {turn.live === "waiting" ? (
              <span className="live-tag">
                <span className="dot" aria-hidden="true" />
                Asking Gemini
              </span>
            ) : streaming ? (
              <span className="live-tag">
                <span className="dot" aria-hidden="true" />
                Streaming
              </span>
            ) : !done ? (
              <span>
                Viewing event {position} of {steps.length}
              </span>
            ) : (
              <span>{steps.length} events</span>
            )}
            {refused.length > 0 ? (
              <button type="button" className="meta-btn bad" onClick={() => activate("diagnostics")}>
                {refused.length} {refused.length === 1 ? "surface" : "surfaces"} refused
              </button>
            ) : null}
            {turn.live === "answered" ? <span>Planned by Gemini from sample data{turn.checked ? `. ${turn.checked}` : ""}</span> : !turn.matched && !turn.live ? <span>No recorded answer</span> : null}
            <span className="spacer" />
            <span className="answer-actions">
              <CopyButton target={sheet} disabled={streaming || !shown} />
              <button type="button" className="act" onClick={() => streaming || turn.live === "waiting" || onReplay(turn.id)} aria-disabled={streaming || turn.live === "waiting"} aria-label="Stream this answer again" title="Stream again">
                <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9M13.5 2.5v2.6h-2.6" /></svg>
              </button>
              <button type="button" className="act" aria-pressed={active} onClick={() => activate(active ? undefined : "nodes")} aria-label={active ? "Shown in the devtools" : "Show this answer in the devtools"} title={active ? "In devtools" : "Show in devtools"}>
                <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 3h12v10H2zM9.5 3v10M11.5 6h1M11.5 8h1" /></svg>
              </button>
            </span>
          </div>
        </div>
      </article>
      </div>
    </li>
  );
});

function CopyButton({ target, disabled }: { target: React.RefObject<HTMLDivElement | null>; disabled: boolean }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  useEffect(() => {
    if (state === "idle") return;
    const t = setTimeout(() => setState("idle"), 1600);
    return () => clearTimeout(t);
  }, [state]);
  const label = state === "copied" ? "Copied" : state === "failed" ? "Copy failed" : "Copy answer";
  return (
    <button
      type="button"
      className="act"
      disabled={disabled}
      aria-label={label}
      title={label}
      onClick={() => navigator.clipboard.writeText(target.current?.innerText.trim() ?? "").then(() => setState("copied"), () => setState("failed"))}
    >
      {state === "copied" ? (
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m3.5 8.5 3 3 6-7" /></svg>
      ) : (
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5.5 5.5h7v8h-7zM3.5 10.5v-8h7" /></svg>
      )}
    </button>
  );
}

export function Composer({ onSend, suggestions, busy, live }: { onSend: (text: string) => void; suggestions: readonly string[]; busy: boolean; live: boolean }) {
  const [text, setText] = useState("");
  const area = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(160, el.scrollHeight)}px`;
  }, [text]);
  const chips = useRef<HTMLDivElement>(null);
  const more = useMore(chips);
  const send = (value: string) => {
    const v = value.trim();
    if (!v) return;
    onSend(v);
    setText("");
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send(text);
    }
  };
  return (
    <div className="composer-wrap">
      {suggestions.length > 0 ? (
        <div className="chips-row" ref={chips} data-more-start={more.start || undefined} data-more-end={more.end || undefined} role="group" aria-label="Suggested questions">
          {suggestions.map((prompt) => (
            <button key={prompt} type="button" className="suggest" onClick={() => send(prompt)}>
              {prompt}
            </button>
          ))}
        </div>
      ) : null}
      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          send(text);
        }}
      >
        <textarea
          ref={area}
          id="composer"
          rows={1}
          value={text}
          placeholder={live ? "Ask about sales, products or deploys" : "Ask a question"}
          maxLength={live ? 300 : undefined}
          aria-label="Message"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKey}
        />
        <button type="submit" className="send" aria-label={busy ? "Send (finishes the current answer first)" : "Send"} disabled={text.trim() === ""}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" /></svg>
        </button>
      </form>
      <p className="composer-note">
        {live ? "Your own questions go to Google's Gemini, which plans an answer over a made-up shop's data. Leave out anything private." : "Offline: answers are recorded scenarios streamed through the real engine. No model is called."}
      </p>
    </div>
  );
}

export function ChatEmpty({ onAsk }: { onAsk: (prompt: string) => void }) {
  return (
    <div className="chat-empty">
      <h2 className="start-title">What should the answer show?</h2>
      <p className="quiet">Answers stream through the Parergon engine. Charts, tables and controls appear only when the host's data and catalog allow them.</p>
      <div className="suggest-grid">
        {EXAMPLES.map((e) => (
          <button key={e.id} type="button" className="leader" onClick={() => onAsk(e.prompt)}>
            <span>{e.prompt}</span>
            <i aria-hidden="true" />
            <small>{e.title}</small>
          </button>
        ))}
      </div>
    </div>
  );
}

const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * A new question moves to the top and its answer grows beneath it. The log never follows the
 * stream, so the reader keeps their place; a button leads to the end when it is out of view.
 */
export function useQuestionAtTop(count: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [away, setAway] = useState(false);
  const seen = useRef(count);
  useLayoutEffect(() => {
    const el = ref.current;
    const asked = count > seen.current;
    seen.current = count;
    const last = el?.querySelector<HTMLElement>(".turn:last-child");
    if (!el || !last || count < 2) return;
    el.style.setProperty("--tail", `${Math.max(0, el.clientHeight - 48)}px`);
    if (asked) last.scrollIntoView({ block: "start", behavior: reduced() ? "instant" : "smooth" });
  }, [count]);
  useEffect(() => {
    const el = ref.current;
    const content = el?.firstElementChild;
    if (!el || !content) return;
    const check = () => {
      const end = el.querySelector(".turn:last-child .answer")?.getBoundingClientRect().bottom;
      setAway(end !== undefined && end - el.getBoundingClientRect().bottom > 60);
    };
    const ro = new ResizeObserver(check);
    ro.observe(content);
    el.addEventListener("scroll", check, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener("scroll", check);
    };
  }, []);
  const toBottom = () => ref.current?.scrollTo({ top: ref.current.scrollHeight, behavior: reduced() ? "instant" : "smooth" });
  return { ref, away, toBottom };
}
