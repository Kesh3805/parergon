/**
 * HTML written in an answer. It never reaches the page as HTML: what is only a way of setting words (a line break in a
 * cell, a key, an answer folded away) becomes the same element Markdown would give, with no attribute but a link's or a
 * picture's address and whether it is folded open, and still goes through the sanitizer. Every other tag is words, since `List<String>` is not HTML and
 * "the <title> tag" is about it. So nothing an answer said is missing from the page.
 */
import { decodeNamedCharacterReference } from "decode-named-character-reference";
import type { Element, ElementContent, Root } from "hast";
import { decodeNumericCharacterReference } from "micromark-util-decode-numeric-character-reference";

const set = (names: string) => new Set(names.split(" "));
/** Drawn inside a line. */
const INLINE = set("a b code del em i ins kbd q s samp strike strong sub sup tt var");
/** Drawn as a block. */
const BLOCK = set("blockquote dd details dl dt h1 h2 h3 h4 h5 h6 li ol p pre summary table tbody td tfoot th thead tr ul");
const VOID = set("br hr img");
/** Set nothing we draw: the tag goes and its words stay. */
const PLAIN = set("abbr address article aside bdi bdo big caption center cite col colgroup dfn div figcaption figure font footer header label main mark nav picture section small source span time u wbr");
/** Where a tag may stand. One that stands elsewhere goes, and its words stay. */
const PARENT: Record<string, ReadonlySet<string>> = { summary: set("details"), li: set("ul ol"), dt: set("dl"), dd: set("dl"), thead: set("table"), tbody: set("table"), tfoot: set("table"), tr: set("table thead tbody tfoot"), td: set("tr"), th: set("tr") };
/** Hold parts and no words of their own. */
const FRAME = set("table thead tbody tfoot tr ul ol dl");
/** Hold no block. */
const LINE = set("p h1 h2 h3 h4 h5 h6 pre summary dt");
/** Blocks with words straight in them, or in paragraphs. */
const LOOSE = set("blockquote details");

