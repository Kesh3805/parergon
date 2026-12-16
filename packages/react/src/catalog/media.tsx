import { checkUrl, DEFAULT_LIMITS } from "@parergon/core";
import { Icon } from "../icons.js";
import { useParergon } from "../provider.js";
import type { CatalogEntry, ComponentRenderProps } from "../types.js";
import { Titled } from "./figure.js";
import { formatCell, formatPoint, rowsOf } from "./format.js";
import { s } from "./schema.js";

type P<T> = ComponentRenderProps<T>;

/** Images load only from host-allowlisted origins; otherwise the alt text is shown (threat model T8). */
function Image({ props }: P<{ src: string; alt: string; caption?: string; size?: "small" | "medium" }>) {
  const { policy } = useParergon();
  const allowed = (policy.url?.origins?.length ?? 0) > 0 && typeof props.src === "string" && checkUrl(props.src, policy.url, DEFAULT_LIMITS).ok;
  return (
    <figure className="prg-image" data-size={props.size}>
      {allowed ? <img src={props.src} alt={props.alt} loading="lazy" /> : <div className="prg-image-blocked">{props.alt ? `[image: ${props.alt}]` : "[image]"}</div>}
      {props.caption ? <figcaption>{props.caption}</figcaption> : null}
    </figure>
  );
}

function Checklist({ props, idPrefix }: P<{ title?: string; items: unknown; labelKey: string; doneKey: string }>) {
  const items = rowsOf(props.items);
  const done = items.filter((i) => i[props.doneKey] === true).length;
  return (
    <Titled kind="checklist" title={props.title} idPrefix={idPrefix} count={`${done}/${items.length}`}>
      <ul>
        {items.map((item, i) => {
          const isDone = item[props.doneKey] === true;
          return (
            <li key={i} data-done={isDone}>
              <Icon name={isDone ? "success" : "todo"} />
              <span>
                {formatCell(item[props.labelKey])}
                <span className="prg-sr">{isDone ? " (done)" : " (not done)"}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </Titled>
  );
}

function Timeline({ props, idPrefix }: P<{ title?: string; items: unknown; labelKey: string; dateKey: string }>) {
  const items = rowsOf(props.items);
  return (
    <Titled kind="timeline" title={props.title} idPrefix={idPrefix}>
      <ol>
        {items.map((item, i) => {
          const date = item[props.dateKey];
          return (
            <li key={i}>
              {typeof date === "string" ? <time dateTime={date}>{formatPoint(date)}</time> : <span>{formatCell(date)}</span>}
              <span className="prg-timeline-label">{formatCell(item[props.labelKey])}</span>
            </li>
          );
        })}
      </ol>
    </Titled>
  );
}

export const mediaEntries: Record<string, CatalogEntry<never>> = {
  Image: {
    definition: { type: "Image", role: "media", props: s.object({ src: s.string(), alt: s.string(), caption: s.string().optional(), size: s.literal("small", "medium").optional() }), urlProps: ["src"], bindable: ["src"], allowBoundUrl: true, a11y: { nameProp: "alt", requiresTextAlternative: true } },
    component: Image as never,
    fallbackText: ((p: { alt: string }) => p.alt) as never,
  },
  Checklist: {
    definition: { type: "Checklist", role: "planning", props: s.object({ title: s.string().optional(), items: s.array(s.any()), labelKey: s.string(), doneKey: s.string() }), bindable: ["items"], requiresBinding: ["items"] },
    component: Checklist as never,
  },
  Timeline: {
    definition: { type: "Timeline", role: "planning", props: s.object({ title: s.string().optional(), items: s.array(s.any()), labelKey: s.string(), dateKey: s.string() }), bindable: ["items"], requiresBinding: ["items"] },
    component: Timeline as never,
  },
};
