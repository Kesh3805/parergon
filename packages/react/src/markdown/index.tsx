"use client";
/**
 * Markdown renderer (P01), loaded lazily. Pipeline: remark (GFM, math) → hast → rehype-sanitize →
 * React elements via hast-util-to-jsx-runtime. Raw HTML is dropped; no innerHTML anywhere.
 * Streaming cost is linear: text is split into top-level blocks and only changed blocks re-parse.
 */
import { checkUrl, DEFAULT_LIMITS, type UrlPolicy } from "@parergon/core";
import { goTo, loadMath, markdownBlocks, mathReady, parseBlock, placeOf, placesIn, splitBlocks, tableName, type Places, type Block as MarkdownBlock } from "@parergon/markdown";
import { toJsxRuntime, type Components } from "hast-util-to-jsx-runtime";
import { isValidElement, memo, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Fragment, jsx, jsxs } from "react/jsx-runtime";
import { CodeFrame } from "../code.js";
import { useParergon } from "../provider.js";
import { WithinContext } from "../within.js";

export { splitBlocks };

function useUrlPolicy(): UrlPolicy | undefined {
  return useParergon().policy.url;
}

function makeComponents(policy: UrlPolicy | undefined, places: Places, root: string): Partial<Components> {
  return {
    a: ({ href, children }) => {
      const place = placeOf(href, places);
      if (place !== undefined)
        return (
          <a
            href={href}
            onClick={(e) => {
              if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
              // The app's own addresses may be after the #.
              e.preventDefault();
              goTo(e.currentTarget.closest(root), place);
            }}
          >
            {children}
          </a>
        );
      const ok = typeof href === "string" && checkUrl(href, policy, DEFAULT_LIMITS).ok;
      return ok ? (
        <a href={href} rel="noopener noreferrer nofollow" target="_blank">
          {children}
        </a>
      ) : (
        <span className="prg-link-blocked">{children}</span>
      );
    },
    img: ({ src, alt }) => {
      // No external media requests unless the host allowlisted origins (PRD §7, threat model T8).
      const allowed = (policy?.origins?.length ?? 0) > 0 && typeof src === "string" && checkUrl(src, policy, DEFAULT_LIMITS).ok;
      return allowed ? <img src={src} alt={alt ?? ""} loading="lazy" /> : <span className="prg-image-blocked">{alt ? `[image: ${alt}]` : "[image]"}</span>;
    },
    table: ({ children, node }) => (
      <div className="prg-scroll" tabIndex={0} role="region" aria-label={tableName(node!)}>
        <table>{children}</table>
      </div>
    ),
    // GFM task items: give the read-only checkbox a real name instead of "on".
    input: ({ type, checked }) =>
      type === "checkbox" ? <input type="checkbox" checked={checked === true} disabled aria-label={checked ? "Done" : "Not done"} /> : null,
    pre: ({ children }) => {
      const className: unknown = isValidElement<{ className?: unknown }>(children) ? children.props.className : undefined;
      return <CodeFrame language={typeof className === "string" ? /language-([\w+-]+)/.exec(className)?.[1] : undefined}>{children}</CodeFrame>;
    },
  };
}

function render(block: MarkdownBlock, katex: boolean, components: Partial<Components>): ReactNode {
  return toJsxRuntime(parseBlock(katex ? block : { ...block, math: false }), { Fragment, jsx, jsxs, components, passKeys: true, passNode: true });
}

const Block = memo(function Block({ text, math, katex, components }: { readonly text: string; readonly math: boolean; readonly katex: boolean; readonly components: Partial<Components> }) {
  try {
    return <>{render({ text, math }, katex, components)}</>;
  } catch {
    return <div className="prg-plain">{text}</div>;
  }
});

export function Markdown({ text, streaming }: { readonly text: string; readonly streaming: boolean }) {
  const policy = useUrlPolicy();
  const within = useContext(WithinContext);
  const places = placesIn(within ?? [text]);
  // The same places are the same links, however often the text grows.
  const key = JSON.stringify([...places]);
  const root = within ? ".prg-message" : ".prg-markdown";
  const components = useMemo(() => makeComponents(policy, new Map(JSON.parse(key) as [string, number][]), root), [policy, key, root]);
  const blocks = markdownBlocks(text, streaming);
  const hasMath = blocks.some((b) => b.math);
  const [katexReady, setKatexReady] = useState(mathReady);
  useEffect(() => {
    if (hasMath && !katexReady) {
      let live = true;
      loadMath().then(
        () => live && setKatexReady(true),
        () => undefined,
      );
      return () => {
        live = false;
      };
    }
    return undefined;
  }, [hasMath, katexReady]);
  return (
    // Streaming to settled (ADR-042): finished blocks are memoized and keep their nodes; styles.css
    // fades a block in only when it is inserted under data-streaming, so settling animates nothing.
    <div className="prg-markdown" data-streaming={streaming || undefined}>
      {blocks.map((block, i) => (
        <Block key={i} text={block.text} math={block.math} katex={block.math && katexReady} components={components} />
      ))}
    </div>
  );
}
