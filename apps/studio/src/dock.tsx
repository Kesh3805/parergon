import { causes } from "./hints.js";
import { useMore } from "./overlay.js";
import type { BrandId } from "./brand.js";
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { JsonEditor, type CursorInfo, type EditorHandle } from "./editor.js";
import { actionsIn, exportScenario, type ExportKind } from "./exporters.js";
import { canInject, FAULTS, type Fault } from "./inject.js";
import type { DockTab, Model } from "./model.js";
import { preview } from "./model.js";
import { DiagList, Empty, ExplainPanel, ToolGrounding } from "./panels.js";
import { revealWithin } from "./scroll.js";
import { Timeline, type Speed } from "./timeline.js";
import { eventLabel, related, trackOf } from "./trace.js";

interface SourceProps {
  value: string;
  onChange: (v: string) => void;
  parsed: { ok: true } | { ok: false; error: string };
  edited: boolean;
  onDiscard: () => void;
  payload: unknown;
  onInject: (fault: Fault) => void;
  editor: RefObject<EditorHandle | null>;
}

export const TAB_LABEL: Record<DockTab, string> = { nodes: "Explain", data: "Data", events: "Events", source: "JSON", export: "Code", diagnostics: "Issues", actions: "Actions" };

export function Dock({ model, tab, onTab, tabs, source, live, speed, onSpeed, brand }: { brand: BrandId; model: Model; tab: DockTab; onTab: (t: DockTab) => void; tabs: readonly DockTab[]; source: SourceProps; live: boolean; speed: Speed; onSpeed: (s: Speed) => void }) {
  const counts: Partial<Record<DockTab, number>> = {
    diagnostics: causes(model.diagnostics.map((e) => e.d).filter((d) => d.severity !== "info")).length,
    actions: model.actions.length,
    events: model.steps.length,
  };
  const worst = model.diagnostics.some((d) => d.d.severity === "error") ? "bad" : model.diagnostics.some((d) => d.d.severity === "warning") ? "warn" : undefined;
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const strip = useRef<HTMLDivElement>(null);
  const overflow = useMore(strip);
  const [bar, setBar] = useState<{ x: number; w: number }>({ x: 0, w: 0 });
  useLayoutEffect(() => {
    const el = refs.current[tab];
    if (el) {
      setBar({ x: el.offsetLeft, w: el.offsetWidth });
      revealWithin(strip.current, el, "x");
    }
  }, [tab]);
  useLayoutEffect(() => {
    const el = refs.current[tab];
    if (el) setBar((b) => (b.x === el.offsetLeft && b.w === el.offsetWidth ? b : { x: el.offsetLeft, w: el.offsetWidth }));
  }, [tab, counts.diagnostics, counts.actions, counts.events]);
  const onKey = (e: React.KeyboardEvent) => {
    const i = tabs.indexOf(tab);
    const next = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : undefined;
    if (next === undefined) return;
    e.preventDefault();
    const t = tabs[(next + tabs.length) % tabs.length]!;
    onTab(t);
    refs.current[t]?.focus();
  };
  return (
    <section className="spec" aria-label="Scenario details">
      <div className="dock-tabs" ref={strip} role="tablist" aria-label="Details" onKeyDown={onKey} data-more-start={overflow.start || undefined} data-more-end={overflow.end || undefined}>
        {tabs.map((t) => (
          <button
            key={t}
            ref={(el) => {
              refs.current[t] = el;
            }}
            type="button"
            role="tab"
            id={`tab-${t}`}
            aria-selected={t === tab}
            aria-controls={`panel-${t}`}
            tabIndex={t === tab ? 0 : -1}
            onClick={() => onTab(t)}
          >
            {TAB_LABEL[t]}
            {counts[t] ? <span className="count" data-tone={t === "diagnostics" ? worst : undefined}>{counts[t]}</span> : null}
          </button>
        ))}
        <span className="tab-bar" aria-hidden="true" style={{ transform: `translateX(${bar.x}px)`, width: bar.w }} />
      </div>
      <div className="dock-body" role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>
        {tab === "source" ? <SourcePanel {...source} /> : null}
        {tab === "events" ? <EventsPanel model={model} live={live} speed={speed} onSpeed={onSpeed} /> : null}
        {tab === "data" ? <DataPanel model={model} /> : null}
        {tab === "diagnostics" ? <DiagnosticsPanel model={model} /> : null}
        {tab === "actions" ? <ActionsPanel model={model} /> : null}
        {tab === "export" ? <ExportPanel model={model} brand={brand} /> : null}
        {tab === "nodes" ? <ExplainPanel model={model} /> : null}
      </div>
    </section>
  );
}

