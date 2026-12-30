/**
 * Markdown for any renderer. Pipeline: remark (GFM, maths) → hast → rehype-sanitize. Raw HTML is
 * never drawn as HTML (html.ts reads the few tags that set words, the rest is text); a renderer turns the tree it gets into elements, never into innerHTML.
 * Streaming costs what changed: text is split into top-level blocks and only a changed block parses.
 * Maths (KaTeX, MathML output) loads only when a block holds some.
 */
import { displayableText } from "@parergon/core";
import type { Element, ElementContent, Root } from "hast";
import { find, html } from "property-information";
import rehypeSanitize, { defaultSchema, type Options as SanitizeSchema } from "rehype-sanitize";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype, { type Options as RehypeOptions } from "remark-rehype";
import { unified, type Processor } from "unified";
import { readBackslashes } from "./backslashes.js";
import { readHtml } from "./html.js";
import { readMath } from "./math-syntax.js";
import { readDollars } from "./dollars.js";

export { readDollars } from "./dollars.js";
export type { Element, ElementContent, Root, RootContent, Text } from "hast";

const schema: SanitizeSchema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    code: [...(defaultSchema.attributes?.["code"] ?? []), ["className", /^language-[\w+-]+$/, "math-inline", "math-display"]],
  },
};

type HastProcessor = Processor<any, any, any, Root, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const mark = (label: string): Element => ({ type: "element", tagName: "sup", properties: {}, children: [{ type: "text", value: label }] });
/**
 * A block parses alone, so a footnote cannot be numbered or gathered at the end. It keeps the name the answer gave it, and
 * the note stands where the answer put it. An empty one was added by `withDefinitions` and is only there for the mark.
 */
const toHtml: RehypeOptions = {
  allowDangerousHtml: true,
  handlers: {
    footnoteReference: (_, node: { label?: string; identifier: string }) => mark(node.label ?? node.identifier),
    footnoteDefinition: (state, node: { label?: string; identifier: string; children: unknown[] }) => {
      if (node.children.length === 0) return undefined;
      const notes = state.all(node as Parameters<typeof state.all>[0]) as ElementContent[];
      const first = notes[0]!;
      const label = [mark(node.label ?? node.identifier), { type: "text" as const, value: " " }];
      if (first.type === "element" && first.tagName === "p") first.children.unshift(...label);
      else notes.unshift({ type: "element", tagName: "p", properties: {}, children: label });
      return notes;
    },
  },
};

interface TableNode { readonly type: string; align?: (string | null)[] | null; readonly children?: readonly TableNode[] }
/** Every row is made as wide as the widest, so one wide row among many could ask for far more than was written. */
const MAX_CELLS = 20_000;
/** A row with more cells than its header keeps them all. Markdown drops the rest, and a `|` in a pattern is enough to make one. */
const wholeRows = () => (tree: TableNode): void => {
  const visit = (node: TableNode, depth: number): void => {
    if (node.type === "table") {
      const widest = (node.children ?? []).reduce((most, row) => Math.max(most, row.children?.length ?? 0), 0);
      const align = node.align ?? [];
      if (widest > align.length && widest * node.children!.length <= MAX_CELLS) node.align = [...align, ...Array.from({ length: widest - align.length }, () => null)];
    } else if (depth < 100) for (const child of node.children ?? []) visit(child, depth + 1);
  };
  visit(tree, 0);
};
const baseProcessor = unified().use(remarkParse).use(remarkGfm).use(readMath).use(wholeRows).use(remarkRehype, toHtml).use(readHtml).use(rehypeSanitize, schema) as unknown as HastProcessor;

// MathML output needs no stylesheet or fonts, and every current browser renders it.
let katexProcessor: HastProcessor | undefined;
let katexLoading: Promise<void> | undefined;

/** Loads the maths renderer once. Until it has, maths shows as its source. */
export function loadMath(): Promise<void> {
  katexLoading ??= import("./math.js").then((m) => {
    katexProcessor = unified().use(remarkParse).use(remarkGfm).use(readMath).use(wholeRows).use(remarkRehype, toHtml).use(readHtml).use(rehypeSanitize, schema).use(m.drawMath) as unknown as HastProcessor;
  });
  return katexLoading;
}

