"use client";
/**
 * Two components outside the default catalogue: Total, and Statement (a sentence with bound figures).
 *
 * A total you can take apart. Press it and it opens into the rows it is made of; pull one away and
 * the figure is what the rest add up to. Every figure shown, at every moment, is a sum of the host's
 * rows. An entry of its own: hosts that do not use them do not download them.
 */
import { useContext, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { ArrivalContext, useBeforePaint } from "./arrival.js";
import { Figure, ValueOrState } from "./catalog/figure.js";
import { formatCell, formatNumber, formatPoint, noRows, rowsOf, stateOf } from "./catalog/format.js";
import { s } from "./catalog/schema.js";
import { Icon } from "./icons.js";
import type { Catalog, CatalogEntry, ComponentRenderProps } from "./types.js";

/** More bodies than this are too small to take hold of: the smallest are held together as one, and say so. */
const MAX_PARTS = 12;
/** How far a part is pulled before it counts as taken away. */
const AWAY = 44;

interface TotalProps {
  readonly label: string;
  readonly parts: unknown;
  readonly name: string;
  readonly value: string;
  readonly unit?: string;
  /** What one part is called: "month". */
  readonly partWord?: string;
}

interface PartOf {
  readonly key: string;
  readonly name: string;
  readonly value: number;
}

const sum = (parts: readonly PartOf[]) => {
  const total = parts.reduce((n, p) => n + p.value, 0);
  // 0.1 + 0.2 is 0.3 to the person reading it.
  return Number(total.toPrecision(15));
};

/** The rows as parts. What has no value has no part in the total; it is counted, not dropped in silence. */
function partsOf(props: TotalProps): { readonly parts: readonly PartOf[]; readonly empty: number } {
  const rows = rowsOf(props.parts);
  const all = rows.flatMap((row, i): PartOf[] => {
    const value = row[props.value];
    return typeof value === "number" && Number.isFinite(value) ? [{ key: `${i} ${String(row[props.name])}`, name: formatPoint(row[props.name]), value }] : [];
  });
  const empty = rows.length - all.length;
  if (all.length <= MAX_PARTS) return { parts: all, empty };
  const large = new Set([...all].sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).slice(0, MAX_PARTS - 1));
  const rest = all.filter((p) => !large.has(p));
  return { parts: [...all.filter((p) => large.has(p)), { key: "rest", name: `${rest.length} smaller`, value: sum(rest) }], empty };
}

