import { ParergonMessage, ParergonProvider, type HostAction, type Theme } from "@parergon/react";
import type { Diagnostic } from "@parergon/core";
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from "react";
import type { Model, Selection } from "./model.js";

type Box = { top: number; left: number; width: number; height: number };

const PRESETS = [
  { label: "Fit", width: 0 },
  { label: "375", width: 375 },
  { label: "768", width: 768 },
  { label: "1024", width: 1024 },
] as const;

function nodeElement(root: HTMLElement, s: Selection): Element | null {
  const surface = root.querySelector(`[data-surface="${CSS.escape(s.surfaceId)}"]`);
  return (surface ?? root).querySelector(`[data-prg-node="${CSS.escape(s.nodeId)}"]`);
}

/** Node wrappers are display: contents, so measure the union of their children. */
function boxOf(root: HTMLElement, el: Element | null): Box | undefined {
  if (!el) return undefined;
  const rects = [...el.children].map((c) => c.getBoundingClientRect()).filter((r) => r.width > 0 || r.height > 0);
  if (rects.length === 0) return undefined;
  const base = root.getBoundingClientRect();
  const top = Math.min(...rects.map((r) => r.top));
  const left = Math.min(...rects.map((r) => r.left));
  return { top: top - base.top + root.scrollTop, left: left - base.left, width: Math.max(...rects.map((r) => r.right)) - left, height: Math.max(...rects.map((r) => r.bottom)) - top };
}

function selectionFrom(target: EventTarget | null): (Selection & { type: string }) | undefined {
  if (!(target instanceof Element)) return undefined;
  const node = target.closest("[data-prg-node]");
  const surface = node?.closest("[data-surface]");
  const nodeId = node?.getAttribute("data-prg-node");
  const surfaceId = surface?.getAttribute("data-surface");
  if (!nodeId || !surfaceId) return undefined;
  return { nodeId, surfaceId, type: node?.getAttribute("data-prg-type") ?? "" };
}

