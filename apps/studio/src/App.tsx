import type { Diagnostic } from "@parergon/core";
import { defaultCatalog, registryFromCatalog, type HostAction, type Theme } from "@parergon/react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { Canvas, useMedia } from "./canvas.js";
import { Dock } from "./dock.js";
import type { EditorHandle } from "./editor.js";
import { EXAMPLES, type Example } from "./examples.js";
import { inject, type Fault } from "./inject.js";
import { diagKey, framesOf, mergeDiagnostics, type ActionEntry, type DockTab, type Model, type Selection } from "./model.js";
import { Palette, type Command } from "./palette.js";
import { GROUPS, Inspector, ScenarioPicker } from "./panels.js";
import { IS_MAC, Shortcuts } from "./shortcuts.js";
import { SPEEDS, Timeline, type Speed } from "./timeline.js";
import { compositionAt, delayBefore, recordTrace, refusedSurfaces, scenarioOf, storeAt } from "./trace.js";

const registry = registryFromCatalog(defaultCatalog);
const REGISTERED = ["change_plan"] as const;
const policy = { actions: [...REGISTERED] };
const TABS: readonly DockTab[] = ["source", "nodes", "events", "data", "diagnostics", "actions", "export"];
/** The first view: a scenario with surfaces, bindings, local state and a chart. */
const FIRST = "planned";
const STORE_KEY = "parergon.studio.v2";

function hash(text: string): string {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (Math.imul(31, h) + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

interface Saved {
  theme?: Theme;
  split?: number;
  speed?: Speed;
  tab?: DockTab;
  edits?: Record<string, string>;
}
function loadSaved(): Saved {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) ?? "{}") as Saved;
  } catch {
    return {};
  }
}