const list = (names: readonly string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

/** Follows the hand, then settles on a spring that starts with the hand's own speed. */
function settle(el: HTMLElement, from: readonly [number, number], speed: readonly [number, number]): () => void {
  let [x, y] = from;
  let [vx, vy] = speed;
  let last = performance.now();
  let frame = 0;
  const tick = (now: number) => {
    // Small equal steps, so a slow frame cannot throw it off.
    for (let t = Math.min(now - last, 64); t > 0; t -= 4) {
      const dt = Math.min(t, 4) / 1000;
      vx += (-320 * x - 28 * vx) * dt;
      vy += (-320 * y - 28 * vy) * dt;
      x += vx * dt;
      y += vy * dt;
    }
    last = now;
    if (Math.abs(x) + Math.abs(y) < 0.3 && Math.abs(vx) + Math.abs(vy) < 4) {
      el.style.translate = "";
      return;
    }
    el.style.translate = `${x}px ${y}px`;
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}

interface Grip {
  readonly el: HTMLElement;
  readonly key: string;
  readonly pointer: number;
  readonly x: number;
  readonly y: number;
  readonly wasOut: boolean;
  /** Where it has been lately, for its speed when let go. */
  trail: (readonly [x: number, y: number, at: number])[];
  moved: boolean;
}

function Total({ props, node, idPrefix }: ComponentRenderProps<TotalProps>) {
  const { parts, empty } = partsOf(props);
  const [open, setOpen] = useState(false);
  const [out, setOut] = useState<ReadonlySet<string>>(new Set());
  const live = useContext(ArrivalContext)?.live === true;
  const id = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  const tray = useRef<HTMLUListElement>(null);
  const grip = useRef<Grip>(undefined);
  const dragged = useRef(false);
  const stop = useRef(new Map<string, () => void>());
  const moves = () => live && typeof Element.prototype.animate === "function" && !matchMedia("(prefers-reduced-motion: reduce)").matches;

  const left = parts.filter((p) => out.has(p.key));
  const kept = parts.filter((p) => !out.has(p.key));
  const total = sum(kept);
  const most = Math.max(...parts.map((p) => Math.abs(p.value)), 0);
  const word = props.partWord ?? "part";
  const made = `${parts.length} ${word}${parts.length === 1 ? "" : "s"}`;

  // The parts come out of the figure, each on its own way, and go back where the figure stands.
  const was = useRef(open);
  useBeforePaint(() => {
    const opened = open && !was.current;
    was.current = open;
    const from = toggle.current?.getBoundingClientRect();
    if (!opened || !from || !moves()) return;
    [...(tray.current?.children ?? [])].forEach((li, i) => {
      const el = li.firstElementChild as HTMLElement;
      const to = el.getBoundingClientRect();
      const dx = from.left + Math.min(from.width, 200) / 2 - (to.left + to.width / 2);
      const dy = from.top + from.height / 2 - (to.top + to.height / 2);
      el.animate([{ transform: `translate(${dx}px, ${dy}px) scale(0.4)`, opacity: 0 }, { opacity: 1, offset: 0.35 }, { transform: "none" }], { duration: 460, delay: i * 22, easing: "cubic-bezier(0.2, 1.1, 0.3, 1)", fill: "backwards" });
    });
  }, [open]);

  const put = (key: string, away: boolean) =>
    setOut((old) => {
      if (old.has(key) === away) return old;
      const next = new Set(old);
      if (away) next.add(key);
      else next.delete(key);
      return next;
    });
  const close = () => {
    setOpen(false);
    setOut(new Set());
    toggle.current?.focus();
  };

  const down = (e: PointerEvent<HTMLButtonElement>, part: PartOf) => {
    if (e.button > 0 || grip.current) return;
    stop.current.get(part.key)?.();
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    grip.current = { el, key: part.key, pointer: e.pointerId, x: e.clientX, y: e.clientY, wasOut: out.has(part.key), trail: [[e.clientX, e.clientY, e.timeStamp]], moved: false };
  };
  const move = (e: PointerEvent) => {
    const g = grip.current;
    if (!g || e.pointerId !== g.pointer) return;
    const [x, y] = [e.clientX - g.x, e.clientY - g.y];
    if (!g.moved && Math.hypot(x, y) < 5) return;
    g.moved = true;
    g.el.dataset["held"] = "";
    g.el.style.translate = `${x}px ${y}px`;
    g.trail = [...g.trail.slice(-4), [e.clientX, e.clientY, e.timeStamp]];
    // The figure answers while the part is still in the hand.
    put(g.key, Math.hypot(x, y) > AWAY ? !g.wasOut : g.wasOut);
  };
  const up = (e: PointerEvent) => {
    const g = grip.current;
    if (!g || e.pointerId !== g.pointer) return;
    grip.current = undefined;
    delete g.el.dataset["held"];
    if (!g.moved) return;
    // The click that follows a drag is the end of the drag, not a press.
    dragged.current = true;
    setTimeout(() => (dragged.current = false), 0);
    const [x0, y0, t0] = g.trail[0]!;
    const dt = Math.max(8, e.timeStamp - t0) / 1000;
    if (e.type === "pointercancel") put(g.key, g.wasOut);
    if (moves()) stop.current.set(g.key, settle(g.el, [e.clientX - g.x, e.clientY - g.y], [(e.clientX - x0) / dt, (e.clientY - y0) / dt]));
    else g.el.style.translate = "";
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      close();
      return;
    }
    const all = [...(tray.current?.querySelectorAll("button") ?? [])];
    const at = all.indexOf(e.target as HTMLButtonElement);
    const rtl = tray.current !== null && getComputedStyle(tray.current).direction === "rtl";
    const step = { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1, ArrowDown: 1, ArrowUp: -1 }[e.key];
    const next = e.key === "Home" ? 0 : e.key === "End" ? all.length - 1 : step === undefined ? -1 : (at + step + all.length) % all.length;
    if (at < 0 || next < 0) return;
    e.preventDefault();
    all[next]!.focus();
  };

  const without = left.length === 0 ? "" : `without ${list(left.map((p) => p.name))}`;
  if (parts.length === 0) {
    return (
      <div className="prg-kpi prg-total">
        <div className="prg-kpi-label">{props.label}</div>
        <div className="prg-kpi-value">
          <span className="prg-value-state">{noRows(node, "/parts", "No value")}</span>
        </div>
      </div>
    );
  }
  return (
    <div className="prg-kpi prg-total" role="group" aria-labelledby={`${idPrefix}-l`} data-open={open || undefined}>
      <div className="prg-kpi-label" id={`${idPrefix}-l`}>
        {props.label}
        {without ? <span className="prg-total-without"> {without}</span> : null}
      </div>
      <button ref={toggle} type="button" className="prg-total-figure" aria-expanded={open} aria-controls={id} disabled={parts.length < 2} onClick={() => (open ? close() : setOpen(true))}>
        <span className="prg-kpi-value">{kept.length === 0 ? <span className="prg-value-state">Nothing left to add up</span> : <Figure value={total} unit={props.unit} />}</span>
        {parts.length < 2 ? null : (
          <span className="prg-total-made">
            <Icon name={open ? "cross" : "plus"} />
            <span>{open ? "Put back" : made}</span>
          </span>
        )}
      </button>
      <ul id={id} ref={tray} className="prg-total-parts" hidden={!open} aria-label={`What ${props.label} is made of`} onKeyDown={onKey}>
        {open
          ? parts.map((p) => (
              <li key={p.key} style={{ "--prg-weight": most > 0 ? Math.abs(p.value) / most : 0 } as CSSProperties}>
                <button type="button" aria-pressed={!out.has(p.key)} data-negative={p.value < 0 || undefined} onPointerDown={(e) => down(e, p)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={() => dragged.current || put(p.key, !out.has(p.key))}>
                  <span>{p.name}</span>
                  <strong>{formatNumber(p.value, props.unit)}</strong>
                </button>
              </li>
            ))
          : null}
      </ul>
      {open ? (
        <p className="prg-total-hint">
          Pull a {word} away, or press it, to see the total without it.
          {empty > 0 ? ` ${empty} without a value ${empty === 1 ? "is" : "are"} not counted.` : ""}
        </p>
      ) : null}
      <span className="prg-sr" role="status">
        {without && kept.length > 0 ? `${formatNumber(total, props.unit)} ${without}` : ""}
      </span>
    </div>
  );
}

const entry: CatalogEntry<never> = {
  definition: {
    type: "Total",
    role: "data",
    description: "A sum the reader can take apart. parts: the rows it adds up; name and value: the fields that name and measure each one.",
    props: s.object({ label: s.string(), parts: s.array(s.any()).optional(), name: s.string(), value: s.string(), unit: s.string().optional(), partWord: s.string().optional() }),
    bindable: ["parts"],
    requiresBinding: ["parts"],
    a11y: { nameProp: "label" },
  },
  component: Total as never,
};

/** What a filter and a select leave when they leave one thing: the region of the one row that matches. */
function one(value: unknown): unknown {
  if (!Array.isArray(value)) return value;
  const fields = value.length === 1 && typeof value[0] === "object" && value[0] !== null ? Object.values(value[0] as object) : [];
  return fields.length === 1 ? fields[0] : undefined;
}

/** A sentence whose figures are the host's: "Revenue came to {revenue}." They change with the cards around it. */
function Statement({ props, node }: ComponentRenderProps<{ text: string; values?: Record<string, unknown>; units?: Record<string, string> }>) {
  return (
    <p className="prg-text prg-statement">
      {props.text.split(/\{(\w+)\}/).map((part, i) => {
        if (i % 2 === 0) return part;
        const value = one(props.values?.[part]);
        return <strong key={i}>{typeof value === "string" ? formatCell(value) : <ValueOrState value={value} state={value === undefined ? "missing" : stateOf(node, `/values/${part}`)} unit={props.units?.[part]} />}</strong>;
      })}
    </p>
  );
}

const statement: CatalogEntry<never> = {
  definition: {
    type: "Statement",
    role: "text",
    description: "A sentence with figures from the data. text holds {names}; values binds each name; units may give each a unit.",
    props: s.object({ text: s.string(), values: s.any().optional(), units: s.any().optional() }),
    bindable: ["values"],
    requiresBindings: ["values"],
  },
  component: Statement as never,
};

/** Add to your catalog: `{ ...defaultCatalog, ...extraCatalog }`. */
export const extraCatalog: Catalog = Object.freeze({ Total: entry, Statement: statement });
