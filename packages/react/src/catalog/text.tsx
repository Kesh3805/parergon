import { checkUrl, DEFAULT_LIMITS } from "@parergon/core";
import { useParergon } from "../provider.js";
import type { CatalogEntry, ComponentRenderProps } from "../types.js";
import { s } from "./schema.js";

type P<T> = ComponentRenderProps<T>;

function MarkdownBlock({ props }: P<{ text: string }>) {
  const { Markdown } = useParergon();
  return <Markdown text={props.text} streaming={false} />;
}

function Heading({ props }: P<{ text: string; level?: 2 | 3 | 4 }>) {
  const Tag = (`h${props.level ?? 3}`) as "h2" | "h3" | "h4";
  return <Tag className="prg-heading">{props.text}</Tag>;
}

function Text({ props }: P<{ text: string; tone?: "default" | "muted" | "strong" }>) {
  return (
    <p className="prg-text" data-tone={props.tone ?? "default"}>
      {props.text}
    </p>
  );
}

function Callout({ props }: P<{ title?: string; text: string; tone?: "info" | "success" | "warning" | "danger" }>) {
  const tone = props.tone ?? "info";
  return (
    <aside className="prg-callout" data-tone={tone} role={tone === "danger" || tone === "warning" ? "note" : undefined}>
      {props.title ? <strong className="prg-callout-title">{props.title}</strong> : null}
      <span>{props.text}</span>
    </aside>
  );
}

function Citation({ props }: P<{ label: string; href?: string; source?: string }>) {
  const { policy } = useParergon();
  const safe = props.href !== undefined && checkUrl(props.href, policy.url, DEFAULT_LIMITS).ok;
  return (
    <cite className="prg-citation">
      {safe ? (
        <a href={props.href} rel="noopener noreferrer nofollow" target="_blank">
          {props.label}
        </a>
      ) : (
        props.label
      )}
      {props.source ? <span className="prg-citation-source">, {props.source}</span> : null}
    </cite>
  );
}

function CodeBlock({ props, idPrefix }: P<{ code: string; language?: string; title?: string }>) {
  return (
    <figure className="prg-codeblock">
      {props.title ? <figcaption id={`${idPrefix}-c`}>{props.title}</figcaption> : null}
      <pre className="prg-code" tabIndex={0} aria-labelledby={props.title ? `${idPrefix}-c` : undefined} data-language={props.language}>
        <code>{props.code}</code>
      </pre>
    </figure>
  );
}

const tone = (...v: string[]) => s.literal(...v).optional();

export const textEntries: Record<string, CatalogEntry<never>> = {
  Markdown: {
    definition: { type: "Markdown", role: "text", props: s.object({ text: s.string() }), bindable: ["text"] },
    component: MarkdownBlock as never,
    fallbackText: ((p: { text: string }) => p.text) as never,
  },
  Heading: {
    definition: { type: "Heading", role: "text", props: s.object({ text: s.string(), level: s.literal(2, 3, 4).optional() }), bindable: ["text"] },
    component: Heading as never,
    fallbackText: ((p: { text: string }) => p.text) as never,
  },
  Text: {
    definition: { type: "Text", role: "text", props: s.object({ text: s.string(), tone: tone("default", "muted", "strong") }), bindable: ["text"] },
    component: Text as never,
    fallbackText: ((p: { text: string }) => p.text) as never,
  },
  Callout: {
    definition: { type: "Callout", role: "text", props: s.object({ title: s.string().optional(), text: s.string(), tone: tone("info", "success", "warning", "danger") }) },
    component: Callout as never,
    fallbackText: ((p: { title?: string; text: string }) => [p.title, p.text].filter(Boolean).join(": ")) as never,
  },
  Citation: {
    definition: { type: "Citation", role: "text", props: s.object({ label: s.string(), href: s.string().optional(), source: s.string().optional() }), urlProps: ["href"] },
    component: Citation as never,
    fallbackText: ((p: { label: string }) => p.label) as never,
  },
  CodeBlock: {
    definition: { type: "CodeBlock", role: "text", props: s.object({ code: s.string(), language: s.string().optional(), title: s.string().optional() }), bindable: ["code"] },
    component: CodeBlock as never,
    fallbackText: ((p: { code: string }) => p.code) as never,
  },
};
