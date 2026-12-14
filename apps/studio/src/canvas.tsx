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
  actions,
  renderKey,
  onRenderDiagnostic,
  footer,
}: {
  model: Model;
  theme: Theme;
  resolved: "light" | "dark";
  inspect: boolean;
  actions: Record<string, HostAction>;
  renderKey: string;
  onRenderDiagnostic: (d: Diagnostic) => void;
  footer: ReactNode;
}) {
  const [width, setWidth] = useState(0);
  const stage = useRef<HTMLDivElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const stageWidth = useWidth(stage);
  const max = Math.max(320, stageWidth - 48);
  const effective = width === 0 ? max : Math.min(width, max);
  const [hover, setHover] = useState<(Selection & { type: string; box: Box }) | undefined>();
  const { message, scenario, position, steps } = model;
  const status = message ? (message.status === "streaming" ? "Streaming" : message.status === "error" ? "Error" : "Complete") : position === 0 ? "Waiting" : "No message";
  const nodeCount = model.frames.reduce((n, f) => n + Object.keys(f.nodes).length, 0);
  const refused = model.diagnostics.filter((e) => e.d.severity === "error").length;

  const onMove = (e: ReactPointerEvent) => {
    if (!inspect || !sheet.current) return;
    const s = selectionFrom(e.target);
    if (!s) return setHover(undefined);
    const box = boxOf(sheet.current, nodeElement(sheet.current, s));
    setHover(box ? { ...s, box } : undefined);
  };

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
      <div className="preview-head">
        <span className="preview-label">Preview</span>
        <span className="live" data-status={message?.status ?? "none"}>
          <span className="dot" aria-hidden="true" />
          {status}
        </span>
        <span className="stats mono" aria-label="Summary">
          {model.steps.length} events · {model.frames.length} {model.frames.length === 1 ? "surface" : "surfaces"} · {nodeCount} nodes
          {refused > 0 ? <span className="bad"> · {refused} refused</span> : null}
        </span>
        <span className="spacer" />
        <span className="readout mono" aria-live="polite">{effective}px</span>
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
                <span className="typing" aria-hidden="true"><i /><i /><i /></span>
                Waiting for the first event
              </div>
            ) : (
              <ParergonProvider theme={theme} actions={actions} onDiagnostic={onRenderDiagnostic}>
                <ParergonMessage
                  key={renderKey}
                  store={model.store}
                  messageId={scenario.messageId}
                  mode={scenario.mode}
                  {...(scenario.descriptors ? { descriptors: scenario.descriptors } : {})}
                  onDiagnostic={onRenderDiagnostic}
                />
              </ParergonProvider>
            )}
            <Outline sheet={sheet} selection={model.selection} kind="selected" deps={`${renderKey}:${position}:${effective}`} />
            {changed.map((c) => (
              <Outline key={`${position}:${c.surfaceId}:${c.nodeId}`} sheet={sheet} selection={c} kind="flash" deps={`${renderKey}:${position}:${effective}`} />
            ))}
            {inspect && hover ? (
              <div className="xray" style={hover.box} aria-hidden="true">
                <span className="xray-tag">
                  {hover.type} <span>#{hover.nodeId}</span>
                </span>
              </div>
            ) : null}
          </div>
          <div className="frame-handle" role="presentation" onPointerDown={drag} title="Drag to resize the preview" />
        </div>
      </div>
      <div className="preview-foot">{footer}</div>
    </section>
  );
}

function Outline({ sheet, selection, kind, deps }: { sheet: RefObject<HTMLDivElement | null>; selection: Selection | undefined; kind: "selected" | "flash"; deps: string }) {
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
  if (!box || !selection) return null;
  return <div className={`outline ${kind}${glide ? " glide" : ""}`} style={box} aria-hidden="true" />;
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
