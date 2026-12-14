import { resolvePointer, type Frame, type FrameNode } from "@parergon/core";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { EXAMPLES } from "./examples.js";
import { at, isComposed, preview, type DiagnosticEntry, type Model, type Selection } from "./model.js";
import { lastWriter, surfacesOf } from "./trace.js";

export const GROUPS = ["Text", "Automatic", "Planned", "Streaming", "Safety", "Adapters"] as const;
const SEVERITY: Record<string, string> = { error: "Refused", warning: "Warning", info: "Note" };

/** Header scenario switcher: a popover menu, grouped, keyboard navigable. */
export function ScenarioPicker({ current, edited, onPick }: { current: string; edited: ReadonlySet<string>; onPick: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const example = EXAMPLES.find((e) => e.id === current) ?? EXAMPLES[0]!;
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("pointerdown", away);
    root.current?.querySelector<HTMLElement>('[role=menuitemradio][aria-checked="true"]')?.focus();
    return () => window.removeEventListener("pointerdown", away);
  }, [open]);
  const onKey = (e: KeyboardEvent) => {
    const items = [...(root.current?.querySelectorAll<HTMLElement>("[role=menuitemradio]") ?? [])];
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === "Escape") {
      setOpen(false);
      root.current?.querySelector<HTMLElement>(".picker-btn")?.focus();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
    }
  };
  return (
    <div className="picker" ref={root} onKeyDown={onKey} onBlur={(e) => !root.current?.contains(e.relatedTarget as Node) && setOpen(false)}>
      <button type="button" className="picker-btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="picker-group">{example.group}</span>
        <span className="picker-title">{example.title}</span>
        <svg viewBox="0 0 16 16" aria-hidden="true" className="chev"><path d="M4 6l4 4 4-4" /></svg>
      </button>
      <div className="picker-menu" role="menu" aria-label="Scenarios" data-open={open || undefined} inert={!open}>
        {GROUPS.map((g) => (
          <div key={g} role="group" aria-label={g} className="picker-section">
            <div className="picker-label" aria-hidden="true">{g}</div>
            {EXAMPLES.filter((e) => e.group === g).map((e) => (
              <button
                key={e.id}
                type="button"
                role="menuitemradio"
                aria-checked={e.id === current}
                tabIndex={-1}
                onClick={() => {
                  onPick(e.id);
                  setOpen(false);
                  root.current?.querySelector<HTMLElement>(".picker-btn")?.focus();
                }}
              >
                <span className="pm-title">
                  {e.title}
                  {edited.has(e.id) ? <span className="edited">edited</span> : null}
                </span>
                <span className="pm-sub">{e.summary}</span>
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

type Row = { key: string; level: number; label: string; id: string; selection?: Selection; status?: string; count: number; refused?: boolean };

function treeRows(model: Model): Row[] {
  const rows: Row[] = [];
  const diagCount = (s: string, n?: string) => model.diagnostics.filter((e) => e.d.surfaceId === s && (n === undefined || e.d.nodeId === n) && e.d.severity !== "info").length;
  for (const frame of model.frames) {
    rows.push({ key: `s:${frame.surfaceId}`, level: 1, label: isComposed(frame.surfaceId) ? "Composed surface" : "Surface", id: frame.surfaceId, count: diagCount(frame.surfaceId) });
    const walk = (id: string, level: number) => {
      const node = frame.nodes[id];
      if (!node) return;
      rows.push({ key: `n:${frame.surfaceId}:${id}`, level, label: node.type, id, selection: { surfaceId: frame.surfaceId, nodeId: id }, status: node.status, count: diagCount(frame.surfaceId, id) });
      for (const child of node.children) walk(child, level + 1);
    };
    walk(frame.rootId, 2);
  }
  const present = new Set(surfacesOf(model.message).map((s) => s.id));
  const refused = new Set(model.diagnostics.filter((e) => e.d.severity === "error" && e.d.surfaceId && !present.has(e.d.surfaceId) && !isComposed(e.d.surfaceId)).map((e) => e.d.surfaceId!));
  for (const id of refused) rows.push({ key: `r:${id}`, level: 1, label: "Refused surface", id, count: diagCount(id), refused: true });
  return rows;
}

export function NodesPanel({ model }: { model: Model }) {
  const rows = useMemo(() => treeRows(model), [model]);
  const list = useRef<HTMLUListElement>(null);
  const selectedKey = model.selection ? `n:${model.selection.surfaceId}:${model.selection.nodeId}` : undefined;
  const focusIndex = Math.max(0, rows.findIndex((r) => r.key === selectedKey));
  const onKey = (e: KeyboardEvent<HTMLUListElement>) => {
    const items = [...(list.current?.querySelectorAll<HTMLElement>("[role=treeitem]") ?? [])];
    const i = items.indexOf(document.activeElement as HTMLElement);
    const next = e.key === "ArrowDown" ? i + 1 : e.key === "ArrowUp" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : undefined;
    if (next === undefined) {
      if ((e.key === "Enter" || e.key === " ") && i >= 0) {
        e.preventDefault();
        items[i]?.click();
      }
      return;
    }
    e.preventDefault();
    items[Math.max(0, Math.min(items.length - 1, next))]?.focus();
  };
  return (
    <div className="nodes">
      {model.composition ? <CompositionCard model={model} /> : null}
      {rows.length === 0 ? (
        <Empty title={model.position === 0 ? "Nothing yet" : "Text only"}>{model.position === 0 ? "No events have been applied. Press play." : "This message has no surface. Everything in the preview is sanitized Markdown."}</Empty>
      ) : (
        <ul className="tree-list" role="tree" aria-label="Surface nodes" ref={list} onKeyDown={onKey}>
          {rows.map((r, i) => (
            <li
              key={r.key}
              role="treeitem"
              aria-level={r.level}
              aria-selected={r.key === selectedKey}
              tabIndex={i === focusIndex ? 0 : -1}
              className={`tree-row${r.selection ? "" : " surface"}${r.refused ? " refused" : ""}`}
              style={{ paddingInlineStart: 12 + (r.level - 1) * 16 }}
              onClick={() => r.selection && model.select(r.selection)}
            >
              {r.level > 1 ? <span className="guide" aria-hidden="true" /> : null}
              <span className="tree-type">{r.label}</span>
              <span className="tree-id">{r.id}</span>
              {r.status && r.status !== "ok" ? <span className="pill" data-tone={r.status === "pending" ? "warn" : "bad"}>{r.status}</span> : null}
              {r.count > 0 ? <span className="pill" data-tone="bad" aria-label={`${r.count} diagnostics`}>{r.count}</span> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function CompositionCard({ model }: { model: Model }) {
  const c = model.composition!;
  return (
    <div className="card-note">
      <div className="note-head">
        <span>Automatic composition</span>
        <span className="pill">{c.intent.toLowerCase()}</span>
      </div>
      <ol className="manifest">
        {c.manifest.entries.map((e) => (
          <li key={e.index}>
            <span className="pill" data-tone={e.usable ? "ok" : "bad"}>{e.usable ? e.role : "unused"}</span>
            <span>{e.label ?? e.path}</span>
            <code>{e.kind} {e.path}</code>
          </li>
        ))}
      </ol>
      <p className="quiet small">Rules chose this layout from the descriptors. Every value is bound to host data, never copied from the model.</p>
    </div>
  );
}

export function ToolGrounding({ model }: { model: Model }) {
  if (model.scenario.tools.length === 0) return null;
  return (
    <div className="card-note">
      <div className="note-head">
        <span>Tool grounding</span>
      </div>
      <ul className="plain">
        {model.scenario.tools.map((t) => (
          <li key={t.callId}>
            <code>{t.name}</code>{" "}
            {t.trusted ? (
              <>
                <span className="pill" data-tone="ok">trusted</span> <span className="quiet">grounded at</span> <code>{t.groundedAt}</code>
              </>
            ) : (
              <>
                <span className="pill" data-tone="bad">untrusted</span> <span className="quiet">output never becomes data</span>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

function actionRefs(value: unknown, out: { prop: string; action: string; payload?: unknown }[] = [], path = ""): { prop: string; action: string; payload?: unknown }[] {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    const v = value as Record<string, unknown>;
    if (typeof v["action"] === "string" && path) {
      out.push(v["payload"] !== undefined ? { prop: path, action: v["action"], payload: v["payload"] } : { prop: path, action: v["action"] });
      return out;
    }
    for (const [k, child] of Object.entries(v)) actionRefs(child, out, `${path}/${k}`);
  }
  return out;
}

function ancestors(frame: Frame, id: string): string[] {
  const parent = new Map<string, string>();
  for (const n of Object.values(frame.nodes)) for (const c of n.children) parent.set(c, n.id);
  const out: string[] = [];
  let cur = parent.get(id);
  while (cur) {
    out.unshift(cur);
    cur = parent.get(cur);
  }
  return out;
}

function describePipe(pipe: unknown): string[] {
  if (!Array.isArray(pipe)) return [];
  return pipe.map((op: Record<string, unknown>) => {
    const [name, arg] = Object.entries(op)[0] ?? ["?", undefined];
    if (name === "filter" && arg && typeof arg === "object") {
      const f = arg as Record<string, unknown>;
      const cond = Object.entries(f).find(([k]) => k !== "field");
      const operand = cond?.[1] && typeof cond[1] === "object" && "state" in (cond[1] as object) ? `state.${(cond[1] as { state: string }).state}` : JSON.stringify(cond?.[1]);
      return `filter ${String(f["field"])} ${cond?.[0] ?? ""} ${operand}`;
    }
    return `${name} ${typeof arg === "string" ? arg : JSON.stringify(arg)}`;
  });
}

/** Drawer content for the selected node. */
export function Inspector({ model }: { model: Model }) {
  const sel = model.selection;
  if (!sel) return null;
  const frame = model.frames.find((f) => f.surfaceId === sel.surfaceId);
  const node = frame?.nodes[sel.nodeId];
  const nodeDiags = model.diagnostics.filter((e) => e.d.surfaceId === sel.surfaceId && e.d.nodeId === sel.nodeId);
  const path = frame && node ? ancestors(frame, sel.nodeId) : [];
  return (
    <div className="inspector">
      <div className="insp-head">
        <nav className="crumbs" aria-label="Node path">
          <span className="quiet">{isComposed(sel.surfaceId) ? "composed" : sel.surfaceId}</span>
          {path.map((id) => (
            <span key={id}>
              <span className="sep" aria-hidden="true">/</span>
              <button type="button" className="crumb" onClick={() => model.select({ surfaceId: sel.surfaceId, nodeId: id })}>
                {frame?.nodes[id]?.type}
              </button>
            </span>
          ))}
        </nav>
        <button type="button" className="icon ghost" aria-label="Close inspector" onClick={() => model.select(undefined)}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
        </button>
      </div>
      <div className="insp-title">
        <h2>{node?.type ?? "Node"}</h2>
        <code>#{sel.nodeId}</code>
        <span className="pill" data-tone={!node ? "bad" : node.status === "ok" ? "ok" : node.status === "pending" ? "warn" : "bad"}>
          {!node ? "not present" : node.status === "ok" ? "resolved" : node.status === "pending" ? "loading" : "degraded"}
        </span>
      </div>
      {!isComposed(sel.surfaceId) ? (
        <button type="button" className="link small reveal" onClick={() => model.revealInSource(sel.nodeId)}>
          Reveal in source
        </button>
      ) : null}
      {!node || !frame ? (
        <p className="quiet insp-empty">This node does not exist at event {model.position}. Move the playhead forward or pick another node.</p>
      ) : (
        <NodeDetail model={model} frame={frame} node={node} />
      )}
      <Section title="Diagnostics" count={nodeDiags.length}>
        {nodeDiags.length === 0 ? <p className="quiet">None for this node.</p> : <DiagList entries={nodeDiags} model={model} compact />}
      </Section>
    </div>
  );
}

function NodeDetail({ model, frame, node }: { model: Model; frame: Frame; node: FrameNode }) {
  const message = model.message;
  const actions = actionRefs(node.source.props);
  const stateKey = typeof node.source.props["stateKey"] === "string" ? (node.source.props["stateKey"] as string) : undefined;
  return (
    <>
      <Section title="Bindings" count={node.bindings.length}>
        {node.bindings.length === 0 ? (
          <p className="quiet">No bound values. Everything this node shows comes from its props.</p>
        ) : (
          <ol className="bindings">
            {node.bindings.map((b) => {
              const raw = message ? resolvePointer(message.data, b.dataPointer, message.annotations) : undefined;
              const after = at(node.props, b.propPointer);
              const writer = lastWriter(model.steps, model.position, b.dataPointer);
              const binding = at(node.source.props, b.propPointer) as { pipe?: unknown } | undefined;
              const pipe = describePipe(binding?.pipe);
              return (
                <li key={b.propPointer} className="binding">
                  <div className="b-head">
                    <span className="b-prop">{b.propPointer.slice(1) || "props"}</span>
                    <code className="b-ptr">{b.dataPointer || "/"}</code>
                    <span className="pill" data-tone={b.state === "present" ? "ok" : b.state === "loading" ? "warn" : b.state === "null" || b.state === "suppressed" ? undefined : "bad"}>{b.state}</span>
                  </div>
                  <ol className="flow">
                    <li>
                      <span className="flow-k">data</span>
                      <code>{raw?.state === "present" ? preview(raw.value, 48) : raw?.state ?? "—"}</code>
                    </li>
                    {pipe.map((p, i) => (
                      <li key={i}>
                        <span className="flow-k">pipe</span>
                        <code>{p}</code>
                      </li>
                    ))}
                    {pipe.length > 0 ? (
                      <li>
                        <span className="flow-k">result</span>
                        <code className="strong">{preview(after, 48)}</code>
                      </li>
                    ) : null}
                  </ol>
                  <div className="b-writer">
                    {writer ? (
                      <>
                        written by{" "}
                        <button type="button" className="link mono" onClick={() => model.setPosition(writer.index + 1)}>
                          #{writer.index + 1} {writer.event.type}
                        </button>
                      </>
                    ) : (
                      <span className="quiet">no event has written this yet</span>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </Section>
      {stateKey ? (
        <Section title="Local state">
          <p>
            <code>{stateKey}</code> <span className="quiet">=</span> <code className="strong">{preview(frame.state[stateKey])}</code>
          </p>
          <p className="quiet small">Kept on the client. It survives appends and resets when the node's identity changes.</p>
        </Section>
      ) : null}
      {actions.length > 0 ? (
        <Section title="Actions" count={actions.length}>
          <ul className="plain">
            {actions.map((a) => (
              <li key={a.prop}>
                <code>{a.prop.slice(1)}</code> <span className="quiet">→</span> <code>{a.action}</code>{" "}
                <span className="pill" data-tone={model.registered.includes(a.action) ? "ok" : "bad"}>{model.registered.includes(a.action) ? "registered" : "not registered"}</span>
                {a.payload !== undefined ? <div className="quiet mono small">payload {preview(a.payload, 80)}</div> : null}
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      {node.children.length > 0 ? (
        <Section title="Children" count={node.children.length}>
          <div className="chips">
            {node.children.map((c) => (
              <button key={c} type="button" className="chip" onClick={() => model.select({ surfaceId: frame.surfaceId, nodeId: c })}>
                {frame.nodes[c]?.type} <span className="quiet">#{c}</span>
              </button>
            ))}
          </div>
        </Section>
      ) : null}
      <Section title="Props">
        <pre className="json small" tabIndex={0} aria-label="Props as JSON">{JSON.stringify(node.source.props, null, 2)}</pre>
      </Section>
    </>
  );
}

export function Section({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  return (
    <section className="insp-section">
      <h3>
        {title}
        {count !== undefined ? <span className="count">{count}</span> : null}
      </h3>
      {children}
    </section>
  );
}

export function Empty({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="empty">
      <p className="empty-title">{title}</p>
      <p className="quiet">{children}</p>
    </div>
  );
}

export function DiagList({ entries, model, compact = false }: { entries: readonly DiagnosticEntry[]; model: Model; compact?: boolean }) {
  return (
    <ol className={`diag-list${compact ? " compact" : ""}`}>
      {entries.map((e) => {
        const target = e.d.surfaceId && e.d.nodeId ? { surfaceId: e.d.surfaceId, nodeId: e.d.nodeId } : undefined;
        const present = target && model.frames.some((f) => f.surfaceId === target.surfaceId && f.nodes[target.nodeId]);
        return (
          <li key={e.key} data-severity={e.d.severity}>
            <span className="sev">{SEVERITY[e.d.severity]}</span>
            <span className="msg">{e.d.message}</span>
            <span className="meta">
              <code>{e.d.code}</code>
              {e.source === "event" && e.at !== undefined ? (
                <button type="button" className="link mono" onClick={() => model.setPosition(e.at! + 1)}>
                  event #{e.at + 1}
                </button>
              ) : (
                <span>{e.source === "compose" ? "composition" : "resolution"}</span>
              )}
              {!compact && target ? (
                present ? (
                  <button type="button" className="link mono" onClick={() => model.select(target)}>
                    #{target.nodeId}
                  </button>
                ) : (
                  <span>#{target.nodeId} not rendered</span>
                )
              ) : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
