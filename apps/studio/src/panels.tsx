import { applyPipe, resolvePointer, type Diagnostic, type Frame, type FrameNode, type PipeOp, type Surface } from "@parergon/core";
import { formatNumber } from "./format.js";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { EXAMPLES, type Example } from "./examples.js";
import { hintFor } from "./hints.js";
import { at, isComposed, preview, type DiagnosticEntry, type Model, type Selection } from "./model.js";
import { lastWriter, type RefusedSurface } from "./trace.js";

/** Example groups, kept for the palette. */
export const GROUPS = ["Text", "Automatic", "Planned", "Streaming", "Safety", "Adapters"] as const;

/** The picker shows three sections; the example's own group becomes a trailing tag. */
const SECTIONS: readonly { label: string; groups: readonly Example["group"][] }[] = [
  { label: "Rendering", groups: ["Text", "Automatic", "Planned"] },
  { label: "Streaming and inputs", groups: ["Streaming", "Adapters"] },
  { label: "Safety", groups: ["Safety"] },
];
const SEVERITY: Record<string, string> = { error: "Refused", warning: "Warning", info: "Note" };

/** Header scenario switcher: a popover menu, keyboard navigable. */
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
        {SECTIONS.map((sec) => (
          <div key={sec.label} role="group" aria-label={sec.label} className="picker-section">
            <div className="picker-label" aria-hidden="true">{sec.label}</div>
            {EXAMPLES.filter((e) => sec.groups.includes(e.group)).map((e) => (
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
                  <span className="tag">{e.group}</span>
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

type Row = {
  key: string;
  level: number;
  label: string;
  id: string;
  selection?: Selection;
  status?: string;
  count: number;
  refused?: boolean;
  ghost?: boolean;
  tags?: readonly string[];
  changed?: boolean;
};

function tagsOf(node: { props: { readonly [k: string]: unknown } }, bindings: number): string[] {
  const tags: string[] = [];
  if (bindings > 0) tags.push(bindings === 1 ? "1 bound" : `${bindings} bound`);
  if (typeof node.props["stateKey"] === "string") tags.push("state");
  if (actionRefs(node.props).length > 0) tags.push("action");
  return tags;
}

function treeRows(model: Model): Row[] {
  const rows: Row[] = [];
  const diagCount = (s: string, n?: string) => model.diagnostics.filter((e) => e.d.surfaceId === s && (n === undefined || e.d.nodeId === n) && e.d.severity !== "info").length;
  const changed = new Set((model.position > 0 ? (model.steps[model.position - 1]?.nodes ?? []) : []).map((c) => `${c.surfaceId}:${c.nodeId}`));
  for (const frame of model.frames) {
    rows.push({ key: `s:${frame.surfaceId}`, level: 1, label: isComposed(frame.surfaceId) ? "Composed surface" : "Surface", id: frame.surfaceId, count: diagCount(frame.surfaceId) });
    const walk = (id: string, level: number) => {
      const node = frame.nodes[id];
      if (!node) return;
      rows.push({
        key: `n:${frame.surfaceId}:${id}`,
        level,
        label: node.type,
        id,
        selection: { surfaceId: frame.surfaceId, nodeId: id },
        status: node.status,
        count: diagCount(frame.surfaceId, id),
        tags: tagsOf(node.source, node.bindings.length),
        changed: changed.has(`${frame.surfaceId}:${id}`),
      });
      for (const child of node.children) walk(child, level + 1);
    };
    walk(frame.rootId, 2);
  }
  for (const r of model.refused) {
    const sel: Selection = { surfaceId: r.surfaceId, nodeId: r.surfaceId, refused: true };
    rows.push({ key: `r:${r.surfaceId}`, level: 1, label: "Refused surface", id: r.surfaceId, selection: sel, count: r.diagnostics.filter((d) => d.severity === "error").length, refused: true });
    const surface = r.surface;
    if (!surface) continue;
    const seen = new Set<string>();
    const walk = (id: string, level: number) => {
      const node = surface.nodes[id];
      if (!node || seen.has(id)) return;
      seen.add(id);
      rows.push({
        key: `g:${r.surfaceId}:${id}`,
        level,
        label: node.type,
        id,
        selection: { surfaceId: r.surfaceId, nodeId: id, refused: true },
        count: r.diagnostics.filter((d) => d.nodeId === id && d.severity === "error").length,
        ghost: true,
      });
      for (const child of node.children ?? []) walk(child, level + 1);
    };
    walk(surface.rootId, 2);
  }
  return rows;
}

const selKey = (s: Selection) => (s.refused ? (s.nodeId === s.surfaceId ? `r:${s.surfaceId}` : `g:${s.surfaceId}:${s.nodeId}`) : `n:${s.surfaceId}:${s.nodeId}`);

export function NodesPanel({ model }: { model: Model }) {
  const rows = useMemo(() => treeRows(model), [model]);
  const list = useRef<HTMLUListElement>(null);
  const selectedKey = model.selection ? selKey(model.selection) : undefined;
  const refusedRootKey = model.selection?.refused ? `r:${model.selection.surfaceId}` : undefined;
  const focusIndex = Math.max(
    0,
    rows.findIndex((r) => r.key === selectedKey || r.key === refusedRootKey),
  );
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
  const isSelected = (r: Row) => r.key === selectedKey;
  return (
    <div className="nodes">
      {model.composition ? <CompositionCard model={model} /> : null}
      {rows.length === 0 ? (
        <Empty title={model.position === 0 ? "Nothing yet" : "Text only"}>{model.position === 0 ? "No events have been applied. Press Space to replay." : "This message has no surface. Everything in the preview is sanitized Markdown."}</Empty>
      ) : (
        <ul className="tree-list" role="tree" aria-label="Surface nodes" ref={list} onKeyDown={onKey}>
          {rows.map((r, i) => (
            <li
              key={r.key}
              role="treeitem"
              aria-level={r.level}
              aria-selected={isSelected(r)}
              tabIndex={i === focusIndex ? 0 : -1}
              className={`tree-row${r.selection ? "" : " surface"}${r.refused ? " refused" : ""}${r.ghost ? " ghost" : ""}${r.changed ? " changed" : ""}`}
              style={{ paddingInlineStart: 12 + (r.level - 1) * 16 }}
              onClick={() => r.selection && model.select(r.selection)}
            >
              <span className="tree-type">{r.label}</span>
              <span className="tree-id">#{r.id}</span>
              {r.tags?.map((t) => (
                <span key={t} className="tag">{t}</span>
              ))}
              <span className="row-end">
                {r.status && r.status !== "ok" ? <span className="pill" data-tone={r.status === "pending" ? "warn" : "bad"}>{r.status === "pending" ? "loading" : r.status}</span> : null}
                {r.ghost ? <span className="pill">not rendered</span> : null}
                {r.count > 0 ? <span className="pill" data-tone="bad" aria-label={`${r.count} refusal reasons`}>{r.count}</span> : null}
              </span>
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
            <span className="pill" data-tone={e.usable ? "ok" : undefined}>{e.usable ? e.role : "unused"}</span>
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
                <span className="pill" data-tone="warn">untrusted</span> <span className="quiet">output stays text and never becomes data</span>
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

function parentsOf(nodes: { readonly [id: string]: { readonly children?: readonly string[] } }): Map<string, string> {
  const parent = new Map<string, string>();
  for (const [id, n] of Object.entries(nodes)) for (const c of n.children ?? []) parent.set(c, id);
  return parent;
}

function ancestors(nodes: { readonly [id: string]: { readonly children?: readonly string[] } }, id: string): string[] {
  const parent = parentsOf(nodes);
  const out: string[] = [];
  let cur = parent.get(id);
  while (cur && !out.includes(cur)) {
    out.unshift(cur);
    cur = parent.get(cur);
  }
  return out;
}

function describeOp(op: PipeOp, state: { readonly [k: string]: unknown }): string {
  const [name, arg] = Object.entries(op as Record<string, unknown>)[0] ?? ["?", undefined];
  const operand = (v: unknown) => (v && typeof v === "object" && "state" in (v as object) ? `state.${(v as { state: string }).state} (${preview(state[(v as { state: string }).state], 24)})` : JSON.stringify(v));
  if (name === "filter" && arg && typeof arg === "object") {
    const f = arg as Record<string, unknown>;
    const cond = Object.entries(f).find(([k]) => k !== "field");
    return `filter ${String(f["field"])} ${cond?.[0] ?? ""} ${operand(cond?.[1])}`;
  }
  return `${name} ${typeof arg === "string" ? arg : JSON.stringify(arg)}`;
}

function summarize(value: unknown): string {
  if (Array.isArray(value)) return `${value.length} ${value.length === 1 ? "row" : "rows"}`;
  return preview(value, 40);
}

/** Drawer content for the selected node. */
export function Inspector({ model }: { model: Model }) {
  const sel = model.selection;
  if (!sel) return null;
  if (sel.refused) {
    const r = model.refused.find((x) => x.surfaceId === sel.surfaceId);
    return r ? <RefusalDetail model={model} refused={r} nodeId={sel.nodeId} /> : <InspectorFrame model={model} title="Refused surface" id={sel.surfaceId} crumbs={[]} tone="bad" status="no longer refused"><p className="quiet insp-empty">Move the playhead to the refusal to inspect it.</p></InspectorFrame>;
  }
  const frame = model.frames.find((f) => f.surfaceId === sel.surfaceId);
  const node = frame?.nodes[sel.nodeId];
  const nodeDiags = model.diagnostics.filter((e) => e.d.surfaceId === sel.surfaceId && e.d.nodeId === sel.nodeId);
  const crumbs = frame && node ? ancestors(Object.fromEntries(Object.entries(frame.nodes).map(([k, v]) => [k, { children: v.children }])), sel.nodeId).map((id) => ({ id, label: frame.nodes[id]?.type ?? id })) : [];
  return (
    <InspectorFrame
      model={model}
      title={node?.type ?? "Node"}
      id={sel.nodeId}
      crumbs={crumbs}
      rootId={frame?.rootId}
      tone={!node ? "bad" : node.status === "ok" ? "ok" : node.status === "pending" ? "warn" : "bad"}
      status={!node ? "not present" : node.status === "ok" ? "resolved" : node.status === "pending" ? "loading" : "degraded"}
      reveal={!isComposed(sel.surfaceId)}
    >
      {!node || !frame ? <p className="quiet insp-empty">This node does not exist at event {model.position}. Move the playhead forward or pick another node.</p> : <NodeDetail model={model} frame={frame} node={node} />}
      <Section title="Diagnostics" count={nodeDiags.length}>
        {nodeDiags.length === 0 ? <p className="quiet">None for this node.</p> : <DiagList entries={nodeDiags} model={model} compact />}
      </Section>
    </InspectorFrame>
  );
}

function InspectorFrame({
  model,
  title,
  id,
  crumbs,
  rootId,
  tone,
  status,
  reveal = false,
  children,
}: {
  model: Model;
  title: string;
  id: string;
  crumbs: readonly { id: string; label: string }[];
  rootId?: string | undefined;
  tone: "ok" | "warn" | "bad";
  status: string;
  reveal?: boolean;
  children: ReactNode;
}) {
  const sel = model.selection!;
  const [expanded, setExpanded] = useState(false);
  // A refused surface is itself selectable; a rendered one is entered through its root node.
  const top = sel.refused ? sel.surfaceId : rootId;
  return (
    <div className="inspector" data-expanded={expanded || undefined}>
      <button type="button" className="sheet-grip" aria-label={expanded ? "Shrink inspector" : "Expand inspector"} aria-expanded={expanded} onClick={() => setExpanded((v) => !v)}>
        <span aria-hidden="true" />
      </button>
      <div className="insp-head">
        <nav className="crumbs" aria-label="Node path">
          {top && top !== sel.nodeId ? (
            <button type="button" className="crumb" onClick={() => model.select({ ...sel, nodeId: top })}>
              {isComposed(sel.surfaceId) ? "composed" : `#${sel.surfaceId}`}
            </button>
          ) : (
            <span className="crumb static">{isComposed(sel.surfaceId) ? "composed" : `#${sel.surfaceId}`}</span>
          )}
          {crumbs
            .filter((c) => c.id !== top)
            .map((c) => (
              <span key={c.id}>
                <span className="sep" aria-hidden="true">/</span>
                <button type="button" className="crumb" onClick={() => model.select({ ...sel, nodeId: c.id })}>
                  {c.label}
                </button>
              </span>
            ))}
        </nav>
        <button type="button" className="icon ghost" aria-label="Close inspector" onClick={() => model.select(undefined)}>
          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
        </button>
      </div>
      <div className="insp-title">
        <h2>{title}</h2>
        <code>#{id}</code>
        <span className="pill" data-tone={tone}>{status}</span>
      </div>
      {reveal ? (
        <button type="button" className="link small reveal" onClick={() => model.revealInSource(id)}>
          Reveal in source
        </button>
      ) : null}
      {children}
    </div>
  );
}

function RefusalDetail({ model, refused, nodeId }: { model: Model; refused: RefusedSurface; nodeId: string }) {
  const surface: Surface | undefined = refused.surface;
  const node = surface?.nodes[nodeId];
  const isRoot = !surface || nodeId === refused.surfaceId;
  const reasons = refused.diagnostics.filter((d) => d.severity === "error" && d.code !== "surface.invalid");
  const mine = isRoot ? reasons : reasons.filter((d) => d.nodeId === nodeId);
  const crumbs = surface && node ? ancestors(surface.nodes, nodeId).map((id) => ({ id, label: surface.nodes[id]?.type ?? id })) : [];
  return (
    <InspectorFrame model={model} title={isRoot ? "Refused surface" : (node?.type ?? "Node")} id={isRoot ? refused.surfaceId : nodeId} crumbs={crumbs} rootId={surface?.rootId} tone="bad" status="refused" reveal={!isRoot}>
      <Section title="Why it was refused" count={mine.length}>
        {mine.length === 0 ? (
          <p className="quiet">This node is valid on its own. It is not rendered because its surface was refused as a whole.</p>
        ) : (
          <ul className="reasons">
            {mine.map((d, i) => (
              <li key={i}>
                <p>{d.message}</p>
                {hintFor(d.code) ? <p className="hint">{hintFor(d.code)}</p> : null}
                <p className="meta">
                  <code>{d.code}</code>
                  {isRoot && d.nodeId ? (
                    <button type="button" className="link mono" onClick={() => model.select({ surfaceId: refused.surfaceId, nodeId: d.nodeId!, refused: true })}>
                      #{d.nodeId}
                    </button>
                  ) : null}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Section>
      <Section title="Event">
        <p>
          Offered by{" "}
          <button type="button" className="link mono" onClick={() => model.setPosition(refused.at + 1)}>
            #{refused.at + 1} {model.steps[refused.at]?.event.type}
          </button>
          . Nothing from it was rendered, so nothing partial or unsafe reached the page.
        </p>
      </Section>
      {node ? (
        <Section title="Props as sent">
          <pre className="json small" tabIndex={0} role="region" aria-label="Props as JSON">{JSON.stringify(node.props, null, 2)}</pre>
        </Section>
      ) : null}
    </InspectorFrame>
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
              const binding = at(node.source.props, b.propPointer) as { pipe?: readonly PipeOp[] } | undefined;
              const pipe = Array.isArray(binding?.pipe) ? binding.pipe : [];
              const unit = typeof node.source.props["unit"] === "string" ? (node.source.props["unit"] as string) : undefined;
              const display = typeof after === "number" ? formatNumber(after, unit) : undefined;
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
                      <code>{raw?.state === "present" ? summarize(raw.value) : (raw?.state ?? "—")}</code>
                    </li>
                    {pipe.map((op, i) => {
                      const step = raw?.state === "present" ? applyPipe(raw.value, pipe.slice(0, i + 1), frame.state) : undefined;
                      return (
                        <li key={i}>
                          <span className="flow-k">{i === 0 ? "pipe" : ""}</span>
                          <span className="flow-step">
                            <code>{describeOp(op, frame.state)}</code>
                            <span className="flow-out">→ {step ? (step.ok ? summarize(step.value) : step.reason) : "—"}</span>
                          </span>
                        </li>
                      );
                    })}
                    <li>
                      <span className="flow-k">value</span>
                      <code className="strong">{preview(after, 48)}</code>
                    </li>
                    {display && display !== String(after) ? (
                      <li>
                        <span className="flow-k">shown</span>
                        <code className="strong">{display}</code>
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
        <pre className="json small" tabIndex={0} role="region" aria-label="Props as JSON">{JSON.stringify(node.source.props, null, 2)}</pre>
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

type Group = { parent: DiagnosticEntry; children: DiagnosticEntry[] };

/** A refused snapshot is listed once, with its causes nested under it. */
function grouped(entries: readonly DiagnosticEntry[]): Group[] {
  const parents = entries.filter((e) => e.d.code === "surface.invalid");
  const claimed = new Set<string>();
  const groups: Group[] = [];
  for (const e of entries) {
    if (claimed.has(e.key)) continue;
    if (e.d.code === "surface.invalid") {
      const children = entries.filter((c) => c !== e && c.at === e.at && c.d.surfaceId === e.d.surfaceId && c.d.code !== "surface.invalid");
      for (const c of children) claimed.add(c.key);
      groups.push({ parent: e, children });
      continue;
    }
    if (parents.some((p) => p.at === e.at && p.d.surfaceId === e.d.surfaceId)) continue;
    groups.push({ parent: e, children: [] });
  }
  return groups;
}

function DiagItem({ e, model, compact, nested = false, title }: { e: DiagnosticEntry; model: Model; compact: boolean; nested?: boolean; title?: string }) {
  const d: Diagnostic = e.d;
  const target = d.surfaceId && d.nodeId ? { surfaceId: d.surfaceId, nodeId: d.nodeId } : undefined;
  const present = target && model.frames.some((f) => f.surfaceId === target.surfaceId && f.nodes[target.nodeId]);
  const refusedSurface = target && !present ? model.refused.find((r) => r.surfaceId === target.surfaceId) : undefined;
  const hint = hintFor(d.code);
  return (
    <>
      <span className="sev">{nested ? "" : SEVERITY[d.severity]}</span>
      <span className="msg">{title ?? d.message}</span>
      {hint && !compact && d.code !== "surface.invalid" ? <span className="hint">{hint}</span> : null}
      <span className="meta">
        <code>{d.code}</code>
        {!nested ? (
          e.source === "event" && e.at !== undefined ? (
            <button type="button" className="link mono" onClick={() => model.setPosition(e.at! + 1)}>
              event #{e.at + 1}
            </button>
          ) : (
            <span>{e.source === "compose" ? "composition" : "resolution"}</span>
          )
        ) : null}
        {!compact && target ? (
          present ? (
            <button type="button" className="link mono" onClick={() => model.select(target)}>
              #{target.nodeId}
            </button>
          ) : (
            <>
              <button type="button" className="link mono" onClick={() => model.select(refusedSurface ? { ...target, refused: true } : target)}>
                #{target.nodeId}
              </button>
              <span>not rendered</span>
              {!isComposed(target.surfaceId) ? (
                <button type="button" className="link" onClick={() => model.revealInSource(target.nodeId)}>
                  Reveal in source
                </button>
              ) : null}
            </>
          )
        ) : null}
      </span>
    </>
  );
}

export function DiagList({ entries, model, compact = false }: { entries: readonly DiagnosticEntry[]; model: Model; compact?: boolean }) {
  return (
    <ol className={`diag-list${compact ? " compact" : ""}`}>
      {grouped(entries).map(({ parent, children }) => (
        <li key={parent.key} data-severity={parent.d.severity}>
          <DiagItem
            e={parent}
            model={model}
            compact={compact}
            {...(children.length > 0 ? { title: `Surface #${parent.d.surfaceId} refused · ${children.length} ${children.length === 1 ? "reason" : "reasons"}` } : {})}
          />
          {children.length > 0 ? (
            <ol className="diag-children">
              {children.map((c) => (
                <li key={c.key} data-severity={c.d.severity}>
                  <DiagItem e={c} model={model} compact={compact} nested />
                </li>
              ))}
            </ol>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
