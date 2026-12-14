import type { Diagnostic } from "@parergon/core";
import { defaultCatalog, registryFromCatalog, type HostAction, type Theme } from "@parergon/react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent } from "react";
import { Canvas, useMedia } from "./canvas.js";
import { Dock } from "./dock.js";
import type { EditorHandle } from "./editor.js";
import { EXAMPLES, type Example } from "./examples.js";
import { inject, type Fault } from "./inject.js";
import { diagKey, framesOf, mergeDiagnostics, type ActionEntry, type DockTab, type Model, type Selection } from "./model.js";
import { Palette, type Command } from "./palette.js";
import { GROUPS, Inspector, ScenarioPicker } from "./panels.js";
import { Seismograph } from "./timeline.js";
import { compositionAt, delayBefore, recordTrace, scenarioOf, storeAt } from "./trace.js";

const registry = registryFromCatalog(defaultCatalog);
const REGISTERED = ["change_plan"] as const;
const policy = { actions: [...REGISTERED] };
const TABS: readonly DockTab[] = ["source", "nodes", "events", "data", "diagnostics", "actions", "export"];

function hash(text: string): string {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (Math.imul(31, h) + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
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
  const [exampleId, setExampleId] = useState<string>(EXAMPLES[0]!.id);
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [lastValid, setLastValid] = useState<Record<string, unknown>>({});
  const [theme, setTheme] = useState<Theme>("light");
  const [inspect, setInspect] = useState(false);
  const [palette, setPalette] = useState(false);
  const [tab, setTab] = useState<DockTab>("source");
  const [split, setSplit] = useState(42);
  const [playing, setPlaying] = useState(false);
  const [actions, setActions] = useState<ActionEntry[]>([]);
  const compact = useMedia("(max-width: 900px)");
  const resolved = useResolvedTheme(theme);
  const editor = useRef<EditorHandle>(null);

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

  // Playhead and selection belong to one scenario version; a new version starts at the end.
  const [pos, setPos] = useState<{ key: string; n: number }>({ key: "", n: 0 });
  const position = pos.key === scenarioKey ? Math.min(pos.n, steps.length) : steps.length;
  const movePlayhead = useCallback((n: number) => setPos({ key: scenarioKey, n: Math.max(0, Math.min(steps.length, n)) }), [scenarioKey, steps.length]);
  const setPosition = useCallback(
    (n: number) => {
      setPlaying(false);
      movePlayhead(n);
    },
    [movePlayhead],
  );
  const [sel, setSel] = useState<{ key: string; s: Selection | undefined }>({ key: "", s: undefined });
  const selection = sel.key === example.id ? sel.s : undefined;
  const select = useCallback((s: Selection | undefined) => setSel({ key: example.id, s }), [example.id]);

  const store = useMemo(() => storeAt(scenario, position, registry, policy), [scenario, position]);
  const version = useSyncExternalStore(store.subscribe, store.getVersion);
  const message = useMemo(() => store.getMessage(scenario.messageId), [store, scenario.messageId, version]);
  const composition = useMemo(() => compositionAt(scenario, message), [scenario, message]);
  const frames = useMemo(() => framesOf(store, message, composition, registry), [store, message, composition, version]);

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

  // Mock host handlers: every call is logged; nothing leaves the page.
  const counter = useRef(0);
  const hostActions = useMemo<Record<string, HostAction>>(
    () => ({
      change_plan: {
        confirm: "Switch this workspace to the Pro plan?",
        handler: (payload) => {
          const id = ++counter.current;
          const startedAt = performance.now();
          setActions((log) => [...log, { id, action: "change_plan", payload, startedAt, outcome: "running" }]);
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

  const showDock = useCallback((t: DockTab) => setTab(t), []);
  const revealInSource = useCallback(
    (nodeId: string) => {
      setTab("source");
      setTimeout(() => editor.current?.reveal(`"id": ${JSON.stringify(nodeId)}`), 30);
    },
    [],
  );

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
    diagnostics,
    selection,
    select,
    registered: REGISTERED,
    actions,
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
    const t = setTimeout(() => movePlayhead(position + 1), delayBefore(steps[position]?.event));
    return () => clearTimeout(t);
  }, [playing, position, steps.length, movePlayhead]);
  const togglePlay = useCallback(() => {
    if (playing) return setPlaying(false);
    if (position >= steps.length) movePlayhead(0);
    setPlaying(true);
  }, [playing, position, steps.length, movePlayhead]);

  const pick = useCallback((id: string) => {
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
      { id: "inspect", label: "Toggle inspect mode", group: "Command", hint: "I", run: () => setInspect((v) => !v) },
      { id: "theme-light", label: "Light theme", group: "Command", run: () => setTheme("light") },
      { id: "theme-dark", label: "Dark theme", group: "Command", run: () => setTheme("dark") },
      { id: "theme-system", label: "System theme", group: "Command", run: () => setTheme("system") },
      ...TABS.map((t) => ({ id: `tab-${t}`, label: `Show ${t === "diagnostics" ? "issues" : t}`, group: "Panel", run: () => setTab(t) })),
    ],
    [pick, movePlayhead],
  );

  // Global shortcuts (never while typing).
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((p) => !p);
        return;
      }
      if (palette || isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      const inWidget = e.target instanceof HTMLElement && e.target.closest("[role=slider],[role=tablist],[role=tree],[role=menu],button,a") !== null;
      if (e.key === " " && !inWidget) {
        e.preventDefault();
        togglePlay();
      } else if (e.key === "ArrowRight" && !inWidget) setPosition(position + 1);
      else if (e.key === "ArrowLeft" && !inWidget) setPosition(position - 1);
      else if (e.key.toLowerCase() === "i") setInspect((v) => !v);
      else if (e.key === "Escape") {
        setInspect(false);
        select(undefined);
      }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [palette, togglePlay, setPosition, position, select]);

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

  const sourceProps = {
    value: source,
    onChange: (v: string) => setEdits((all) => ({ ...all, [example.id]: v })),
    parsed: parsed.ok ? ({ ok: true } as const) : ({ ok: false, error: parsed.error } as const),
    edited: edits[example.id] !== undefined,
    onDiscard: () => setEdits(({ [example.id]: _, ...rest }) => rest),
    payload,
    onInject,
    editor,
  };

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
        <button type="button" className="cmdk" onClick={() => setPalette(true)} aria-keyshortcuts="Control+K Meta+K" title="Search scenarios and commands (Ctrl K)">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10zM14 14l-3.5-3.5" /></svg>
          <span>Search</span>
          <kbd aria-hidden="true">Ctrl K</kbd>
        </button>
        <button type="button" className={`toggle${inspect ? " on" : ""}`} aria-pressed={inspect} onClick={() => setInspect((v) => !v)} title="Inspect a node in the preview (I)">
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 6V2.5H6M10 2.5h3.5V6M13.5 10v3.5H10M6 13.5H2.5V10M6.5 6.5l4.5 1.8-1.9.7-.7 1.9z" /></svg>
          <span className="label">Inspect</span>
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
        <div className="split-handle" aria-hidden="true" onPointerDown={resize} />
        <main className="preview-pane" data-drawer={selection && !compact ? true : undefined}>
          <Canvas
            model={model}
            theme={theme}
            resolved={resolved}
            inspect={inspect}
            actions={hostActions}
            renderKey={scenarioKey}
            onRenderDiagnostic={onRenderDiagnostic}
            footer={<Seismograph model={model} playing={playing} onPlay={togglePlay} />}
          />
          <aside className="drawer" aria-label="Inspector" data-open={selection ? true : undefined} inert={!selection}>
            <Inspector model={model} />
          </aside>
        </main>
      </div>

      {palette ? <Palette commands={commands} onClose={() => setPalette(false)} /> : null}
    </div>
  );
}

const THEMES = [
  { id: "light", label: "Light theme", icon: <path d="M8 3V1.5M8 14.5V13M3 8H1.5M14.5 8H13M4.5 4.5l-1-1M12.5 12.5l-1-1M4.5 11.5l-1 1M12.5 3.5l-1 1M10.5 8a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z" /> },
  { id: "dark", label: "Dark theme", icon: <path d="M13 9.5A5.5 5.5 0 0 1 6.5 3a5.5 5.5 0 1 0 6.5 6.5z" /> },
  { id: "system", label: "Match the system theme", icon: <path d="M2 3.5h12v8H2zM6 14h4M8 11.5V14" /> },
] as const;
