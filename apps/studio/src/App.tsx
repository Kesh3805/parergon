import type { Diagnostic, JsonValue } from "@parergon/core";
import { registryFromCatalog, type HostAction, type Theme } from "@parergon/react";
import { everything } from "./everything.js";
import { lazy, startTransition, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { ChatEmpty, ChatTurn, Composer, matchPrompt, offlineExample, recordedFor, useQuestionAtTop, type Run, type Turn } from "./chat.js";
import { Dock, TAB_LABEL } from "./dock.js";
import type { EditorHandle } from "./editor.js";
import { EXAMPLES, type MessageExample } from "./examples.js";
import { inject, type Fault } from "./inject.js";
import { actionsIn } from "./exporters.js";
import { opensOn } from "./story.js";
import { diagKey, framesOf, mergeDiagnostics, type ActionEntry, type DockTab, type Model, type Selection } from "./model.js";
import { useMedia } from "./overlay.js";
import { Palette, type Command } from "./palette.js";
import { Inspector } from "./panels.js";
import { IS_MAC, Shortcuts, singleKeys } from "./shortcuts.js";
import { Catalog, PROMPT } from "./catalog.js";
import { BRAND_IDS, BrandPicker, brandLabel, brandOf, type BrandId } from "./brand.js";
import type { TrialsView } from "./trials.js";
import { askLive, useLive, waiting } from "./live.js";
import { LIVE_ASKS } from "./live-data.js";
import { SPEEDS, type Speed } from "./timeline.js";
import { flushSync } from "react-dom";
import { Orb } from "../../landing/src/switch/Orb.js";
import { chosen, keep, onChosen } from "../../landing/src/switch/choice.js";
import { atOnce, reveal } from "../../landing/src/switch/reveal.js";
import { compositionAt, delayBefore, recordTrace, refusedSurfaces, scenarioOf, storeAt } from "./trace.js";

/** Few open it, so it loads when someone does. */
const TrialsPage = lazy(() => import("./trials.js").then((m) => ({ default: m.TrialsPage })));
const TRIALS: readonly TrialsView[] = ["take-part", "layouts", "results"];

const registry = registryFromCatalog(everything);
const REGISTERED = ["change_plan", "answer_request"] as const;
const policy = { actions: [...REGISTERED] };
/** In the order the story goes: why it looks like this, from what, how it arrived, and how to have it. */
const TABS: readonly DockTab[] = ["nodes", "data", "events", "source", "export", "diagnostics", "actions"];
/** What a reader has picked, by surface and state key. */
export type Picks = Readonly<Record<string, Readonly<Record<string, JsonValue>>>>;
/** The first question: an answer with surfaces, bindings, local state and a chart. */
const FIRST = "planned";
const STORE_KEY = "parergon.studio.v3";
/** Questions asked in this tab, so a reload keeps the conversation. A model's answer is kept with its question. */
const ASKED_KEY = "parergon.studio.asked";
type Asked = string | { readonly prompt: string; readonly payload: MessageExample["payload"]; readonly checked?: string };
function loadAsked(): Asked[] {
  try {
    const v = JSON.parse(sessionStorage.getItem(ASKED_KEY) ?? "[]") as unknown;
    return Array.isArray(v) ? v.filter((x): x is Asked => typeof x === "string" || (typeof x === "object" && x !== null && typeof (x as { prompt?: unknown }).prompt === "string")) : [];
  } catch {
    return [];
  }
}
/** A beat before the first event, as a model takes a moment to start answering. */
const THINK_MS = 420;

function hash(text: string): string {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (Math.imul(31, h) + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

interface Saved {
  speed?: Speed;
  brand?: BrandId;
  split?: number;
  tab?: DockTab;
}
function loadSaved(): Saved {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) ?? "{}") as Saved;
  } catch {
    return {};
  }
}

/** The docs are published beside the Studio; a local server has only the Studio. */
const HOME = location.protocol === "https:" ? new URL("../", location.href.split("#")[0]).href : "https://parergon.ostriumlabs.org/";
const DOCS = location.protocol === "https:" ? new URL("../docs/", location.href.split("#")[0]).href : "https://parergon.ostriumlabs.org/docs/";

/** #s=<scenario>&p=<event>&n=<surface>/<node>, #c=<component> or #t=<view of the trials> */
function readHash(hash = location.hash): { s?: string; p?: number; sel?: Selection; c?: string; t?: TrialsView } {
  const q = new URLSearchParams(hash.slice(1));
  const c = q.get("c");
  if (c && (c === PROMPT || Object.hasOwn(everything, c))) return { c };
  const t = q.get("t");
  if (t !== null) return { t: TRIALS.find((v) => v === t) ?? "take-part" };
  const s = q.get("s") ?? undefined;
  const p = q.get("p");
  const n = q.get("n");
  const [surfaceId, nodeId] = n ? n.split("/") : [];
  return {
    ...(s && EXAMPLES.some((e) => e.id === s) ? { s } : {}),
    ...(p !== null && /^\d+$/.test(p) ? { p: Number(p) } : {}),
    ...(surfaceId && nodeId ? { sel: { surfaceId, nodeId } } : {}),
  };
}