function SourcePanel({ value, onChange, parsed, edited, onDiscard, payload, onInject, editor }: SourceProps) {
  const [cursor, setCursor] = useState<CursorInfo>({ line: 1, col: 1 });
  const [menu, setMenu] = useState(false);
  const injectable = parsed.ok && canInject(payload);
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!menu) return;
    const onDown = (e: PointerEvent) => !wrap.current?.contains(e.target as Node) && setMenu(false);
    addEventListener("pointerdown", onDown);
    return () => removeEventListener("pointerdown", onDown);
  }, [menu]);
  const onMenuKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Tab") return setMenu(false);
    if (e.key === "Escape") {
      setMenu(false);
      trigger.current?.focus();
      return;
    }
    const items = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("[role=menuitem]")];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    const next = e.key === "ArrowDown" ? i + 1 : e.key === "ArrowUp" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : undefined;
    if (next === undefined) return;
    e.preventDefault();
    items[(next + items.length) % items.length]?.focus();
  };
  return (
    <div className="source">
      <div className="toolbar">
        <div className="menu-wrap" ref={wrap}>
          <button ref={trigger} type="button" aria-haspopup="menu" aria-expanded={menu} disabled={!injectable} onClick={() => setMenu((m) => !m)} title={injectable ? "Insert something the engine must refuse" : "This scenario has no planned surface to inject into"}>
            Inject fault
          </button>
          {menu ? (
            <div className="menu" role="menu" aria-label="Inject fault" onKeyDown={onMenuKey}>
              {FAULTS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  role="menuitem"
                  autoFocus={f === FAULTS[0]}
                  onClick={() => {
                    setMenu(false);
                    onInject(f);
                  }}
                >
                  <b>{f.label}</b>
                  <span>{f.detail}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <button type="button" disabled={!edited} onClick={onDiscard}>
          Discard edits
        </button>
        <span className="spacer" />
        <CopyButton text={value} label="Copy JSON" />
      </div>
      <div className="editor-wrap">
        <JsonEditor ref={editor} value={value} onChange={onChange} onCursor={setCursor} label="Scenario JSON" />
      </div>
      <div className="statusline" role="status">
        {parsed.ok ? <span className="ok">Valid JSON</span> : <span className="bad">Invalid JSON: {parsed.error}. The preview keeps the last valid version.</span>}
        <span>{edited ? "Edited" : "Original"}</span>
        <span className="spacer" />
        <span>
          Ln {cursor.line}, Col {cursor.col}
        </span>
      </div>
    </div>
  );
}

/** One row per event; memoised so a moving playhead re-renders two rows, not the whole list. */
const EventRow = memo(function EventRow({ step: s, future, current, onPick }: { step: Model["steps"][number]; future: boolean; current: boolean; onPick: (n: number) => void }) {
  return (
    <li data-i={s.index} data-future={future || undefined} aria-current={current ? "step" : undefined}>
      <button type="button" onClick={() => onPick(s.index + 1)} title="Move the playhead to this event">
        <span className="ev-n">#{s.index + 1}</span>
        <span className="ev-type" data-track={trackOf(s.event)}>{s.event.type}</span>
        {s.refused ? <span className="ev-flag">Refused</span> : null}
        <span className="ev-label">{eventLabel(s.event)}</span>
      </button>
    </li>
  );
});

function EventsPanel({ model, live, speed, onSpeed }: { model: Model; live: boolean; speed: Speed; onSpeed: (s: Speed) => void }) {
  const { steps, position } = model;
  const current = Math.max(0, position - 1);
  const step = position > 0 ? steps[current] : undefined;
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    // While an answer streams the list stays put (reading layout on every event cost more than the
    // answer's own render); it catches up once, when streaming stops, and on every manual step.
    if (live) return;
    const t = setTimeout(() => revealWithin(list.current, list.current?.querySelector(`[data-i="${current}"]`)), 0);
    return () => clearTimeout(t);
  }, [current, live]);
  if (steps.length === 0) return <Empty title="No events">This scenario could not be turned into protocol events.</Empty>;
  return (
    <div className="events-panel">
    <Timeline model={model} live={live} speed={speed} onSpeed={onSpeed} />
    <div className="split">
      <ol className="event-list" ref={list} aria-label="Events">
        {steps.map((s) => (
          <EventRow key={s.index} step={s} future={s.index >= position} current={step !== undefined && s.index === current} onPick={model.setPosition} />
        ))}
      </ol>
      {!step ? (
        <div className="event-detail">
          <Empty title="Nothing applied yet">The answer has not started. Click an event, or drag along the timeline, to see the state after it.</Empty>
        </div>
      ) : (
        <div className="event-detail">
          <div className="toolbar">
            <b>
              #{step.index + 1} {step.event.type}
            </b>
            <span className="quiet">Applied last</span>
          </div>
          <div className="effects">
            {step.diagnostics.length > 0 ? (
              <p className="bad">
                {step.refused ? "Refused" : "Accepted with notes"}: {step.diagnostics.map((d) => d.message).join("; ")}
              </p>
            ) : (
              <p className="ok">Accepted</p>
            )}
            {step.wrote.length > 0 ? (
              <p>
                Wrote data {step.wrote.map((p) => <code key={p}>{p || "/"}</code>)}
              </p>
            ) : null}
            {step.nodes.length > 0 ? (
              <p>
                Nodes{" "}
                {step.nodes.map((n) => (
                  <span key={`${n.surfaceId}:${n.nodeId}`} className="change" data-change={n.change}>
                    {n.change === "added" ? "+" : n.change === "removed" ? "−" : "~"} {n.nodeId}
                  </span>
                ))}
              </p>
            ) : null}
          </div>
          <pre className="json" tabIndex={0} role="region" aria-label="Event as JSON">{JSON.stringify(step.event, null, 2)}</pre>
        </div>
      )}
    </div>
    </div>
  );
}

