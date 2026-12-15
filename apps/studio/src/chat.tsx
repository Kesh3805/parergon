/**
 * The chat: each user question gets a recorded answer that streams into its own engine store,
 * event by event, exactly as a live model stream would. No model is called; the Studio runs offline.
 */
import type { Diagnostic, EngineStore, Policy, Registry } from "@parergon/core";
import { ParergonMessage, ParergonProvider, type Brand, type HostAction, type Theme } from "@parergon/react";
import { memo, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { EXAMPLES, type Example, type MessageExample } from "./examples.js";
import type { DockTab, Selection } from "./model.js";
import { boxOf, nodeElement, Outline, selectionFrom, type Box } from "./overlay.js";
import { makeStore, refusedSurfaces, type Scenario, type Step } from "./trace.js";

export interface Turn {
  readonly id: string;
  readonly prompt: string;
  readonly example: Example;
  /** The scenario JSON this answer replays; editable in the Source tab. */
  readonly payload: unknown;
  /** False when the question matched no recorded answer and the Studio said so. */
  readonly matched: boolean;
}

export interface Run {
  readonly turn: Turn;
  readonly scenario: Scenario;
  readonly steps: readonly Step[];
}

/** Route a typed question to the recorded answer whose keywords it mentions most. */
export function matchPrompt(text: string): Example | undefined {
  const q = ` ${text.toLowerCase().replace(/[^a-z0-9%\s]/g, " ")} `;
  let best: { e: Example; score: number } | undefined;
  for (const e of EXAMPLES) {
    if (e.prompt.toLowerCase() === text.trim().toLowerCase()) return e;
    const score = e.keywords.reduce((n, k) => n + (q.includes(` ${k} `) || (k.length > 4 && q.includes(k)) ? 1 : 0), 0);
    if (score > 0 && (!best || score > best.score)) best = { e, score };
  }
  return best?.e;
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
  const changed = streaming && position > 0 ? (steps[position - 1]?.nodes ?? []).filter((c) => c.change !== "removed") : [];
  const done = position >= steps.length;

  const onMove = (e: ReactPointerEvent) => {
    if (!inspect || !sheet.current) return;
    const s = selectionFrom(e.target);
    if (!s) return setHover(undefined);
    const box = boxOf(sheet.current, nodeElement(sheet.current, s));
    setHover(box ? { ...s, box } : undefined);
  };

  return (
    <li className="turn">
      <p className="bubble">{turn.prompt}</p>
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
                  <ParergonProvider theme={theme} actions={actions} {...(brand ? { brand } : {})} {...(onRenderDiagnostic ? { onDiagnostic: onRenderDiagnostic } : {})}>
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
            {inspect && hover ? (
              <div className="xray" style={hover.box} aria-hidden="true">
                <span className="xray-tag">
                  {hover.type} <span>#{hover.nodeId}</span>
                </span>
              </div>
            ) : null}
          </div>
          <div className="answer-meta">
            {streaming ? (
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
            {!turn.matched ? <span>No recorded answer</span> : null}
            <span className="spacer" />
            <span className="answer-actions">
              <CopyButton target={sheet} disabled={streaming || !shown} />
              <button type="button" className="act" onClick={() => onReplay(turn.id)} disabled={streaming} aria-label="Stream this answer again" title="Stream again">
                <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M13.5 8a5.5 5.5 0 1 1-1.6-3.9M13.5 2.5v2.6h-2.6" /></svg>
              </button>
              <button type="button" className="act" aria-pressed={active} onClick={() => activate(active ? undefined : "nodes")} aria-label={active ? "Shown in the devtools" : "Show this answer in the devtools"} title={active ? "In devtools" : "Show in devtools"}>
                <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 3h12v10H2zM9.5 3v10M11.5 6h1M11.5 8h1" /></svg>
              </button>
            </span>
          </div>
        </div>
      </article>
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

export function Composer({ onSend, suggestions, busy }: { onSend: (text: string) => void; suggestions: readonly Example[]; busy: boolean }) {
  const [text, setText] = useState("");
  const area = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(160, el.scrollHeight)}px`;
  }, [text]);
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
        <div className="chips-row" role="group" aria-label="Suggested questions">
          {suggestions.map((e) => (
            <button key={e.id} type="button" className="suggest" onClick={() => send(e.prompt)}>
              {e.prompt}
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
          placeholder="Ask about revenue, deploys, tickets or plans"
          aria-label="Message"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKey}
        />
        <button type="submit" className="send" aria-label={busy ? "Send (finishes the current answer first)" : "Send"} disabled={text.trim() === ""}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" /></svg>
        </button>
      </form>
      <p className="composer-note">Offline: answers are recorded scenarios streamed through the real engine. No model is called.</p>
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
          <button key={e.id} type="button" className="suggest card" onClick={() => onAsk(e.prompt)}>
            <span>{e.prompt}</span>
            <span className="quiet small">{e.title}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Keep the log pinned to the bottom while answers grow, unless the reader scrolled up. */
export function useStickToBottom() {
  const ref = useRef<HTMLDivElement>(null);
  const pinned = useRef(true);
  const [away, setAway] = useState(false);
  useEffect(() => {
    const el = ref.current;
    const content = el?.firstElementChild;
    if (!el || !content) return;
    // A smooth scroll in flight reads as "not at the bottom"; only a scroll up unpins.
    let lastTop = el.scrollTop;
    const on = () => {
      const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
      if (atBottom) pinned.current = true;
      else if (el.scrollTop < lastTop - 4) pinned.current = false;
      lastTop = el.scrollTop;
      setAway(!pinned.current && el.scrollHeight - el.scrollTop - el.clientHeight > 200);
    };
    // A reader scrolling up unpins at once. Waiting for the scroll event is too late: scrolling up
    // brings answers back into rendering (content-visibility), and the resize that causes would
    // otherwise pull the reader back down before the scroll event arrives.
    // It also stops a smooth auto-scroll still in flight, which the browser would otherwise resume
    // after the reader's own scroll and carry them back to the bottom.
    const unpin = () => {
      if (!pinned.current) return;
      pinned.current = false;
      el.scrollTo({ top: el.scrollTop, behavior: "instant" });
    };
    const onWheel = (e: WheelEvent) => e.deltaY < 0 && unpin();
    const onKey = (e: globalThis.KeyboardEvent) => (e.key === "PageUp" || e.key === "Home" || (e.key === "ArrowUp" && e.target === el)) && unpin();
    let touchY = 0;
    const onTouchStart = (e: TouchEvent) => {
      touchY = e.touches[0]?.clientY ?? 0;
    };
    const onTouchMove = (e: TouchEvent) => (e.touches[0]?.clientY ?? 0) > touchY + 4 && unpin();
    // Glide to the new bottom instead of jumping: smooth scrolls retarget as the answer grows.
    const ro = new ResizeObserver(() => {
      if (pinned.current) el.scrollTo({ top: el.scrollHeight, behavior: reduced() ? "auto" : "smooth" });
    });
    ro.observe(content);
    el.addEventListener("scroll", on, { passive: true });
    el.addEventListener("wheel", onWheel, { passive: true });
    el.addEventListener("keydown", onKey);
    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener("scroll", on);
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("keydown", onKey);
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
    };
  }, []);
  const pin = () => {
    pinned.current = true;
    setAway(false);
    const el = ref.current;
    if (el) el.scrollTop = el.scrollHeight;
  };
  const toBottom = () => {
    pinned.current = true;
    setAway(false);
    ref.current?.scrollTo({ top: ref.current.scrollHeight, behavior: reduced() ? "auto" : "smooth" });
  };
  return { ref, pin, away, toBottom };
}