export const mathReady = (): boolean => katexProcessor !== undefined;

const LIST_ITEM = /^ {0,3}(?:[-*+]|\d{1,9}[.)])\s/;
const FOOTNOTE = /^ {0,3}\[\^[^\]\s]+\]:/;
/** A link definition ("[1]: https://…") or the start of a footnote ("[^1]: …"). */
const DEFINITION = /^ {0,3}\[(?:\^[^\]\s]+\]:|[^\]^][^\]]*\]:\s*\S+.*$)/gm;
/** What folds away, and code in a line, where the same signs are words. "The <details> element" opens nothing. */
const FOLD = /`[^`]*`|<details(?:\s[^<>]*)?>(?=\s*(?:$|<summary\b))|<\/details>|<\/summary>/gi;
const OPENS = /<details(?:\s[^<>]*)?>\s*(?:$|<summary\b)/i;

/** Puts the parts of a folded answer on lines of their own, so that what is inside it is read as Markdown, and what follows it too. The end goes under where it opened. */
function unfold(line: string, opened: string | undefined): string[] {
  // "The </summary> tag" folds nothing.
  if (!line.includes("<") || (opened === undefined && !OPENS.test(line))) return [line];
  const lead = /^\s*(?:(?:[-*+]|\d{1,9}[.)])\s+)?/.exec(line)![0].replace(/\S/g, " ");
  const cut = line.replace(FOLD, (tag, at: number) => (tag.startsWith("`") ? tag : `${/^<\/summary/i.test(tag) || line.slice(0, at).trim() === "" ? "" : `\n${(/^<\/details/i.test(tag) ? opened : undefined) ?? lead}`}${tag}${/^<\/summary/i.test(tag) ? `\n\n${lead}` : /^<\/details/i.test(tag) ? "\n\n" : ""}`));
  const parts = cut.split("\n");
  // The empty line after the end stays: without it HTML runs on into the next item.
  if (parts.length > 1 && parts.at(-1)!.trim() === "" && !/<\/details>\s*$/i.test(line)) parts.pop();
  return parts;
}