function useResolvedTheme(theme: Theme): "light" | "dark" {
  const dark = useMedia("(prefers-color-scheme: dark)");
  return theme === "system" ? (dark ? "dark" : "light") : theme;
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.closest(".cm-editor") !== null;
}

/**
 * While an answer streams, the devtools follow it a few times a second at low priority, so the
 * chat keeps every frame. When nothing streams they follow exactly.
 */
function useThrottled<T>(value: T, active: boolean, ms: number): T {
  const [held, setHeld] = useState(value);
  const last = useRef(0);
  useEffect(() => {
    if (!active) return;
    const wait = Math.max(0, ms - (performance.now() - last.current));
    const t = setTimeout(() => {
      last.current = performance.now();
      startTransition(() => setHeld(value));
    }, wait);
    return () => clearTimeout(t);
  }, [value, active, ms]);
  return active ? held : value;
}

let turnSeq = 0;
function makeTurn(asked: Asked, live = false): Turn {
  const id = `t${++turnSeq}`;
  if (typeof asked !== "string") {
    const example: MessageExample = { ...waiting(id), summary: "Planned by Gemini, and drawn from sample data it was not shown.", payload: asked.payload };
    return { id, prompt: asked.prompt, example, payload: example.payload, matched: false, live: "answered", ...(typeof asked.checked === "string" ? { checked: asked.checked } : {}) };
  }
  const prompt = asked;
  if (live && !recordedFor(prompt)) {
    const example = waiting(id);
    return { id, prompt, example, payload: example.payload, matched: false, live: "waiting" };
  }
  const matched = matchPrompt(prompt);
  const example = matched ?? offlineExample(`offline-${id}`);
  return { id, prompt, example, payload: example.payload, matched: matched !== undefined };
}

/** Each answer gets its own message id, so two answers to the same question never share DOM ids. */
function runOf(turn: Turn): Run {
  const base = scenarioOf(turn.example, turn.payload);
  const scenario = { ...base, messageId: turn.id, events: base.events.map((e) => ({ ...e, messageId: turn.id })) };
  return { turn, scenario, steps: recordTrace(scenario, registry, policy) };
}

