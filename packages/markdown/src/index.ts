/**
 * Markdown for any renderer. Pipeline: remark (GFM, maths) → hast → rehype-sanitize. Raw HTML is
 * dropped by the sanitizer; a renderer turns the tree it gets into elements, never into innerHTML.
 * Streaming costs what changed: text is split into top-level blocks and only a changed block parses.
 * Maths (KaTeX, MathML output) loads only when a block holds some.
 */
import { displayableText } from "@parergon/core";
import type { Element, Root } from "hast";
import { find, html } from "property-information";
import rehypeSanitize, { defaultSchema, type Options as SanitizeSchema } from "rehype-sanitize";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified, type Processor } from "unified";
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

const baseProcessor = unified().use(remarkParse).use(remarkGfm).use(remarkMath).use(remarkRehype).use(rehypeSanitize, schema) as unknown as HastProcessor;

// MathML output needs no stylesheet or fonts, and every current browser renders it.
let katexProcessor: HastProcessor | undefined;
let katexLoading: Promise<void> | undefined;

/** Loads the maths renderer once. Until it has, maths shows as its source. */
export function loadMath(): Promise<void> {
  katexLoading ??= import("rehype-katex").then((m) => {
    katexProcessor = unified().use(remarkParse).use(remarkGfm).use(remarkMath).use(remarkRehype).use(rehypeSanitize, schema).use(m.default, { trust: false, strict: "ignore", output: "mathml" }) as unknown as HastProcessor;
  });
  return katexLoading;
}

export const mathReady = (): boolean => katexProcessor !== undefined;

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
  // remark-math reads "$$x$$" on one line as inline; alone in its block it is meant as a display formula.
  return blocks.map((b) => b.replace(/^ {0,3}\$\$([^$\n]+)\$\$\s*$/, "$$$$\n$1\n$$$$"));
}

export interface Block {
  /** The block's source as it will be parsed: dollars that are not maths escaped, link definitions added. */
  readonly text: string;
  readonly math: boolean;
}

/** The blocks of an answer as it stands. While it streams, a half-arrived character is held back. */
export function markdownBlocks(text: string, streaming = false): Block[] {
  const visible = displayableText(text, streaming);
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
