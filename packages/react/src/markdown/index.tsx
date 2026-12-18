"use client";
/**
 * Markdown renderer (P01), loaded lazily. Pipeline: remark (GFM, math) → hast → rehype-sanitize →
 * React elements via hast-util-to-jsx-runtime. Raw HTML is dropped; no innerHTML anywhere.
 * Streaming cost is linear: text is split into top-level blocks and only changed blocks re-parse.
 */
import { checkUrl, DEFAULT_LIMITS, displayableText, type UrlPolicy } from "@parergon/core";
import type { Root } from "hast";
import { toJsxRuntime, type Components } from "hast-util-to-jsx-runtime";
import { isValidElement, memo, useEffect, useMemo, useState, type ReactNode } from "react";
import { Fragment, jsx, jsxs } from "react/jsx-runtime";
import rehypeSanitize, { defaultSchema, type Options as SanitizeSchema } from "rehype-sanitize";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified, type Processor } from "unified";
import { CodeFrame } from "../code.js";
import { useParergon } from "../provider.js";
import { readDollars } from "./dollars.js";

const schema: SanitizeSchema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    code: [...(defaultSchema.attributes?.["code"] ?? []), ["className", /^language-[\w+-]+$/, "math-inline", "math-display"]],
  },
};

type HastProcessor = Processor<any, any, any, Root, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const baseProcessor = unified().use(remarkParse).use(remarkGfm).use(remarkMath).use(remarkRehype).use(rehypeSanitize, schema) as unknown as HastProcessor;

// MathML output needs no stylesheet or fonts, and every current browser renders it.
let katexProcessor: HastProcessor | undefined;
let katexLoading: Promise<void> | undefined;
function loadKatex(): Promise<void> {
  katexLoading ??= import("rehype-katex").then((m) => {
    katexProcessor = unified().use(remarkParse).use(remarkGfm).use(remarkMath).use(remarkRehype).use(rehypeSanitize, schema).use(m.default, { trust: false, strict: "ignore", output: "mathml" }) as unknown as HastProcessor;
  });
  return katexLoading;
}

const LIST_ITEM = /^ {0,3}(?:[-*+]|\d{1,9}[.)])\s/;
/** A link definition ("[1]: https://…"). Footnotes ("[^1]: …") are not definitions. */
const DEFINITION = /^ {0,3}\[(?!\^)[^\]]+\]:\s*\S+.*$/gm;

/** Splits text into top-level blocks at blank lines outside fenced code, $$ math and lists. */
export function splitBlocks(text: string): string[] {
  const lines = text.split("\n");
  const blocks: string[] = [];
  let current: string[] = [];
  let fence: string | undefined;
  let math = false;
  let blank = 0;
  for (const line of lines) {
    const trimmed = line.trimStart();
    const fenceMatch = /^(`{3,}|~{3,})/.exec(trimmed);
    if (fence === undefined && fenceMatch) fence = fenceMatch[1]![0]!.repeat(fenceMatch[1]!.length);
    else if (fence !== undefined && fenceMatch && fenceMatch[1]!.startsWith(fence)) fence = undefined;
    else if (fence === undefined && trimmed.startsWith("$$")) math = trimmed.length > 2 && trimmed.endsWith("$$") ? math : !math;
    if (line.trim() === "" && fence === undefined && !math) {
      if (current.length > 0) blank += 1;
      continue;
    }
    if (blank > 0) {
      // A blank line inside a list does not end it: more items, or indented text, still belong to it.
      const continues = LIST_ITEM.test(current[0]!) && (LIST_ITEM.test(line) || /^\s{2,}/.test(line));
      if (continues) current.push(...Array<string>(blank).fill(""));
      else {
        blocks.push(current.join("\n"));
        current = [];
      }
      blank = 0;
    }
    current.push(line);
  }
  if (current.length > 0) blocks.push(current.join("\n"));
  // remark-math reads "$$x$$" on one line as inline; alone in its block it is meant as a display formula.
  return blocks.map((b) => b.replace(/^ {0,3}\$\$([^$\n]+)\$\$\s*$/, "$$$$\n$1\n$$$$"));
}

function useUrlPolicy(): UrlPolicy | undefined {
  return useParergon().policy.url;
}

function makeComponents(policy: UrlPolicy | undefined): Partial<Components> {
  return {
    a: ({ href, children }) => {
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
    table: ({ children }) => (
      <div className="prg-scroll" tabIndex={0} role="region" aria-label="Table">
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

function render(block: string, processor: HastProcessor, components: Partial<Components>): ReactNode {
  const tree = processor.runSync(processor.parse(block)) as Root;
  return toJsxRuntime(tree, { Fragment, jsx, jsxs, components, passKeys: true });
}

const Block = memo(function Block({ text, katex, components }: { readonly text: string; readonly katex: boolean; readonly components: Partial<Components> }) {
  try {
    return <>{render(text, katex && katexProcessor ? katexProcessor : baseProcessor, components)}</>;
  } catch {
    return <div className="prg-plain">{text}</div>;
  }
});

export function Markdown({ text, streaming }: { readonly text: string; readonly streaming: boolean }) {
  const policy = useUrlPolicy();
  const components = useMemo(() => makeComponents(policy), [policy]);
  const visible = displayableText(text, streaming);
  // Blocks parse alone, so one that uses [text][1] is given the definitions found elsewhere.
  const definitions = visible.match(DEFINITION)?.join("\n");
  const blocks = splitBlocks(visible).map((b) => readDollars(definitions && b.includes("[") ? `${b}\n\n${definitions}` : b));
  const hasMath = blocks.some((b) => b.math);
  const [katexReady, setKatexReady] = useState(katexProcessor !== undefined);
  useEffect(() => {
    if (hasMath && !katexReady) {
      let live = true;
      loadKatex().then(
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
        <Block key={i} text={block.text} katex={block.math && katexReady} components={components} />
      ))}
    </div>
  );
}