export function Canvas({
  model,
  theme,
  resolved,
  inspect,
  textOnly,
  onTextOnly,
  actions,
  renderKey,
  onRenderDiagnostic,
  compact,
  footer,
}: {
  model: Model;
  theme: Theme;
  resolved: "light" | "dark";
  inspect: boolean;
  textOnly: boolean;
  onTextOnly: (v: boolean) => void;
  compact: boolean;
  actions: Record<string, HostAction>;
  renderKey: string;
  onRenderDiagnostic: (d: Diagnostic) => void;
  footer: ReactNode;
}) {
  const [width, setWidth] = useState(0);
  const stage = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const stageWidth = useWidth(stage);
  // The inspector floats between the preview header and the timeline: publish both edges.
  const foot = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const f = foot.current;
    const h = head.current;
    const pane = f?.closest<HTMLElement>(".preview-pane");
    if (!f || !h || !pane) return;
    const set = () => {
      const box = pane.getBoundingClientRect();
      pane.style.setProperty("--drawer-top", `${Math.round(h.getBoundingClientRect().bottom - box.top + 10)}px`);
      pane.style.setProperty("--drawer-bottom", `${Math.round(box.bottom - f.getBoundingClientRect().top + 10)}px`);
    };
    set();
    const ro = new ResizeObserver(set);
    ro.observe(f);
    ro.observe(h);
    return () => ro.disconnect();
  }, []);
  const max = Math.max(320, stageWidth - 48);
  const effective = width === 0 ? max : Math.min(width, max);
  const [hover, setHover] = useState<(Selection & { type: string; box: Box }) | undefined>();
  const { message, scenario, position, steps } = model;
  // Stream state and outcome are separate facts: a stream can complete with refusals.
  const status = message ? (message.status === "streaming" ? "Streaming" : message.status === "error" ? "Stream error" : "Stream complete") : position === 0 ? "Not started" : "No message";
  const nodeCount = model.frames.reduce((n, f) => n + Object.keys(f.nodes).length, 0);
  const refusedCount = model.refused.length;
  const otherErrors = model.diagnostics.filter((e) => e.d.severity === "error" && !model.refused.some((r) => r.surfaceId === e.d.surfaceId)).length;
  const warnings = model.diagnostics.filter((e) => e.d.severity === "warning").length;

  const onMove = (e: ReactPointerEvent) => {
    if (!inspect || !sheet.current) return;
    const s = selectionFrom(e.target);
    if (!s) return setHover(undefined);
    const box = boxOf(sheet.current, nodeElement(sheet.current, s));
    setHover(box ? { ...s, box } : undefined);
  };
  const hoverNode = hover ? model.frames.find((f) => f.surfaceId === hover.surfaceId)?.nodes[hover.nodeId] : undefined;
  const hoverPath = hoverNode?.bindings[0]?.dataPointer;

  const drag = (e: ReactPointerEvent<HTMLDivElement>) => {
    const startX = e.clientX;
    const startW = effective;
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => setWidth(Math.round(Math.max(320, Math.min(max, startW + (ev.clientX - startX) * 2))));
    const up = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
  };

  const changed = position > 0 ? (steps[position - 1]?.nodes ?? []).filter((n) => n.change !== "removed") : [];

  return (
    <section className="preview" aria-label="Preview">
      <div className="preview-head" ref={head}>
        <span className="preview-label">Preview</span>
        <span className="live" data-status={message?.status ?? "none"}>
          <span className="dot" aria-hidden="true" />
          {status}
        </span>
        {position > 0 ? (
          refusedCount + otherErrors > 0 ? (
            <button type="button" className="outcome" data-tone="bad" onClick={() => model.showDock("diagnostics")} title="Open Issues">
              {refusedCount > 0 ? `${refusedCount} ${refusedCount === 1 ? "surface" : "surfaces"} refused` : `${otherErrors} refused`}
            </button>
          ) : warnings > 0 ? (
            <button type="button" className="outcome" data-tone="warn" onClick={() => model.showDock("diagnostics")} title="Open Issues">
              {warnings} {warnings === 1 ? "warning" : "warnings"}
            </button>
          ) : (
            <span className="outcome" data-tone="ok">All accepted</span>
          )
        ) : null}
        <span className="stats">
          <span className="num">{model.frames.length}</span> {model.frames.length === 1 ? "surface" : "surfaces"} · <span className="num">{nodeCount}</span> nodes
        </span>
        <span className="spacer" />
        <div className="seg" role="group" aria-label="Preview content">
          <button type="button" aria-pressed={!textOnly} onClick={() => onTextOnly(false)} title="Render surfaces with the catalog">
            Rich
          </button>
          <button type="button" aria-pressed={textOnly} onClick={() => onTextOnly(true)} title="Only the text a client without the catalog would show (T)">
            Text
          </button>
        </div>
        <span className="readout num" aria-hidden="true">{effective}px</span>
        <div className="seg" role="group" aria-label="Preview width">
          {PRESETS.map((p) => (
            <button key={p.label} type="button" aria-pressed={width === p.width} onClick={() => setWidth(p.width)}>
              {p.label}
            </button>
          ))}
        </div>
      </div>
      <div className="stage" ref={stage}>
        <div className="frame" style={{ width: effective }}>
          <div
            className={`sheet${inspect ? " inspecting" : ""}`}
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
              model.select(s ? { surfaceId: s.surfaceId, nodeId: s.nodeId } : undefined);
            }}
          >
            {scenario.error ? (
              <p className="sheet-error">This scenario could not be turned into events: {scenario.error}</p>
            ) : position === 0 ? (
              <div className="sheet-empty">
                <p className="start-title">{model.example.title}</p>
                <p className="quiet">{model.example.summary}</p>
                <p className="start-cta">
                  Press <kbd>Space</kbd> to replay {steps.length} events
                </p>
              </div>
            ) : (
              <>
                <ParergonProvider theme={theme} actions={actions} onDiagnostic={onRenderDiagnostic}>
                  <ParergonMessage
                    key={renderKey}
                    store={model.store}
                    messageId={scenario.messageId}
                    mode={textOnly ? "markdown" : scenario.mode}
                    {...(scenario.descriptors ? { descriptors: scenario.descriptors } : {})}
                    onDiagnostic={onRenderDiagnostic}
                  />
                </ParergonProvider>
                {textOnly
                  ? null
                  : model.refused.map((r) => {
                      const reasons = r.diagnostics.filter((d) => d.severity === "error" && d.code !== "surface.invalid").length;
                      return (
                        <div key={r.surfaceId} className="refused-slot">
                          <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5 14.5 13h-13zM8 6v3.5M8 11.2v.3" /></svg>
                          <span>
                            Surface <code>#{r.surfaceId}</code> refused{reasons > 0 ? ` · ${reasons} ${reasons === 1 ? "reason" : "reasons"}` : ""}. Nothing from it rendered.
                          </span>
                          <span className="spacer" />
                          <button type="button" className="link" onClick={() => model.select({ surfaceId: r.surfaceId, nodeId: r.surfaceId, refused: true })}>
                            Why
                          </button>
                          <button type="button" className="link num" onClick={() => model.setPosition(r.at + 1)}>
                            Event #{r.at + 1}
                          </button>
                        </div>
                      );
                    })}
              </>
            )}
            <Outline sheet={sheet} selection={model.selection?.refused ? undefined : model.selection} kind="selected" deps={`${renderKey}:${position}:${effective}:${textOnly}`} follow={compact} />
            {changed.map((c) => (
              <Outline key={`${position}:${c.surfaceId}:${c.nodeId}`} sheet={sheet} selection={c} kind="flash" deps={`${renderKey}:${position}:${effective}`} />
            ))}
            {inspect && hover ? (
              <div className="xray" style={hover.box} aria-hidden="true">
                <span className="xray-tag">
                  {hover.type} <span>#{hover.nodeId}</span>
                  {hoverPath !== undefined ? <span>{hoverPath || "/"}</span> : null}
                  {hoverNode && hoverNode.status !== "ok" ? <em>{hoverNode.status === "pending" ? "loading" : hoverNode.status}</em> : null}
                </span>
              </div>
            ) : null}
          </div>
          <div className="frame-handle" role="presentation" onPointerDown={drag} title="Drag to resize the preview" />
        </div>
      </div>
      <div className="preview-foot" ref={foot}>{footer}</div>
    </section>
  );
}