// A comment never closed is matched to its end, so that many of them are read once, and is then words.
const TOKEN = /<!--[\s\S]*?(?:-->|$)|<(\/?)([A-Za-z][\w-]*)((?:\s+[\w:@.-]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'<>=`]+))?)*)\s*\/?>/g;
const ATTRIBUTE = /([\w:@.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>=`]+))/g;

const decoded = (s: string) => s.replace(/&(?:#(?:x([\da-f]{1,6})|(\d{1,7}))|([a-z\d]{1,31}));/gi, (all, hex?: string, dec?: string, name?: string) => (hex ? decodeNumericCharacterReference(hex, 16) : dec ? decodeNumericCharacterReference(dec, 10) : decodeNamedCharacterReference(name!) || all));

interface Tag {
  readonly name: string;
  readonly close: boolean;
  readonly source: string;
  readonly attributes: string;
}
type Piece = Tag | string;

function pieces(source: string): Piece[] {
  const out: Piece[] = [];
  let from = 0;
  for (const m of source.matchAll(TOKEN)) {
    if (m.index > from) out.push(source.slice(from, m.index));
    if (m[2] !== undefined) out.push({ name: m[2].toLowerCase(), close: m[1] === "/", source: m[0], attributes: m[3]! });
    else if (!m[0].endsWith("-->")) out.push(m[0]);
    from = m.index + m[0].length;
  }
  if (from < source.length) out.push(source.slice(from));
  return out;
}

/** `findLastIndex`, which browsers of 2021 do not have. */
function lastIndex<T>(all: readonly T[], is: (one: T) => boolean): number {
  let i = all.length - 1;
  while (i >= 0 && !is(all[i]!)) i -= 1;
  return i;
}
const isWords = (name: string) => !INLINE.has(name) && !BLOCK.has(name) && !VOID.has(name) && !PLAIN.has(name);
const element = (tagName: string, children: ElementContent[] = [], properties: Element["properties"] = {}): Element => ({ type: "element", tagName, properties, children });
const text = (value: string): ElementContent => ({ type: "text", value });

/** Words after words are one text. */
function add(into: ElementContent[], ...nodes: readonly ElementContent[]): void {
  for (const n of nodes) {
    const last = into.at(-1);
    if (n.type === "text" && last?.type === "text") into[into.length - 1] = text(last.value + n.value);
    else into.push(n);
  }
}

function made({ name, attributes }: Tag): Element {
  const properties: Element["properties"] = {};
  for (const [, key, a, b, c] of attributes.matchAll(ATTRIBUTE)) {
    const k = key!.toLowerCase();
    if (name === "a" ? k === "href" || k === "title" : name === "img" && (k === "src" || k === "alt" || k === "title")) properties[k] = decoded(a ?? b ?? c ?? "");
  }
  if (name === "details" && /(?:^|\s)open(?=\s|=|$)/i.test(attributes)) properties["open"] = true;
  return element(name, [], properties);
}

/** Links in links are not HTML: the outer one is kept. */
const unlinked = (nodes: readonly ElementContent[]): ElementContent[] => nodes.flatMap((n) => (n.type !== "element" ? [n] : n.tagName === "a" ? unlinked(n.children) : [{ ...n, children: unlinked(n.children) }]));

/** In a line a tag counts only with its other half: "the <p> tag" has none, and is words. */
function line(nodes: readonly ElementContent[], inLink: boolean): ElementContent[] {
  const root: ElementContent[] = [];
  const open: { readonly tag: Tag; readonly into: ElementContent[] }[] = [];
  const into = () => open.at(-1)?.into ?? root;
  /** What was opened and never closed is put back as it was written. */
  const giveBack = (to: number) => {
    while (open.length > to) {
      const { tag, into: held } = open.pop()!;
      add(into(), text(tag.source), ...held);
    }
  };
  for (const node of nodes) {
    if ((node.type as string) !== "raw") {
      add(into(), node);
      continue;
    }
    for (const piece of pieces((node as unknown as { value: string }).value)) {
      if (typeof piece === "string") add(into(), text(decoded(piece)));
      else if (piece.name === "br" || piece.name === "img") add(into(), made(piece));
      else if (VOID.has(piece.name) || isWords(piece.name)) add(into(), text(piece.source));
      else if (!piece.close) open.push({ tag: piece, into: [] });
      else {
        const at = lastIndex(open, (o) => o.tag.name === piece.name);
        if (at < 0) {
          add(into(), text(piece.source));
          continue;
        }
        giveBack(at + 1);
        const { tag, into: held } = open.pop()!;
        if (tag.name === "a" && inLink) add(into(), ...held);
        // Blocks written inside a line are taken apart, and their words must not run together.
        else if (!INLINE.has(tag.name)) add(into(), ...(BLOCK.has(tag.name) ? [text(" "), ...held, text(" ")] : held));
        else add(into(), { ...made(tag), children: tag.name === "a" ? unlinked(held) : held });
      }
    }
  }
  giveBack(0);
  return root;
}

const isBlock = (n: ElementContent) => n.type === "element" && (BLOCK.has(n.tagName) || n.tagName === "hr" || n.tagName === "div" || n.tagName === "section");
const blank = (n: ElementContent) => n.type === "text" && n.value.trim() === "";

/** Words that stand among blocks are paragraphs. */
function paragraphs(nodes: readonly ElementContent[]): ElementContent[] {
  const out: ElementContent[] = [];
  let run: ElementContent[] = [];
  const end = () => {
    if (!run.every(blank)) out.push(element("p", run));
    run = [];
  };
  for (const n of nodes) {
    if (isBlock(n)) {
      end();
      out.push(n);
    } else run.push(n);
  }
  end();
  return out;
}

/** Between blocks HTML may leave tags open, and one block of Markdown may close what another opened. */
function blocks(nodes: readonly ElementContent[], loose: boolean): ElementContent[] {
  const root = element("root");
  const stack = [root];
  const top = () => stack.at(-1)!;
  const leave = (when: (e: Element) => boolean) => {
    while (stack.length > 1 && when(top())) stack.pop();
  };
  const put = (n: ElementContent) => {
    if (blank(n) && FRAME.has(top().tagName)) return;
    leave((e) => FRAME.has(e.tagName) || (isBlock(n) && (LINE.has(e.tagName) || INLINE.has(e.tagName))));
    add(top().children, n);
  };
  const enter = (tag: Tag) => {
    const parents = PARENT[tag.name];
    if (parents) {
      const at = lastIndex(stack, (e) => parents.has(e.tagName));
      // A new row or item ends the one before it, but not one of a table or list outside this one.
      if (at < 0 || stack.slice(at + 1).some((e) => e.tagName === "table" || e.tagName === "ul" || e.tagName === "ol" || e.tagName === "details")) return put(text(" "));
      stack.length = at + 1;
      // The page's own parser would add a tbody, and then not find what a server sent.
      if (tag.name === "tr" && top().tagName === "table") {
        const body = element("tbody");
        top().children.push(body);
        stack.push(body);
      }
      const next = element(tag.name);
      top().children.push(next);
      stack.push(next);
      return;
    }
    if (tag.name === "a" && stack.some((e) => e.tagName === "a")) return;
    const next = made(tag);
    put(next);
    if (!VOID.has(tag.name)) stack.push(next);
  };
  for (const node of nodes) {
    if ((node.type as string) !== "raw") {
      put(node);
      continue;
    }
    const { value } = node as unknown as { value: string };
    const parts = pieces(value);
    const first = parts.find((p) => typeof p !== "string" || p.trim() !== "");
    // Not a page's HTML but code or a tag of the answer's own: lines of it are shown as they were written.
    if (typeof first === "object" && isWords(first.name) && value.trimEnd().includes("\n")) {
      put(element("pre", [element("code", [text(`${value.trimEnd()}\n`)])]));
      continue;
    }
    for (const piece of parts) {
      if (typeof piece === "string") put(text(decoded(piece)));
      else if (isWords(piece.name)) put(text(piece.source));
      else if (PLAIN.has(piece.name)) put(text(" "));
      else if (!piece.close) enter(piece);
      else {
        const at = lastIndex(stack, (e) => e.tagName === piece.name);
        if (at > 0) stack.length = at;
      }
    }
    // A line of HTML ends with its block; only what holds blocks stays open for the Markdown after it.
    leave((e) => LINE.has(e.tagName) || INLINE.has(e.tagName));
  }
  const tidy = (e: Element): void => {
    for (const c of e.children) if (c.type === "element") tidy(c);
    if (LOOSE.has(e.tagName)) e.children = paragraphs(e.children);
  };
  for (const c of root.children) if (c.type === "element") tidy(c);
  return loose ? paragraphs(root.children) : root.children;
}

const FLOW = set("li blockquote td th dd details section div");

function walk(parent: Root | Element, inLink: boolean): void {
  const link = inLink || (parent.type === "element" && parent.tagName === "a");
  const children = parent.children as ElementContent[];
  for (const c of children) if (c.type === "element") walk(c, link);
  if (!children.some((c) => (c.type as string) === "raw")) return;
  if (parent.type === "root") parent.children = blocks(children, true);
  else if (FLOW.has(parent.tagName) && children.some((c) => isBlock(c) || startsBlock(c))) parent.children = blocks(lines(children, link), parent.tagName === "blockquote");
  else parent.children = line(children, link);
}
/** An item or a cell may hold a line and blocks side by side: the line is read as one first. */
function lines(nodes: readonly ElementContent[], inLink: boolean): ElementContent[] {
  const out: ElementContent[] = [];
  let run: ElementContent[] = [];
  for (const n of nodes) {
    if (isBlock(n) || startsBlock(n)) {
      out.push(...line(run, inLink), n);
      run = [];
    } else run.push(n);
  }
  return [...out, ...line(run, inLink)];
}
const startsBlock = (c: ElementContent) => {
  if ((c.type as string) !== "raw") return false;
  const first = pieces((c as unknown as { value: string }).value).find((p) => typeof p === "object");
  return typeof first === "object" && BLOCK.has(first.name);
};

/** A unified plugin, to run between Markdown's tree and the sanitizer. */
export const readHtml = () => (tree: Root) => walk(tree, false);