export function App() {
  const boot = useMemo(() => ({ saved: loadSaved(), link: readHash() }), []);
  const [turns, setTurns] = useState<Turn[]>(() => {
    const asked = loadAsked().map((a) => makeTurn(a));
    if (asked.length > 0 && (boot.link.s === undefined || asked.some((t) => t.example.id === boot.link.s))) return asked;
    const first = EXAMPLES.find((e) => e.id === (boot.link.s ?? FIRST)) ?? EXAMPLES[0]!;
    return [makeTurn(first.prompt)];
  });
  // The answer the link points at; the answers around it are shown finished.
  const [booted] = useState(() => [...turns].reverse().find((t) => t.example.id === boot.link.s) ?? turns[turns.length - 1]!);
  const [positions, setPositions] = useState<Record<string, number>>(() => ({ [booted.id]: boot.link.p ?? 0 }));
  const [streamingId, setStreamingId] = useState<string | undefined>(() => (boot.link.p === undefined ? booted.id : undefined));
  const [activeId, setActiveId] = useState<string>(() => booted.id);
  useEffect(() => {
    try {
      sessionStorage.setItem(ASKED_KEY, JSON.stringify(turns.flatMap<Asked>((t) => (t.live === "answered" ? [{ prompt: t.prompt, payload: t.example.payload as MessageExample["payload"], checked: t.checked ?? "" }] : t.live ? [] : [t.prompt]))));
    } catch {
      /* storage blocked: a reload starts over */
    }
  }, [turns]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [theme, setTheme] = useState<Theme>(chosen);
  const [inspect, setInspect] = useState(false);
  const [palette, setPalette] = useState(false);
  const [help, setHelp] = useState(false);
  const [tab, setTab] = useState<DockTab>(boot.saved.tab ?? "nodes");
  const [split, setSplit] = useState(boot.saved.split ?? 54);
  const [space, setSpace] = useState<"chat" | "catalog" | "trials">(boot.link.c ? "catalog" : boot.link.t ? "trials" : "chat");
  const [trials, setTrials] = useState<TrialsView>(boot.link.t ?? "take-part");
  const [component, setComponent] = useState<string | undefined>(boot.link.c);
  /** On a small screen the chat and the devtools take turns. */
  const [pane, setPane] = useState<"chat" | "devtools">("chat");
  const [textOnly, setTextOnly] = useState(false);
  const [speed, setSpeed] = useState<Speed>(boot.saved.speed ?? 1);
  const [brandId, setBrandId] = useState<BrandId>(BRAND_IDS.includes(boot.saved.brand as BrandId) ? (boot.saved.brand as BrandId) : "gallery");
  const brand = brandOf(brandId);
  const cycleSpeed = useCallback(() => setSpeed((s) => SPEEDS[(SPEEDS.indexOf(s) + 1) % SPEEDS.length]!), []);
  const [actions, setActions] = useState<ActionEntry[]>([]);
  const [undo, setUndo] = useState<{ id: string; payload: unknown } | undefined>();
  const compact = useMedia("(max-width: 980px)");
  const resolved = useResolvedTheme(theme);
  useEffect(() => onChosen(setTheme), []);
  // What the Studio does not cover: the page behind it and the scrollbars.
  useEffect(() => {
    document.documentElement.style.colorScheme = resolved;
  }, [resolved]);
  /** The whole page changes at once, so no light card is ever seen on a dark wall. From the keyboard it does so without a show. */
  const changeTheme = useCallback((next: Theme, from?: Element, was?: Theme) => {
    const show = (t: Theme) => () => {
      keep(t);
      flushSync(() => setTheme(t));
    };
    if (from) reveal(from, show(next), was && show(was));
    else atOnce(show(next));
  }, []);
  const editor = useRef<EditorHandle>(null);
  const log = useQuestionAtTop(turns.length);

  useEffect(() => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ split, tab, speed, brand: brandId } satisfies Saved));
    } catch {
      /* storage blocked or full: the Studio still works, it just forgets */
    }
  }, [split, tab, speed, brandId]);

  // One run per turn object; a new question never rebuilds the answers above it.
  const cache = useRef(new WeakMap<Turn, Run>());
  const runs = useMemo(
    () =>
      turns.map((t) => {
        const hit = cache.current.get(t);
        if (hit) return hit;
        const run = runOf(t);
        cache.current.set(t, run);
        return run;
      }),
    [turns],
  );
  const posOf = useCallback((r: Run) => Math.min(positions[r.turn.id] ?? r.steps.length, r.steps.length), [positions]);

  // The streaming clock: only the newest answer streams, at the pace a model would.
  useEffect(() => {
    if (!streamingId) return;
    const run = runs.find((r) => r.turn.id === streamingId);
    if (!run) return setStreamingId(undefined);
    if (run.turn.live === "waiting") return;
    const pos = posOf(run);
    if (pos >= run.steps.length) return setStreamingId(undefined);
    if (speed === "instant") {
      setPositions((p) => ({ ...p, [streamingId]: run.steps.length }));
      return;
    }
    const delay = ((pos === 0 ? THINK_MS : 0) + delayBefore(run.steps[pos]?.event)) / speed;
    const t = setTimeout(() => setPositions((p) => ({ ...p, [streamingId]: pos + 1 })), delay);
    return () => clearTimeout(t);
  }, [streamingId, runs, posOf, speed]);

  const finishStreaming = useCallback(() => {
    if (!streamingId) return;
    setPositions((p) => ({ ...p, [streamingId]: Number.MAX_SAFE_INTEGER }));
    setStreamingId(undefined);
  }, [streamingId]);

  const live = useLive();
  const ask = useCallback(
    (prompt: string) => {
      finishStreaming();
      const turn = makeTurn(prompt, live);
      if (turn.live === "waiting")
        void askLive(turn.id, prompt).then(({ live, example, checked = "" }) =>
          setTurns((all) => all.map((t) => (t.id === turn.id ? { id: t.id, prompt, example, payload: example.payload, matched: false, live, checked } : t))),
        );
      setTurns((all) => [...all, turn]);
      setPositions((p) => ({ ...p, [turn.id]: 0 }));
      setStreamingId(turn.id);
      setActiveId(turn.id);
    },
    [finishStreaming, live],
  );
  const replay = useCallback(
    (id: string) => {
      finishStreaming();
      setPositions((p) => ({ ...p, [id]: 0 }));
      setStreamingId(id);
      setActiveId(id);
    },
    [finishStreaming],
  );
  const newChat = useCallback(() => {
    setStreamingId(undefined);
    setTurns([]);
    setPositions({});
    setDrafts({});
    setActions([]);
    setTimeout(() => document.getElementById("composer")?.focus(), 0);
  }, []);

  // The answer the devtools describe.
  const run = runs.find((r) => r.turn.id === activeId) ?? runs[runs.length - 1];
  const turn = run?.turn;
  const scenario = run?.scenario;
  const steps = run?.steps ?? [];
  const livePosition = run ? posOf(run) : 0;
  const running = run !== undefined && streamingId === run.turn.id;
  const position = useThrottled(livePosition, running, 250);
  const setPosition = useCallback(
    (n: number) => {
      if (!run) return;
      if (streamingId === run.turn.id) setStreamingId(undefined);
      setPositions((p) => ({ ...p, [run.turn.id]: Math.max(0, Math.min(run.steps.length, n)) }));
    },
    [run, streamingId],
  );
  const [sel, setSel] = useState<{ key: string; s: Selection | undefined }>(() => ({ key: booted.id, s: boot.link.sel }));
  const selection = turn && sel.key === turn.id ? sel.s : undefined;
  const select = useCallback((s: Selection | undefined) => turn && setSel({ key: turn.id, s }), [turn]);

  const emptyScenario = useMemo(() => scenarioOf(EXAMPLES[0]!, { message: "" }), []);
  /** What the reader has picked in the answer, so the devtools explain the answer they are looking at. */
  const [picks, setPicks] = useState<{ readonly id: string; readonly of: Picks }>({ id: "", of: {} });
  const onPicks = useCallback((id: string, of: Picks) => setPicks((was) => (was.id === id && JSON.stringify(was.of) === JSON.stringify(of) ? was : { id, of })), []);
  const store = useMemo(() => {
    const made = storeAt(scenario ?? emptyScenario, scenario ? position : 0, registry, policy);
    if (scenario && picks.id === scenario.messageId) for (const [surfaceId, state] of Object.entries(picks.of)) for (const [key, value] of Object.entries(state)) made.setLocalState(scenario.messageId, surfaceId, key, value);
    return made;
  }, [scenario, emptyScenario, position, picks]);
  const version = useSyncExternalStore(store.subscribe, store.getVersion);
  const message = useMemo(() => (scenario ? store.getMessage(scenario.messageId) : undefined), [store, scenario, version]);
  const composition = useMemo(() => (scenario ? compositionAt(scenario, message) : undefined), [scenario, message]);
  const frames = useMemo(() => framesOf(store, message, composition, registry), [store, message, composition, version]);
  const refused = useMemo(() => refusedSurfaces(steps, position, message), [steps, position, message]);

  // A selected part may have gone with an edit; what an answer opens on is always there.
  const opening = useMemo<Selection | undefined>(() => opensOn(frames) ?? (refused[0] ? { surfaceId: refused[0].surfaceId, nodeId: refused[0].surfaceId, refused: true } : undefined), [frames, refused]);
  const explained = selection ?? opening;
  const [peek, setPeek] = useState<Selection | undefined>();

  // The permalink follows the answer in the devtools.
  useEffect(() => {
    if (space === "trials") return history.replaceState(null, "", `#t=${trials}`);
    if (space === "catalog") return history.replaceState(null, "", `#c=${component ?? "Kpi"}`);
    if (!turn) return history.replaceState(null, "", location.pathname);
    const q = new URLSearchParams(turn.matched ? { s: turn.example.id, ...(running ? {} : { p: String(position) }) } : {});
    if (selection && !selection.refused) q.set("n", `${selection.surfaceId}/${selection.nodeId}`);
    history.replaceState(null, "", q.size ? `#${q.toString()}` : location.pathname);
  }, [turn, running, position, selection, space, component, trials]);
  // The Studio only replaces its own link, so a hash change is the person following one.
  useEffect(() => {
    const onHash = (e: HashChangeEvent) => {
      // The address the person followed: by now a streaming answer may have written its own over it.
      const link = readHash(new URL(e.newURL).hash);
      if (link.c) {
        setComponent(link.c);
        return setSpace("catalog");
      }
      if (link.t) {
        setTrials(link.t);
        return setSpace("trials");
      }
      const example = EXAMPLES.find((e) => e.id === link.s);
      if (!example) return;
      setSpace("chat");
      const shown = [...turns].reverse().find((t) => t.example.id === example.id);
      if (!shown) return ask(example.prompt);
      setActiveId(shown.id);
      setSel({ key: shown.id, s: link.sel });
      if (link.p !== undefined) {
        setStreamingId((s) => (s === shown.id ? undefined : s));
        setPositions((p) => ({ ...p, [shown.id]: link.p! }));
      }
    };
    addEventListener("hashchange", onHash);
    return () => removeEventListener("hashchange", onHash);
  }, [turns, ask]);

  const renderScope = turn ? `${turn.id}:${hash(JSON.stringify(turn.payload))}:${livePosition}` : "";
  const [rendered, setRendered] = useState<{ key: string; list: Diagnostic[] }>({ key: "", list: [] });
  const onRenderDiagnostic = useCallback(
    (d: Diagnostic) =>
      setRendered((prev) => {
        const list = prev.key === renderScope ? prev.list : [];
        if (prev.key === renderScope && list.some((x) => diagKey(x) === diagKey(d))) return prev;
        return { key: renderScope, list: [...list, d] };
      }),
    [renderScope],
  );
  const renderDiags = rendered.key === renderScope ? rendered.list : [];
  const diagnostics = useMemo(() => mergeDiagnostics(steps, position, composition, frames, renderDiags), [steps, position, composition, frames, renderDiags]);

  // Mock host handlers, one set per answer: every call is logged against the answer and event that made it.
  const counter = useRef(0);
  const positionsRef = useRef(positions);
  positionsRef.current = positions;
  const handlers = useRef(new Map<string, Record<string, HostAction>>());
  const actionsFor = useCallback((turnId: string) => {
    const hit = handlers.current.get(turnId);
    if (hit) return hit;
    const mock = (action: string, result: string) => (payload: unknown) => {
      const id = ++counter.current;
      const startedAt = performance.now();
      const at = positionsRef.current[turnId] ?? 0;
      setActions((all) => [...all, { id, scenario: turnId, at, action, payload, startedAt, outcome: "running" }]);
      return new Promise((resolve) =>
        setTimeout(() => {
          const durationMs = Math.round(performance.now() - startedAt);
          setActions((all) => all.map((a) => (a.id === id ? { ...a, outcome: "done", durationMs, result } : a)));
          resolve("ok");
        }, 900),
      );
    };
    const made: Record<string, HostAction> = {
      change_plan: { confirm: "Switch this workspace to the Pro plan?", handler: mock("change_plan", "Plan changed (mock)") },
      answer_request: { handler: mock("answer_request", "Answer received, nothing done (mock)") },
    };
    handlers.current.set(turnId, made);
    return made;
  }, []);
  const turnActions = useMemo(() => actions.filter((a) => a.scenario === turn?.id), [actions, turn]);
  const clearActions = useCallback(() => setActions((all) => all.filter((a) => a.scenario !== turn?.id)), [turn]);

  const showDock = useCallback((t: DockTab) => setTab(t), []);
  const revealInSource = useCallback((nodeId: string) => {
    setTab("source");
    setTimeout(() => editor.current?.reveal(`"id": ${JSON.stringify(nodeId)}`), 30);
  }, []);
  const selectIn = useCallback((id: string, s: Selection | undefined) => {
    setSel({ key: id, s });
    if (s) setTab("nodes");
  }, []);
  const activate = useCallback((id: string, t?: DockTab) => {
    setActiveId(id);
    if (!t) return;
    setTab(t);
    setPane("devtools");
  }, []);

  const explain = useCallback(
    (s: Selection | undefined) => {
      select(s);
      setPeek(undefined);
      if (s) setTab("nodes");
    },
    [select],
  );
  // A tab about actions is only there for an answer that has some.
  const tabs = useMemo(() => (scenario && (actionsIn(scenario).length > 0 || turnActions.length > 0) ? TABS : TABS.filter((t) => t !== "actions")), [scenario, turnActions]);
  const openTab = tabs.includes(tab) ? tab : "nodes";

  const model: Model | undefined =
    run && turn && scenario
      ? {
          example: turn.example,
          scenario,
          steps,
          position,
          setPosition,
          store,
          message,
          composition,
          frames,
          refused,
          diagnostics,
          selection,
          select: explain,
          shown: explained,
          peek: setPeek,
          registered: REGISTERED,
          actions: turnActions,
          clearActions,
          revealInSource,
          showDock,
        }
      : undefined;

  // Source editing applies to the answer in the devtools; a valid edit re-renders it at its end.
  const setPayload = useCallback((id: string, payload: unknown) => {
    setTurns((all) => all.map((t) => (t.id === id ? { ...t, payload } : t)));
    setPositions((p) => ({ ...p, [id]: Number.MAX_SAFE_INTEGER }));
    setStreamingId((s) => (s === id ? undefined : s));
  }, []);
  const original = turn ? JSON.stringify(turn.example.payload, null, 2) : "";
  const source = turn ? (drafts[turn.id] ?? JSON.stringify(turn.payload, null, 2)) : "";
  const parsed = useMemo(() => {
    try {
      return { ok: true as const, value: JSON.parse(source) as unknown };
    } catch (error) {
      return { ok: false as const, error: error instanceof Error ? error.message : "Invalid JSON" };
    }
  }, [source]);
  const onInject = (fault: Fault) => {
    if (!turn) return;
    const result = inject(turn.payload, fault);
    if (!result) return;
    setDrafts((all) => ({ ...all, [turn.id]: JSON.stringify(result.payload, null, 2) }));
    setPayload(turn.id, result.payload);
    setTimeout(() => editor.current?.reveal(`"id": ${JSON.stringify(result.nodeId)}`), 60);
  };
  const sourceProps = {
    value: source,
    onChange: (v: string) => {
      if (!turn) return;
      setDrafts((all) => ({ ...all, [turn.id]: v }));
      try {
        setPayload(turn.id, JSON.parse(v));
      } catch {
        /* keep the last valid version rendered */
      }
    },
    parsed: parsed.ok ? ({ ok: true } as const) : ({ ok: false, error: parsed.error } as const),
    edited: turn !== undefined && JSON.stringify(turn.payload, null, 2) !== original,
    onDiscard: () => {
      if (!turn) return;
      setUndo({ id: turn.id, payload: turn.payload });
      setDrafts(({ [turn.id]: _, ...rest }) => rest);
      setPayload(turn.id, turn.example.payload);
    },
    payload: turn?.payload,
    onInject,
    editor,
  };
  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(undefined), 8000);
    return () => clearTimeout(t);
  }, [undo]);

  const refusalSteps = useMemo(() => steps.filter((s) => s.refused).map((s) => s.index + 1), [steps]);
  const jumpRefusal = useCallback(
    (dir: 1 | -1) => {
      const target = dir === 1 ? refusalSteps.find((p) => p > position) : [...refusalSteps].reverse().find((p) => p < position);
      if (target !== undefined) setPosition(target);
    },
    [refusalSteps, position, setPosition],
  );

  const commands = useMemo<Command[]>(
    () => [
      ...EXAMPLES.map((e) => ({ id: `ask-${e.id}`, label: e.prompt, group: "Ask", run: () => { setSpace("chat"); ask(e.prompt); } })),
      { id: "new", label: "New chat", group: "Command", run: () => { setSpace("chat"); newChat(); } },
      space === "chat" ? { id: "space-catalog", label: "Open the component catalog", group: "Command", run: () => setSpace("catalog") } : { id: "space-chat", label: "Back to the chat", group: "Command", run: () => setSpace("chat") },
      { id: "trials", label: "Trials: take part in a layout trial", group: "Command", run: () => { setTrials("take-part"); setSpace("trials"); } },
      { id: "trials-layouts", label: "See the other layouts of an answer", group: "Command", run: () => { setTrials("layouts"); setSpace("trials"); } },
      { id: "prompt", label: "Write a prompt for a model", group: "Command", run: () => { setComponent(PROMPT); setSpace("catalog"); } },
      ...Object.keys(everything).map((t) => ({ id: `component-${t}`, label: t, group: "Component", run: () => { setComponent(t); setSpace("catalog"); } })),
      ...(turn ? [{ id: "replay", label: "Stream the answer in the devtools again", group: "Command", run: () => replay(turn.id) }] : []),
      { id: "speed", label: "Change answer streaming speed", group: "Command", hint: "S", run: cycleSpeed },
      ...SPEEDS.map((s) => ({ id: `speed-${s}`, label: `Stream answers at ${s === "instant" ? "instant speed" : `${s}×`}`, group: "Command", run: () => setSpeed(s) })),
      { id: "next-refusal", label: "Next refusal", group: "Command", hint: "N", run: () => jumpRefusal(1) },
      { id: "prev-refusal", label: "Previous refusal", group: "Command", hint: "P", run: () => jumpRefusal(-1) },
      { id: "inspect", label: "Toggle inspect mode", group: "Command", hint: "I", run: () => setInspect((v) => !v) },
      { id: "text-only", label: "Toggle text-only answers", group: "Command", hint: "T", run: () => setTextOnly((v) => !v) },
      { id: "shortcuts", label: "Keyboard shortcuts", group: "Command", hint: "?", run: () => setHelp(true) },
      { id: "theme-light", label: "Light theme", group: "Command", run: () => changeTheme("light") },
      { id: "theme-dark", label: "Dark theme", group: "Command", run: () => changeTheme("dark") },
      { id: "theme-system", label: "System theme", group: "Command", run: () => changeTheme("system") },
      ...BRAND_IDS.map((b) => ({ id: `brand-${b}`, label: `Brand: ${brandLabel(b)}`, group: "Command", run: () => setBrandId(b) })),
      ...TABS.map((t) => ({ id: `tab-${t}`, label: `Show ${TAB_LABEL[t]}`, group: "Devtools", run: () => setTab(t) })),
    ],
    [ask, newChat, replay, turn, jumpRefusal, cycleSpeed, space],
  );

  // Global shortcuts (never while typing).
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((p) => !p);
        return;
      }
      if (palette || help || isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (space !== "chat") {
        if (e.key === "?" || (e.key === "/" && e.shiftKey)) setHelp(true);
        return;
      }
      if (e.key.length === 1 && e.key !== "?" && !singleKeys()) return;
      const inWidget = e.target instanceof HTMLElement && e.target.closest("[role=slider],[role=separator],[role=tablist],[role=tree],[role=menu],button,a") !== null;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (k === "ArrowRight" && !inWidget) setPosition(position + 1);
      else if (k === "ArrowLeft" && !inWidget) setPosition(position - 1);
      else if (k === "/") {
        e.preventDefault();
        document.getElementById("composer")?.focus();
      } else if (k === "i") setInspect((v) => !v);
      else if (k === "t") setTextOnly((v) => !v);
      else if (k === "s") cycleSpeed();
      else if (k === "n") jumpRefusal(1);
      else if (k === "p") jumpRefusal(-1);
      else if (e.key === "?") setHelp(true);
      else if (k === "Escape") {
        setInspect(false);
        select(undefined);
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [palette, help, setPosition, position, select, jumpRefusal, cycleSpeed, space]);

  const work = useRef<HTMLDivElement>(null);
  const resize = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const box = work.current?.getBoundingClientRect();
    if (!box) return;
    el.setPointerCapture(e.pointerId);
    document.documentElement.classList.add("resizing");
    const move = (ev: PointerEvent) => setSplit(Math.round(Math.max(36, Math.min(70, ((ev.clientX - box.left) / box.width) * 100))));
    const up = () => {
      document.documentElement.classList.remove("resizing");
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
  };
  const resizeKey = (e: ReactKeyboardEvent) => {
    const next = e.key === "ArrowLeft" ? split - 2 : e.key === "ArrowRight" ? split + 2 : e.key === "Home" ? 36 : e.key === "End" ? 70 : undefined;
    if (next === undefined) return;
    e.preventDefault();
    setSplit(Math.max(36, Math.min(70, next)));
  };

  // One polite announcement per answer, not one per token.
  const streamingRun = runs.find((r) => r.turn.id === streamingId);
  const lastRun = runs[runs.length - 1];
  const lastRefused = lastRun ? refusedSurfaces(lastRun.steps, posOf(lastRun), undefined).length : 0;
  const announcement = streamingRun
    ? `Answering: ${streamingRun.turn.prompt}`
    : lastRun
      ? `Answer complete.${lastRefused > 0 ? ` ${lastRefused} ${lastRefused === 1 ? "surface" : "surfaces"} refused.` : ""}`
      : "";
  const asked = new Set(turns.map((t) => t.example.id));
  const suggestions = turns.length === 0 ? [] : [...(live ? LIVE_ASKS.filter((q) => !turns.some((t) => t.prompt === q)) : []), ...EXAMPLES.filter((e) => !asked.has(e.id)).map((e) => e.prompt)];

  const inspectButton = (
    <button type="button" className={`toggle${inspect ? " on" : ""}`} aria-label="Inspect" aria-pressed={inspect} onClick={() => setInspect((v) => !v)} title="Inspect a node in an answer (I)">
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10M6.5 6.5l4.5 1.8-1.9.7-.7 1.9z" /></svg>
      <span className="label">Inspect</span>
    </button>
  );

  return (
    <div className={`studio${compact ? " compact" : ""}`} data-theme={resolved} data-pane={compact ? pane : undefined}>
      <header className="top">
        <h1 className="brand">
          <a href={HOME} title="Parergon home page">
          {/* A ribbon folded once into a P. The same drawing as docs/assets/logo.svg. */}
          <svg viewBox="-1 -1 34 34" aria-hidden="true" className="logo">
            <path d="M3.13 9.13C8.34 8.09 13.12 1.72 23.54 1.72C28.81 1.72 32 4.54 32 9.2C32 16.18 25.38 21.09 17.16 21.21C14.1 21.26 12.26 21.58 11.77 23.54C10.85 27.59 8.7 30.28 4.9 30.28C1.96 30.28 0 28.57 0 25.87C0 19.49 6.5 17.16 13.98 13.27C14.57 12.96 15.03 13.36 14.79 13.88L14.26 14.98C13.71 16.13 14.16 16.85 15.33 17.12C16.8 17.46 18.39 17.62 19.98 17.59C23.3 17.54 25.13 16.18 25.13 13.98C25.13 11.16 22.19 9.56 18.15 10.3C13.12 11.22 9.56 14.47 4.29 16C3.49 16.23 3.13 15.88 3.19 15.14C3.3 13.61 3.13 12.08 2.73 10.42C2.56 9.69 2.64 9.23 3.13 9.13Z" />
          </svg>
          <span className="brand-name">Parergon</span>
          <span className="brand-sub">Studio</span>
          </a>
        </h1>
        <nav className="spaces" aria-label="Studio spaces">
          <button type="button" aria-current={space === "chat" && (!compact || pane === "chat") ? "page" : undefined} onClick={() => { setSpace("chat"); setPane("chat"); }}>
            Chat
          </button>
          {compact ? (
            <button type="button" aria-current={space === "chat" && pane === "devtools" ? "page" : undefined} onClick={() => { setSpace("chat"); setPane("devtools"); }}>
              Devtools
            </button>
          ) : null}
          <button type="button" aria-current={space === "catalog" ? "page" : undefined} onClick={() => setSpace("catalog")}>
            Catalog
          </button>
          {/* Research, not the tool: it is in Search and by link, and named here while it is open. */}
          {space === "trials" ? (
            <button type="button" aria-current="page">
              Trials
            </button>
          ) : null}
          {compact ? null : <a href={DOCS}>Docs</a>}
        </nav>
        <span className="spacer" />
        {space === "chat" ? (
        <button type="button" className="new-chat" onClick={newChat} disabled={turns.length === 0} aria-label="New chat" title="Start a new chat">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3 8h10" /></svg>
          <span className="label">New chat</span>
        </button>
        ) : null}
        <button type="button" className="cmdk" onClick={() => setPalette(true)} aria-keyshortcuts="Control+K Meta+K" title={`Search questions and commands (${IS_MAC ? "⌘K" : "Ctrl K"})`}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10zM14 14l-3.5-3.5" /></svg>
          <span>Search</span>
          <kbd aria-hidden="true">{IS_MAC ? "⌘K" : "Ctrl K"}</kbd>
        </button>
        <button type="button" className="icon theme" aria-label="Dark theme" aria-pressed={resolved === "dark"} title={resolved === "dark" ? "Light theme" : "Dark theme"} onClick={(e) => changeTheme(resolved === "dark" ? "light" : "dark", e.currentTarget, theme)}>
          <Orb />
        </button>
      </header>

      {space === "catalog" ? (
        <div className="work catalog-work">
          <Catalog theme={theme} component={component} onPick={setComponent} brand={brandId} onBrand={setBrandId} />
        </div>
      ) : null}
      {space === "trials" ? (
        <div className="work catalog-work trials-work">
          <Suspense fallback={null}>
            <TrialsPage theme={theme} view={trials} onView={setTrials} />
          </Suspense>
        </div>
      ) : null}
      <div className="work" hidden={space !== "chat"} ref={work} style={compact ? undefined : { gridTemplateColumns: `minmax(0, ${split}fr) 9px minmax(0, ${100 - split}fr)` }}>
        <section className="chat" aria-label="Chat">
          <div className="chat-head">
            {compact || !opening || opening.refused ? null : <p className="tip">Click a figure, a chart or a table to see where it came from.</p>}
            <span className="spacer" />
            {inspectButton}
            <BrandPicker id="chat-brand" value={brandId} onChange={setBrandId} />
            <div className="seg" role="group" aria-label="Answer content">
              <button type="button" aria-pressed={!textOnly} onClick={() => setTextOnly(false)} title="Render surfaces with the catalog">
                Rich
              </button>
              <button type="button" aria-pressed={textOnly} onClick={() => setTextOnly(true)} title="Only the text a client without the catalog would show (T)">
                Text
              </button>
            </div>
          </div>
          <div className="chat-log" ref={log.ref}>
            <div className="chat-inner">
              {turns.length === 0 ? (
                <ChatEmpty onAsk={ask} />
              ) : (
                <ol className="turns" aria-label="Conversation">
                  {runs.map((r) => {
                    const isActive = r.turn.id === turn?.id;
                    return (
                      <ChatTurn
                        key={r.turn.id}
                        run={r}
                        position={posOf(r)}
                        streaming={streamingId === r.turn.id}
                        active={isActive}
                        inspect={inspect}
                        textOnly={textOnly}
                        brand={brand}
                        theme={theme}
                        resolved={resolved}
                        actions={actionsFor(r.turn.id)}
                        registry={registry}
                        policy={policy}
                        selection={isActive ? (compact ? selection : openTab === "nodes" ? explained : undefined) : undefined}
                        peek={isActive ? peek : undefined}
                        pointable={!compact}
                        onPicks={isActive ? onPicks : undefined}
                        follow={compact}
                        onSelect={selectIn}
                        onActivate={activate}
                        onReplay={replay}
                        onRenderDiagnostic={isActive ? onRenderDiagnostic : undefined}
                      />
                    );
                  })}
                </ol>
              )}
            </div>
          </div>
          {log.away ? (
            <button type="button" className="to-bottom" onClick={log.toBottom} aria-label="Scroll to the latest message">
              <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3v10M3.5 8.5 8 13l4.5-4.5" /></svg>
            </button>
          ) : null}
          <Composer onSend={ask} suggestions={suggestions} busy={streamingId !== undefined} live={live} />
        </section>
        {compact ? null : (
          <div
            className="split-handle"
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize chat and devtools"
            aria-valuemin={36}
            aria-valuemax={70}
            aria-valuenow={split}
            tabIndex={0}
            onPointerDown={resize}
            onKeyDown={resizeKey}
            onDoubleClick={() => setSplit(54)}
          />
        )}
        <main className="devtools" aria-label="Devtools">
          {turn?.live === "waiting" ? (
            <div className="devtools-empty">
              <p className="empty-title">Gemini is planning the answer</p>
              <p className="quiet">It chooses the parts and points them at the data. How each one was made appears here as soon as it answers.</p>
            </div>
          ) : model && turn ? (
            <>
              {turns.length > 1 ? (
                <div className="devtools-head">
                  <span className="devtools-subject" title={turn.prompt}>
                    {turn.prompt}
                  </span>
                </div>
              ) : null}
              <Dock model={model} tab={openTab} onTab={setTab} tabs={tabs} source={sourceProps} live={running} speed={speed} onSpeed={setSpeed} brand={brandId} />
              {/* On a phone the explanation opens over the answer it is about. */}
              {compact && pane === "chat" ? (
                <aside className="drawer" aria-label="Inspector" data-open={selection ? true : undefined} inert={!selection}>
                  {selection ? <Inspector model={model} onClose={() => select(undefined)} /> : null}
                </aside>
              ) : null}
            </>
          ) : (
            <div className="devtools-empty">
              <p className="empty-title">Nothing to inspect yet</p>
              <p className="quiet">Ask a question. Its events, nodes, data and issues appear here as the answer streams.</p>
            </div>
          )}
        </main>
      </div>

      <div className="sr-only" role="status" aria-live="polite">
        {announcement}
      </div>
      {undo ? (
        <div className="toast" role="status">
          Edits discarded.
          <button
            type="button"
            className="link"
            onClick={() => {
              setPayload(undo.id, undo.payload);
              setUndo(undefined);
            }}
          >
            Undo
          </button>
        </div>
      ) : null}
      {palette ? <Palette commands={commands} onClose={() => setPalette(false)} /> : null}
      {help ? <Shortcuts onClose={() => setHelp(false)} /> : null}
    </div>
  );
}