function Outline({ sheet, selection, kind, deps, follow = false }: { sheet: RefObject<HTMLDivElement | null>; selection: Selection | undefined; kind: "selected" | "flash"; deps: string; follow?: boolean }) {
  const el = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<Box | undefined>();
  // Glide only when the selection moves; reflows and resizes snap.
  const [glide, setGlide] = useState(false);
  const key = selection ? `${selection.surfaceId}:${selection.nodeId}` : "";
  const prev = useRef(key);
  useLayoutEffect(() => {
    if (prev.current === key) return;
    const had = prev.current !== "";
    prev.current = key;
    if (!had) return;
    setGlide(true);
    const t = setTimeout(() => setGlide(false), 300);
    return () => clearTimeout(t);
  }, [key]);
  useLayoutEffect(() => {
    const root = sheet.current;
    if (!root || !selection) return setBox(undefined);
    const measure = () => setBox(boxOf(root, nodeElement(root, selection)));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(root);
    const target = nodeElement(root, selection);
    for (const child of target?.children ?? []) ro.observe(child);
    // The frame animates its width, and grids reflow when it settles.
    const stage = root.closest(".stage");
    stage?.addEventListener("transitionend", measure);
    // Content can settle a frame later (lazy Markdown, charts).
    const t = setTimeout(measure, 120);
    return () => {
      ro.disconnect();
      stage?.removeEventListener("transitionend", measure);
      clearTimeout(t);
    };
  }, [sheet, selection?.surfaceId, selection?.nodeId, deps]);
  // On a phone the inspector sheet covers the lower half: keep the selected node in view above it.
  useEffect(() => {
    if (follow && box) el.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [follow, key, box !== undefined]);
  if (!box || !selection) return null;
  return <div ref={el} className={`outline ${kind}${glide ? " glide" : ""}`} style={box} aria-hidden="true" />;
}

export function useWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.round(entry?.contentRect.width ?? el.clientWidth)));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, [ref]);
  return width;
}

export function useMedia(query: string): boolean {
  const [matches, setMatches] = useState(() => (typeof window === "undefined" ? false : window.matchMedia(query).matches));
  useEffect(() => {
    const m = window.matchMedia(query);
    const on = () => setMatches(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, [query]);
  return matches;
}