/** #s=<scenario>&p=<position>&n=<surface>/<node> */
function readHash(): { s?: string; p?: number; sel?: Selection } {
  const q = new URLSearchParams(location.hash.slice(1));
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

export function App() {
  const boot = useMemo(() => ({ saved: loadSaved(), link: readHash() }), []);
  const [exampleId, setExampleId] = useState<string>(boot.link.s ?? FIRST);
  const [edits, setEdits] = useState<Record<string, string>>(boot.saved.edits ?? {});
  const [lastValid, setLastValid] = useState<Record<string, unknown>>({});
  const [theme, setTheme] = useState<Theme>(boot.saved.theme ?? "light");
  const [inspect, setInspect] = useState(false);
  const [palette, setPalette] = useState(false);
  const [help, setHelp] = useState(false);
  const [tab, setTab] = useState<DockTab>(boot.saved.tab ?? "events");
  const [split, setSplit] = useState(boot.saved.split ?? 42);
  const [speed, setSpeed] = useState<Speed>(boot.saved.speed ?? 1);
  const [textOnly, setTextOnly] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [actions, setActions] = useState<ActionEntry[]>([]);
  const [undo, setUndo] = useState<{ id: string; text: string } | undefined>();
  const compact = useMedia("(max-width: 900px)");
  const resolved = useResolvedTheme(theme);
  const editor = useRef<EditorHandle>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ theme, split, speed, tab, edits } satisfies Saved));
    } catch {
      /* storage blocked or full: the Studio still works, it just forgets */
    }
  }, [theme, split, speed, tab, edits]);

  const example: Example = EXAMPLES.find((e) => e.id === exampleId) ?? EXAMPLES[0]!;
  const original = useMemo(() => JSON.stringify(example.payload, null, 2), [example]);
  const source = edits[example.id] ?? original;
  const parsed = useMemo(() => {
    try {
      return { ok: true as const, value: JSON.parse(source) as unknown };
    } catch (error) {
      return { ok: false as const, error: error instanceof Error ? error.message : "Invalid JSON" };
    }
  }, [source]);
  useEffect(() => {
    if (parsed.ok) setLastValid((all) => (all[example.id] === parsed.value ? all : { ...all, [example.id]: parsed.value }));
  }, [parsed, example.id]);
  const payload = parsed.ok ? parsed.value : (lastValid[example.id] ?? example.payload);
  const scenarioKey = `${example.id}:${hash(JSON.stringify(payload))}`;

  const scenario = useMemo(() => scenarioOf(example, payload), [example, payload]);
  const steps = useMemo(() => recordTrace(scenario, registry, policy), [scenario]);

  // Playhead and selection belong to one scenario version. The first view opens at the start
  // (or at the permalink's position); any other version opens at the end.
  const opening = useRef<{ key: string; n: number } | null>(null);
  if (opening.current === null) opening.current = { key: scenarioKey, n: boot.link.p ?? 0 };
  const [pos, setPos] = useState<{ key: string; n: number }>({ key: "", n: 0 });
  const position = Math.min(pos.key === scenarioKey ? pos.n : opening.current.key === scenarioKey ? opening.current.n : steps.length, steps.length);
  const movePlayhead = useCallback((n: number) => setPos({ key: scenarioKey, n: Math.max(0, Math.min(steps.length, n)) }), [scenarioKey, steps.length]);
  const setPosition = useCallback(
    (n: number) => {
      setPlaying(false);
      movePlayhead(n);
    },
    [movePlayhead],
  );
  const [sel, setSel] = useState<{ key: string; s: Selection | undefined }>({ key: boot.link.s ?? FIRST, s: boot.link.sel });
  const selection = sel.key === example.id ? sel.s : undefined;
  const select = useCallback((s: Selection | undefined) => setSel({ key: example.id, s }), [example.id]);

  const store = useMemo(() => storeAt(scenario, position, registry, policy), [scenario, position]);
  const version = useSyncExternalStore(store.subscribe, store.getVersion);
  const message = useMemo(() => store.getMessage(scenario.messageId), [store, scenario.messageId, version]);
  const composition = useMemo(() => compositionAt(scenario, message), [scenario, message]);
  const frames = useMemo(() => framesOf(store, message, composition, registry), [store, message, composition, version]);
  const refused = useMemo(() => refusedSurfaces(steps, position, message), [steps, position, message]);

  // The permalink follows the view without adding history entries.
  useEffect(() => {
    const q = new URLSearchParams({ s: example.id, p: String(position) });
    if (selection && !selection.refused) q.set("n", `${selection.surfaceId}/${selection.nodeId}`);
    history.replaceState(null, "", `#${q.toString()}`);
  }, [example.id, position, selection]);

  const renderScope = `${scenarioKey}:${position}`;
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

  // Mock host handlers: every call is logged against the scenario and position that made it.
  const counter = useRef(0);
  const callSite = useRef({ scenario: example.id, at: position });
  callSite.current = { scenario: example.id, at: position };
  const hostActions = useMemo<Record<string, HostAction>>(
    () => ({
      change_plan: {
        confirm: "Switch this workspace to the Pro plan?",
        handler: (payload) => {
          const id = ++counter.current;
          const startedAt = performance.now();
          const site = callSite.current;
          setActions((log) => [...log, { id, scenario: site.scenario, at: site.at, action: "change_plan", payload, startedAt, outcome: "running" }]);
          return new Promise((resolve) =>
            setTimeout(() => {
              const durationMs = Math.round(performance.now() - startedAt);
              setActions((log) => log.map((a) => (a.id === id ? { ...a, outcome: "done", durationMs, result: "Plan changed (mock)" } : a)));
              resolve("ok");
            }, 900),
          );
        },
      },
    }),
    [],
  );
  const scenarioActions = useMemo(() => actions.filter((a) => a.scenario === example.id), [actions, example.id]);
  const clearActions = useCallback(() => setActions((log) => log.filter((a) => a.scenario !== example.id)), [example.id]);

  const showDock = useCallback((t: DockTab) => setTab(t), []);
  const revealInSource = useCallback((nodeId: string) => {
    setTab("source");
    setTimeout(() => editor.current?.reveal(`"id": ${JSON.stringify(nodeId)}`), 30);
  }, []);

  const model: Model = {
    example,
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
    select,
    registered: REGISTERED,
    actions: scenarioActions,
    clearActions,
    revealInSource,
    showDock,
  };

  // Playback.
  useEffect(() => {
    if (!playing) return;
    if (position >= steps.length) {
      setPlaying(false);
      return;
    }
    if (speed === "instant") {
      movePlayhead(steps.length);
      return;
    }
    const t = setTimeout(() => movePlayhead(position + 1), delayBefore(steps[position]?.event) / speed);
    return () => clearTimeout(t);
  }, [playing, position, steps, speed, movePlayhead]);
  const togglePlay = useCallback(() => {
    if (playing) return setPlaying(false);
    if (position >= steps.length) movePlayhead(0);
    setPlaying(true);
  }, [playing, position, steps.length, movePlayhead]);
  const cycleSpeed = useCallback(() => setSpeed((s) => SPEEDS[(SPEEDS.indexOf(s) + 1) % SPEEDS.length]!), []);

  const refusalSteps = useMemo(() => steps.filter((s) => s.refused).map((s) => s.index + 1), [steps]);
  const jumpRefusal = useCallback(
    (dir: 1 | -1) => {
      const target = dir === 1 ? refusalSteps.find((p) => p > position) : [...refusalSteps].reverse().find((p) => p < position);
      if (target !== undefined) setPosition(target);
    },
    [refusalSteps, position, setPosition],
  );

  const pick = useCallback((id: string) => {
    opening.current = { key: "", n: 0 };
    setExampleId(id);
    setPlaying(false);
  }, []);

  const onInject = (fault: Fault) => {
    const result = inject(payload, fault);
    if (!result) return;
    setEdits((all) => ({ ...all, [example.id]: JSON.stringify(result.payload, null, 2) }));
    setTimeout(() => editor.current?.reveal(`"id": ${JSON.stringify(result.nodeId)}`), 60);
  };

  const commands = useMemo<Command[]>(
    () => [
      ...GROUPS.flatMap((g) => EXAMPLES.filter((e) => e.group === g).map((e) => ({ id: `s-${e.id}`, label: e.title, group: g, run: () => pick(e.id) }))),
      { id: "play", label: "Replay from the start", group: "Command", hint: "Space", run: () => (movePlayhead(0), setPlaying(true)) },
      { id: "speed", label: "Change replay speed", group: "Command", hint: "S", run: cycleSpeed },
      ...SPEEDS.map((s) => ({ id: `speed-${s}`, label: `Replay speed ${s === "instant" ? "instant" : `${s}×`}`, group: "Command", run: () => setSpeed(s) })),
      { id: "next-refusal", label: "Next refusal", group: "Command", hint: "N", run: () => jumpRefusal(1) },
      { id: "prev-refusal", label: "Previous refusal", group: "Command", hint: "P", run: () => jumpRefusal(-1) },
      { id: "inspect", label: "Toggle inspect mode", group: "Command", hint: "I", run: () => setInspect((v) => !v) },
      { id: "text-only", label: "Toggle text-only preview", group: "Command", hint: "T", run: () => setTextOnly((v) => !v) },
      { id: "shortcuts", label: "Keyboard shortcuts", group: "Command", hint: "?", run: () => setHelp(true) },
      { id: "theme-light", label: "Light theme", group: "Command", run: () => setTheme("light") },
      { id: "theme-dark", label: "Dark theme", group: "Command", run: () => setTheme("dark") },
      { id: "theme-system", label: "System theme", group: "Command", run: () => setTheme("system") },
      ...TABS.map((t) => ({ id: `tab-${t}`, label: `Show ${t === "diagnostics" ? "issues" : t}`, group: "Panel", run: () => setTab(t) })),
    ],
    [pick, movePlayhead, cycleSpeed, jumpRefusal],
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
      const inWidget = e.target instanceof HTMLElement && e.target.closest("[role=slider],[role=separator],[role=tablist],[role=tree],[role=menu],button,a") !== null;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (k === " " && !inWidget) {
        e.preventDefault();
        togglePlay();
      } else if (k === "ArrowRight" && !inWidget) setPosition(position + 1);
      else if (k === "ArrowLeft" && !inWidget) setPosition(position - 1);
      else if (k === "i") setInspect((v) => !v);
      else if (k === "s") cycleSpeed();
      else if (k === "t") setTextOnly((v) => !v);
      else if (k === "n") jumpRefusal(1);
      else if (k === "p") jumpRefusal(-1);
      else if (e.key === "?" || (e.key === "/" && e.shiftKey)) setHelp(true);
      else if (k === "Escape") {
        setInspect(false);
        select(undefined);
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [palette, help, togglePlay, setPosition, position, select, cycleSpeed, jumpRefusal]);

  const work = useRef<HTMLDivElement>(null);
  const resize = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const box = work.current?.getBoundingClientRect();
    if (!box) return;
    el.setPointerCapture(e.pointerId);
    document.documentElement.classList.add("resizing");
    const move = (ev: PointerEvent) => setSplit(Math.round(Math.max(28, Math.min(64, ((ev.clientX - box.left) / box.width) * 100))));
    const up = () => {
      document.documentElement.classList.remove("resizing");
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
  };
  const resizeKey = (e: ReactKeyboardEvent) => {
    const next = e.key === "ArrowLeft" ? split - 2 : e.key === "ArrowRight" ? split + 2 : e.key === "Home" ? 28 : e.key === "End" ? 64 : undefined;
    if (next === undefined) return;
    e.preventDefault();
    setSplit(Math.max(28, Math.min(64, next)));
  };

  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(undefined), 8000);
    return () => clearTimeout(t);
  }, [undo]);

  const sourceProps = {
    value: source,
    onChange: (v: string) => setEdits((all) => ({ ...all, [example.id]: v })),
    parsed: parsed.ok ? ({ ok: true } as const) : ({ ok: false, error: parsed.error } as const),
    edited: edits[example.id] !== undefined,
    onDiscard: () => {
      const text = edits[example.id];
      if (text !== undefined) setUndo({ id: example.id, text });
      setEdits(({ [example.id]: _, ...rest }) => rest);
    },
    payload,
    onInject,
    editor,
  };

  // One polite announcement per meaningful change, instead of announcing every number.
  const end = position >= steps.length && steps.length > 0;
  const announcement = scenario.error
    ? "This scenario could not be turned into events."
    : position === 0
      ? `${example.title}. ${steps.length} events ready. Press Space to replay.`
      : end
        ? `Stream complete.${refused.length > 0 ? ` ${refused.length} ${refused.length === 1 ? "surface" : "surfaces"} refused.` : " Every event accepted."}`
        : steps[position - 1]?.refused
          ? `Event ${position} refused.`
          : "";

  return (
    <div className={`studio${compact ? " compact" : ""}`} data-theme={resolved}>
      <header className="top">
        <h1 className="brand">
          <svg viewBox="0 0 20 20" aria-hidden="true" className="logo">
            <rect x="1.5" y="1.5" width="17" height="17" rx="5" />
            <path d="M7 14V6h3.6a2.6 2.6 0 0 1 0 5.2H7" />
          </svg>
          <span className="brand-name">Parergon</span>
          <span className="brand-sub">Studio</span>
        </h1>
        <span className="divider" aria-hidden="true" />
        <ScenarioPicker current={example.id} edited={new Set(Object.keys(edits))} onPick={pick} />
        <span className="spacer" />
        <button type="button" className="cmdk" onClick={() => setPalette(true)} aria-keyshortcuts="Control+K Meta+K" title={`Search scenarios and commands (${IS_MAC ? "⌘K" : "Ctrl K"})`}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10zM14 14l-3.5-3.5" /></svg>
          <span>Search</span>
          <kbd aria-hidden="true">{IS_MAC ? "⌘K" : "Ctrl K"}</kbd>
        </button>
        <button type="button" className={`toggle${inspect ? " on" : ""}`} aria-pressed={inspect} onClick={() => setInspect((v) => !v)} title="Inspect a node in the preview (I)">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10M6.5 6.5l4.5 1.8-1.9.7-.7 1.9z" /></svg>
          <span className="label">Inspect</span>
        </button>
        <button type="button" className="icon ghost help-btn" aria-label="Keyboard shortcuts" title="Keyboard shortcuts (?)" onClick={() => setHelp(true)}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1.5 4.5h13v7h-13zM4 7h1M7 7h2M11 7h1M5 9.2h6" /></svg>
        </button>
        <div className="seg icons" role="group" aria-label="Theme">
          {THEMES.map((t) => (
            <button key={t.id} type="button" aria-pressed={theme === t.id} aria-label={t.label} title={t.label} onClick={() => setTheme(t.id)}>
              <svg viewBox="0 0 16 16" aria-hidden="true">{t.icon}</svg>
            </button>
          ))}
        </div>
      </header>

      <div className="work" ref={work} style={compact ? undefined : { gridTemplateColumns: `minmax(0, ${split}fr) 9px minmax(0, ${100 - split}fr)` }}>
        <Dock model={model} tab={tab} onTab={setTab} tabs={TABS} source={sourceProps} />
        {compact ? null : (
          <div
            className="split-handle"
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize details and preview"
            aria-valuemin={28}
            aria-valuemax={64}
            aria-valuenow={split}
            tabIndex={0}
            onPointerDown={resize}
            onKeyDown={resizeKey}
            onDoubleClick={() => setSplit(42)}
          />
        )}
        <main className="preview-pane" data-drawer={selection && !compact ? true : undefined}>
          <Canvas
            model={model}
            theme={theme}
            resolved={resolved}
            inspect={inspect}
            textOnly={textOnly}
            onTextOnly={setTextOnly}
            actions={hostActions}
            renderKey={scenarioKey}
            onRenderDiagnostic={onRenderDiagnostic}
            compact={compact}
            footer={<Timeline model={model} playing={playing} onPlay={togglePlay} speed={speed} onSpeed={setSpeed} />}
          />
          <aside className="drawer" aria-label="Inspector" data-open={selection ? true : undefined} inert={!selection}>
            <Inspector model={model} />
          </aside>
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
              setEdits((all) => ({ ...all, [undo.id]: undo.text }));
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

const THEMES = [
  { id: "light", label: "Light theme", icon: <path d="M8 3V1.5M8 14.5V13M3 8H1.5M14.5 8H13M4.5 4.5l-1-1M12.5 12.5l-1-1M4.5 11.5l-1 1M12.5 3.5l-1 1M10.5 8a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z" /> },
  { id: "dark", label: "Dark theme", icon: <path d="M13 9.5A5.5 5.5 0 0 1 6.5 3a5.5 5.5 0 1 0 6.5 6.5z" /> },
  { id: "system", label: "Match the system theme", icon: <path d="M2 3.5h12v8H2zM6 14h4M8 11.5V14" /> },
] as const;