/** Splits text into top-level blocks at blank lines outside fenced code, $$ math, lists, folded answers and HTML tables. */
export function splitBlocks(text: string): string[] {
  const blocks: string[] = [];
  let current: string[] = [];
  let fence: string | undefined;
  let math = false;
  let blank = 0;
  let folds = 0;
  let opened = "";
  let table = false;
  const lines = text.split("\n").reverse();
  while (lines.length > 0) {
    let line = lines.pop()!;
    const trimmed = line.trimStart();
    const fenceMatch = /^(`{3,}|~{3,})/.exec(trimmed);
    if (fence === undefined && fenceMatch) fence = fenceMatch[1]![0]!.repeat(fenceMatch[1]!.length);
    else if (fence !== undefined && fenceMatch && fenceMatch[1]!.startsWith(fence)) fence = undefined;
    else if (fence === undefined && trimmed.startsWith("$$")) math = trimmed.length > 2 && trimmed.endsWith("$$") ? math : !math;
    if (fence === undefined && fenceMatch === null && !math) {
      const parts = unfold(line, folds > 0 ? opened : undefined);
      if (parts.length > 1) {
        for (const part of parts.slice(1).reverse()) lines.push(part);
        line = parts[0]!;
      }
      const tag = /^\s*<(\/?)(details|table)\b/i.exec(line);
      if (tag?.[2]!.toLowerCase() === "details") {
        if (tag[1] === "" && folds === 0) opened = /^\s*/.exec(line)![0];
        folds = Math.max(0, folds + (tag[1] === "" ? 1 : -1));
      }
      else if (tag) table = tag[1] === "" && !/<\/table>/i.test(line);
      else if (table && /<\/table>/i.test(line)) table = false;
      if (line.trim() === "" && table) continue;
      if (line.trim() === "" && folds > 0) {
        current.push("");
        continue;
      }
    }
    if (line.trim() === "" && fence === undefined && !math) {
      if (current.length > 0) blank += 1;
      continue;
    }
    if (blank > 0) {
      // A blank line inside a list does not end it: more items, or indented text, still belong to it.
      const continues = (LIST_ITEM.test(current[0]!) && (LIST_ITEM.test(line) || /^\s{2,}/.test(line))) || (FOOTNOTE.test(current.at(-1)!) && /^\s{2,}/.test(line));
      if (continues) current[current.length - 1] += "\n".repeat(blank);
      else {
        blocks.push(current.join("\n"));
        current = [];
      }
      blank = 0;
    }
    current.push(line);
  }
  if (current.length > 0) blocks.push(current.join("\n"));
  // The syntax reads "$$x$$" on one line as inline; alone in its block it is meant as a display formula.
  return blocks.map((b) => b.replace(/^ {0,3}\$\$([^$\n]+)\$\$\s*$/, "$$$$\n$1\n$$$$"));
}

export interface Block {
  /** The block's source as it will be parsed: dollars that are not maths escaped, link definitions added. */
  readonly text: string;
  readonly math: boolean;
}

/** The blocks of an answer as it stands. While it streams, a half-arrived character is held back. */
export function markdownBlocks(text: string, streaming = false): Block[] {
  const visible = readBackslashes(displayableText(text, streaming));
  const definitions = definitionsIn(visible);
  return splitBlocks(visible).map((b) => readDollars(definitions.size > 0 && b.includes("[") ? withDefinitions(b, definitions) : b));
}

/** Link names match whatever their case and spacing, as CommonMark has it. */
const nameOf = (label: string) => label.trim().replace(/\s+/g, " ").toLowerCase();
/** Each link definition under its name. The first of two with one name counts. */
function definitionsIn(text: string): Map<string, string> {
  const found = new Map<string, string>();
  for (const line of text.match(DEFINITION) ?? []) {
    const name = nameOf(line.slice(line.indexOf("[") + 1, line.indexOf("]:")));
    if (!found.has(name)) found.set(name, line);
  }
  return found;
}
/**
 * Blocks parse alone, so one that uses [text][1] is given the definitions found elsewhere: those it uses and
 * no others, or every citation would be parsed again with every block, and a block would change whenever one arrived.
 */
function withDefinitions(block: string, definitions: ReadonlyMap<string, string>): string {
  const own = definitionsIn(block);
  const used = new Set<string>();
  for (const [, label] of block.matchAll(/\[((?:\\.|[^[\]\\])+)\]/g)) {
    const line = definitions.get(nameOf(label!));
    if (line !== undefined && !own.has(nameOf(label!))) used.add(line);
  }
  return used.size > 0 ? `${block}\n\n${[...used].join("\n")}` : block;
}

/** One block as a sanitized tree. Maths is rendered only once `loadMath` has finished. */
export function parseBlock(block: Block): Root {
  const processor = block.math && katexProcessor ? katexProcessor : baseProcessor;
  return processor.runSync(processor.parse(block.text)) as Root;
}

/** The language a fenced block names in its class ("language-ts"), if any. */
export const languageOf = (className: unknown): string | undefined => {
  const list = Array.isArray(className) ? className.join(" ") : typeof className === "string" ? className : "";
  return /language-([\w+-]+)/.exec(list)?.[1];
};

/**
 * An element's attributes as the DOM spells them ("className" is "class", "ariaHidden" is
 * "aria-hidden"), for a renderer that builds elements itself. False and missing values are left out;
 * true is the empty string.
 */
export function attributesOf(element: Element): [string, string][] {
  const out: [string, string][] = [];
  for (const [key, value] of Object.entries(element.properties)) {
    if (value === undefined || value === null || value === false) continue;
    const info = find(html, key);
    out.push([info.attribute, value === true ? "" : Array.isArray(value) ? value.join(info.commaSeparated ? ", " : " ") : String(value)]);
  }
  return out;
}
export { tableName } from "./table.js";
export { goTo, placeOf, placesIn, type PlaceElement, type Places } from "./places.js";
