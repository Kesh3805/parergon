import { useRef, type CSSProperties, type KeyboardEvent } from "react";
import { usePillSlide } from "../motion.js";
import type { CatalogEntry, ComponentRenderProps } from "../types.js";
import { s } from "./schema.js";

type P<T> = ComponentRenderProps<T>;
const gap = () => s.literal("sm", "md", "lg").optional();

function Stack({ props, children }: P<{ gap?: "sm" | "md" | "lg" }>) {
  return (
    <div className="prg-stack" data-gap={props.gap ?? "md"}>
      {children}
    </div>
  );
}

function Row({ props, children }: P<{ gap?: "sm" | "md" | "lg"; align?: "start" | "center" | "end"; justify?: "start" | "center" | "end" | "between" }>) {
  return (
    <div className="prg-row" data-gap={props.gap ?? "md"} data-align={props.align ?? "start"} data-justify={props.justify}>
      {children}
    </div>
  );
}

function Grid({ props, children }: P<{ columns?: number; lead?: boolean }>) {
  const columns = Math.min(Math.max(Math.round(props.columns ?? 0), 0), 6);
  return (
    <div className="prg-grid" data-columns={columns || undefined} data-lead={props.lead || undefined} style={columns ? ({ "--prg-columns": columns } as CSSProperties) : undefined}>
      {children}
    </div>
  );
}

function Card({ props, children, idPrefix }: P<{ title?: string }>) {
  return (
    <section className="prg-card" aria-labelledby={props.title ? `${idPrefix}-h` : undefined}>
      {props.title ? (
        <h3 className="prg-card-title" id={`${idPrefix}-h`}>
          {props.title}
        </h3>
      ) : null}
      {children}
    </section>
  );
}

function Section({ props, children, idPrefix }: P<{ title?: string }>) {
  return (
    <section className="prg-section" aria-labelledby={props.title ? `${idPrefix}-h` : undefined}>
      {props.title ? (
        <h3 className="prg-section-title" id={`${idPrefix}-h`}>
          {props.title}
        </h3>
      ) : null}
      {children}
    </section>
  );
}

/** WAI-ARIA tabs: roving tabindex, arrow/Home/End keys. Selection lives in local state when stateKey is set. */
function Tabs({ props, children, state, idPrefix }: P<{ labels: string[]; stateKey?: string; defaultValue?: number }>) {
  const key = props.stateKey ?? `${idPrefix}-tab`;
  const raw = state.get(key);
  const count = Math.min(props.labels.length, children.length);
  const selected = Math.trunc(typeof raw === "number" && raw >= 0 && raw < count ? raw : Math.min(Math.max(props.defaultValue ?? 0, 0), Math.max(count - 1, 0)));
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const list = useRef<HTMLDivElement>(null);
  usePillSlide(list, selected);
  const select = (i: number) => {
    state.set(key, i);
    refs.current[i]?.focus();
  };
  const onKey = (e: KeyboardEvent<HTMLElement>) => {
    const ahead = getComputedStyle(e.currentTarget).direction === "rtl" ? "ArrowLeft" : "ArrowRight";
    const next = e.key === ahead ? (selected + 1) % count : e.key === "ArrowLeft" || e.key === "ArrowRight" ? (selected - 1 + count) % count : e.key === "Home" ? 0 : e.key === "End" ? count - 1 : -1;
    if (next >= 0) {
      e.preventDefault();
      select(next);
    }
  };
  return (
    <div className="prg-tabs">
      <div ref={list} role="tablist" aria-label="Views" className="prg-tablist" onKeyDown={onKey}>
        {props.labels.slice(0, count).map((label, i) => (
          <button
            key={i}
            ref={(el) => {
              refs.current[i] = el;
            }}
            role="tab"
            type="button"
            id={`${idPrefix}-t${i}`}
            aria-selected={i === selected}
            aria-controls={`${idPrefix}-p${i}`}
            tabIndex={i === selected ? 0 : -1}
            onClick={() => select(i)}
          >
            {label}
          </button>
        ))}
      </div>
      {children.slice(0, count).map((child, i) => (
        <div key={i} role="tabpanel" id={`${idPrefix}-p${i}`} aria-labelledby={`${idPrefix}-t${i}`} hidden={i !== selected} tabIndex={0}>
          {child}
        </div>
      ))}
    </div>
  );
}

/** Native disclosure: keyboard and screen-reader support built in. */
function Accordion({ props, children }: P<{ title: string; open?: boolean }>) {
  return (
    <details className="prg-accordion" open={props.open ?? false}>
      <summary>{props.title}</summary>
      <div className="prg-accordion-body">{children}</div>
    </details>
  );
}

function Divider() {
  return <hr className="prg-divider" />;
}

const container = (type: string, schema: ReturnType<typeof s.object>, component: unknown): CatalogEntry<never> => ({
  definition: { type, role: "layout", props: schema, children: "any", bindable: [] },
  component: component as never,
});

export const layoutEntries: Record<string, CatalogEntry<never>> = {
  Stack: container("Stack", s.object({ gap: gap() }), Stack),
  Row: container("Row", s.object({ gap: gap(), align: s.literal("start", "center", "end").optional(), justify: s.literal("start", "center", "end", "between").optional() }), Row),
  Grid: container("Grid", s.object({ columns: s.number().optional(), lead: s.boolean().optional() }), Grid),
  Card: container("Card", s.object({ title: s.string().optional() }), Card),
  Section: container("Section", s.object({ title: s.string().optional() }), Section),
  Tabs: {
    definition: { type: "Tabs", role: "layout", props: s.object({ labels: s.array(s.string()), stateKey: s.string().optional(), defaultValue: s.number().optional() }), children: "any" },
    component: Tabs as never,
    fallbackText: ((p: { labels: string[] }) => p.labels.join(", ")) as never,
  },
  Accordion: container("Accordion", s.object({ title: s.string(), open: s.boolean().optional() }), Accordion),
  Divider: { definition: { type: "Divider", role: "layout", props: s.object({}) }, component: Divider as never },
};
