/** Inspect overlays for rendered answers: hit-testing, node boxes and the selection outline. */
import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { Selection } from "./model.js";

export type Box = { top: number; left: number; width: number; height: number };

export function nodeElement(root: HTMLElement, s: Selection): Element | null {
  const surface = root.querySelector(`[data-surface="${CSS.escape(s.surfaceId)}"]`);
  return (surface ?? root).querySelector(`[data-prg-node="${CSS.escape(s.nodeId)}"]`);
}

/** Node wrappers are display: contents, so measure the union of their children. */
export function boxOf(root: HTMLElement, el: Element | null): Box | undefined {
  if (!el) return undefined;
  const rects = [...el.children].map((c) => c.getBoundingClientRect()).filter((r) => r.width > 0 || r.height > 0);
  if (rects.length === 0) return undefined;
  const base = root.getBoundingClientRect();
  const top = Math.min(...rects.map((r) => r.top));
  const left = Math.min(...rects.map((r) => r.left));
  return { top: top - base.top + root.scrollTop, left: left - base.left, width: Math.max(...rects.map((r) => r.right)) - left, height: Math.max(...rects.map((r) => r.bottom)) - top };
}

export function selectionFrom(target: EventTarget | null): (Selection & { type: string }) | undefined {
  if (!(target instanceof Element)) return undefined;
  const node = target.closest("[data-prg-node]");
  const surface = node?.closest("[data-surface]");
  const nodeId = node?.getAttribute("data-prg-node");
  const surfaceId = surface?.getAttribute("data-surface");
  if (!nodeId || !surfaceId) return undefined;
  return { nodeId, surfaceId, type: node?.getAttribute("data-prg-type") ?? "" };
}

export function Outline({ sheet, selection, kind, deps, follow = false }: { sheet: RefObject<HTMLDivElement | null>; selection: Selection | undefined; kind: "selected" | "flash" | "peek"; deps: string; follow?: boolean }) {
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
    // Layout can settle after a transition (panel resize, arriving nodes).
    const stage = root.closest(".chat-log");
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
    const log = el.current?.closest<HTMLElement>(".chat-log");
    if (follow && box && el.current && log) {
      const top = el.current.getBoundingClientRect().top - log.getBoundingClientRect().top + log.scrollTop - 16;
      log.scrollTo({ top, behavior: "smooth" });
    }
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

/** Whether a strip that scrolls sideways has more before and after what it shows. */
export function useMore(strip: RefObject<HTMLElement | null>): { start: boolean; end: boolean } {
  const [more, setMore] = useState({ start: false, end: false });
  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const check = () => {
      const start = el.scrollLeft > 2;
      const end = el.scrollLeft + el.clientWidth < el.scrollWidth - 2;
      setMore((was) => (was.start === start && was.end === end ? was : { start, end }));
    };
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    el.addEventListener("scroll", check, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener("scroll", check);
    };
  }, [strip]);
  return more;
}