function DataPanel({ model }: { model: Model }) {
  const message = model.message;
  // It opens on what the explained part reads, rather than on the first key there is.
  const read =
    (model.shown ? model.frames.find((f) => f.surfaceId === model.shown!.surfaceId)?.nodes[model.shown.nodeId]?.bindings[0]?.dataPointer : undefined) ?? model.frames.flatMap((f) => Object.values(f.nodes)).find((n) => n.bindings.length > 0)?.bindings[0]?.dataPointer;
  const [picked, setPicked] = useState<string | undefined>(read);
  const written = model.position > 0 ? (model.steps[model.position - 1]?.wrote ?? []) : [];
  const dependents = useMemo(() => {
    if (picked === undefined) return [];
    const out: { surfaceId: string; nodeId: string; type: string; prop: string }[] = [];
    for (const f of model.frames) for (const node of Object.values(f.nodes)) for (const b of node.bindings) if (related(picked, b.dataPointer)) out.push({ surfaceId: f.surfaceId, nodeId: node.id, type: node.type, prop: b.propPointer });
    return out;
  }, [picked, model.frames]);
  if (!message || message.data === undefined)
    return (
      <>
        <ToolGrounding model={model} />
        <Empty title={model.position === 0 ? "Nothing yet" : "No host data"}>{model.position === 0 ? "The answer has not started streaming yet." : "This message carries no host data, so nothing on it can be bound."}</Empty>
      </>
    );
  const annotations = Object.entries(message.annotations);
  return (
    <div className="split">
      <div className="data-tree" aria-label="Message data">
        <JsonNode name="data" value={message.data} pointer="" written={written} picked={picked} onPick={setPicked} depth={0} />
      </div>
      <div className="event-detail pad">
        <ToolGrounding model={model} />
        <p className="quiet">Data revision {message.dataRevision}. Select a key to see which nodes read it.</p>
        {annotations.length > 0 ? (
          <p>
            Annotations{" "}
            {annotations.map(([p, s]) => (
              <span key={p} className="vstate" data-state={s}>
                {p || "/"} {s}
              </span>
            ))}
          </p>
        ) : null}
        {picked !== undefined ? (
          <>
            <h3 className="small-h">
              Read by <code>{picked || "/"}</code>
            </h3>
            {dependents.length === 0 ? (
              <p className="quiet">No node binds this value.</p>
            ) : (
              <ul className="plain">
                {dependents.map((d) => (
                  <li key={`${d.surfaceId}:${d.nodeId}:${d.prop}`}>
                    <button type="button" className="link mono" onClick={() => model.select({ surfaceId: d.surfaceId, nodeId: d.nodeId })}>
                      {d.type} #{d.nodeId}
                    </button>{" "}
                    <span className="quiet">{d.prop.slice(1)}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : null}
      </div>
    </div>
  );
}

function JsonNode({ name, value, pointer, written, picked, onPick, depth }: { name: string; value: unknown; pointer: string; written: readonly string[]; picked: string | undefined; onPick: (p: string) => void; depth: number }) {
  const [open, setOpen] = useState(depth < 2);
  const isObj = value !== null && typeof value === "object";
  const entries = isObj ? (Array.isArray(value) ? value.map((v, i) => [String(i), v] as const) : Object.entries(value as Record<string, unknown>)) : [];
  const hot = written.some((w) => w !== "" && (w === pointer || w.startsWith(pointer + "/") || (pointer.startsWith(w + "/") && w !== "")));
  return (
    <div className="jn">
      <div className={`jn-row${hot ? " hot" : ""}${picked === pointer ? " picked" : ""}`} style={{ paddingInlineStart: 8 + depth * 14 }}>
        {isObj ? (
          <button type="button" className="twisty" aria-label={open ? `Collapse ${name}` : `Expand ${name}`} onClick={() => setOpen((o) => !o)}>
            {open ? "▾" : "▸"}
          </button>
        ) : (
          <span className="twisty" aria-hidden="true" />
        )}
        <button type="button" className="jn-key" aria-pressed={picked === pointer} onClick={() => onPick(pointer)}>
          {name}
        </button>
        <span className="jn-val">{isObj ? (open ? (Array.isArray(value) ? `[${entries.length}]` : `{${entries.length}}`) : preview(value, 60)) : preview(value, 80)}</span>
      </div>
      {isObj && open ? (
        <div>
          {entries.slice(0, 200).map(([k, v]) => (
            <JsonNode key={k} name={k} value={v} pointer={`${pointer}/${k.replace(/~/g, "~0").replace(/\//g, "~1")}`} written={written} picked={picked} onPick={onPick} depth={depth + 1} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function DiagnosticsPanel({ model }: { model: Model }) {
  const [filter, setFilter] = useState<"all" | "error" | "warning" | "info">("all");
  const list = model.diagnostics.filter((e) => filter === "all" || e.d.severity === filter);
  const counted = causes(model.diagnostics.map((e) => e.d));
  const count = (s: string) => counted.filter((d) => d.severity === s).length;
  return (
    <div className="diag-panel">
      <div className="toolbar">
        <div className="seg" role="group" aria-label="Severity">
          {(["all", "error", "warning", "info"] as const).map((f) => (
            <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}>
              {f === "all" ? `All ${counted.length}` : f === "error" ? `Refused ${count("error")}` : f === "warning" ? `Warnings ${count("warning")}` : `Notes ${count("info")}`}
            </button>
          ))}
        </div>
        <span className="quiet">Up to event {model.position}</span>
      </div>
      {list.length > 0 ? (
        <DiagList entries={list} model={model} />
      ) : model.position === 0 ? (
        <Empty title="Nothing applied yet">Issues appear as the answer's events are applied.</Empty>
      ) : model.diagnostics.length === 0 ? (
        <Empty title="All clear">{model.position < model.steps.length ? `Every event so far was accepted. ${model.steps.length - model.position} still to apply.` : "Every event was accepted and every bound value resolved."}</Empty>
      ) : (
        <Empty title="Nothing here">No diagnostics at this severity.</Empty>
      )}
    </div>
  );
}

function ActionsPanel({ model }: { model: Model }) {
  if (model.actions.length === 0) {
    return (
      <Empty title="No actions yet">
        Buttons in the preview call mock host handlers that are logged here; nothing leaves the page. Registered: {model.registered.map((a) => <code key={a}>{a}</code>)}
      </Empty>
    );
  }
  return (
    <div className="actions-panel">
      <div className="toolbar">
        <span className="quiet">Calls from this scenario's preview. Nothing leaves the page.</span>
        <span className="spacer" />
        <button type="button" onClick={model.clearActions}>
          Clear
        </button>
      </div>
    <table className="log">
      <thead>
        <tr>
          <th scope="col">#</th>
          <th scope="col">Action</th>
          <th scope="col">At</th>
          <th scope="col">Payload</th>
          <th scope="col">Outcome</th>
          <th scope="col">Duration</th>
        </tr>
      </thead>
      <tbody>
        {[...model.actions].reverse().map((a) => (
          <tr key={a.id}>
            <td className="mono">{a.id}</td>
            <td><code>{a.action}</code></td>
            <td className="mono">
              <button type="button" className="link mono" onClick={() => model.setPosition(a.at)}>
                event {a.at}
              </button>
            </td>
            <td className="mono">{preview(a.payload, 60)}</td>
            <td><span className="vstate" data-state={a.outcome === "done" ? "present" : a.outcome === "failed" ? "invalid" : "loading"}>{a.outcome === "running" ? "running" : a.outcome}</span> {a.result ? <span className="quiet">{a.result}</span> : null}</td>
            <td className="mono">{a.durationMs !== undefined ? `${a.durationMs} ms` : "…"}</td>
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  );
}

function ExportPanel({ model, brand }: { model: Model; brand: BrandId }) {
  const [kind, setKind] = useState<ExportKind>("react");
  const all = model.steps.flatMap((s) => s.diagnostics);
  const text = exportScenario(kind, model.scenario, all, actionsIn(model.scenario), brand === "default" ? undefined : brand);
  return (
    <div className="source">
      <div className="toolbar">
        <div className="seg" role="group" aria-label="Format">
          {(
            [
              ["react", "React"],
              ["replay", "Replay"],
              ["jsonl", "Events"],
              ["vitest", "Test"],
            ] as const
          ).map(([k, l]) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>
              {l}
            </button>
          ))}
        </div>
        <span className="quiet">
          {kind === "vitest" ? "A Vitest test that pins what the engine decided." : kind === "jsonl" ? "One event per line, as JSONL." : kind === "replay" ? "The same answer, streamed event by event." : "All it takes to draw this answer."}
        </span>
        <span className="spacer" />
        <CopyButton text={text} label="Copy" />
      </div>
      <pre className="json code-out" tabIndex={0} role="region" aria-label="Exported code">{text}</pre>
    </div>
  );
}

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  useEffect(() => {
    if (state === "idle") return;
    const t = setTimeout(() => setState("idle"), 1800);
    return () => clearTimeout(t);
  }, [state]);
  return (
    <button type="button" onClick={() => navigator.clipboard.writeText(text).then(() => setState("copied"), () => setState("failed"))}>
      {state === "copied" ? "Copied" : state === "failed" ? "Copy failed" : label}
    </button>
  );
}

export type { SourceProps, ReactNode };
