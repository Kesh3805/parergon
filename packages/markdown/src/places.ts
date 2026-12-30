/**
 * Links to a place in the answer itself, as a list of contents has. An answer's headings get no `id`: two answers on a page
 * may share a heading, and an id from a model could stand in for one of the app's. A place is which heading it is instead.
 */
import type { ElementContent, Root } from "hast";
import { markdownBlocks, parseBlock } from "./index.js";

/** Which of the answer's headings each name leads to, counted from 0. */
export type Places = ReadonlyMap<string, number>;

const NONE: Places = new Map();
/** Says yes too often rather than too seldom: only an answer that passes has its headings read. */
const MAY_LINK = /[(:="']\s*<?#\S/;
/** A mark left for a link, on its own or in a heading: `<a id="setup"></a>`. */
const MARK = /<[a-z][\w-]*\s(?:[^<>]*?\s)?(?:id|name)\s*=\s*["']?([^\s"'<>]+)/gi;
const HEADING = /^h[1-6]$/;

const decoded = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};
/** As GitHub names a heading, but one dash for any number: "A & B" is "a--b" there, and is often written "a-b". */
const nameOf = (words: string) =>
  words
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s_-]/gu, "")
    .replace(/[\s-]+/g, "-")
    .replace(/^-|-$/g, "");
const wordsOf = (n: ElementContent): string => (n.type === "text" ? n.value : n.type === "element" ? n.children.map(wordsOf).join("") : "");

/** While an answer streams only its last block is new, so what the others hold is kept. */
const known = new Map<string, readonly string[]>();
function headingsIn(text: string): readonly string[] {
  // Most blocks are not worth parsing twice.
  if (!/#|^ {0,3}(?:=+|-+)\s*$|<h[1-6]/im.test(text)) return [];
  let found = known.get(text);
  if (!found) {
    const names: string[] = [];
    const visit = (nodes: Root["children"] | ElementContent[]) => {
      for (const n of nodes) if (n.type === "element") HEADING.test(n.tagName) ? names.push(nameOf(wordsOf(n))) : visit(n.children);
    };
    try {
      visit(parseBlock({ text, math: false }).children);
    } catch {
      // Shown as plain words, so there is no heading in it.
    }
    if (known.size > 1000) known.clear();
    known.set(text, (found = names));
  }
  return found;
}

/** The places the links in an answer may lead to. `texts` are its pieces of Markdown in order: a chart may stand between them. */
export function placesIn(texts: readonly string[]): Places {
  if (!texts.some((t) => MAY_LINK.test(t))) return NONE;
  const places = new Map<string, number>();
  let count = 0;
  let marks: string[] = [];
  for (const { text } of texts.flatMap((t) => markdownBlocks(t))) {
    const code = /^\s*(?:`{3}|~{3}|\t| {4})/.test(text);
    if (!code) for (const [, name] of text.replace(/(`+)[\s\S]*?\1/g, "").matchAll(MARK)) marks.push(nameOf(name!));
    const names = headingsIn(text);
    if (names.length > 0) for (const mark of marks) if (mark && !places.has(mark)) places.set(mark, count);
    // A mark is for what follows it at once.
    if (names.length > 0 || !/^\s*<[^>]*>(?:\s*<\/\w+>)?\s*$/.test(text)) marks = [];
    for (const name of names) {
      let own = name;
      for (let n = 1; places.has(own) && places.get(own) !== count; n++) own = `${name}-${n}`;
      if (own) places.set(own, count);
      count += 1;
    }
  }
  return places;
}

/** The heading a link's address leads to, or nothing: then its words are words. */
export const placeOf = (href: unknown, places: Places): number | undefined => (typeof href === "string" && href.startsWith("#") ? places.get(nameOf(decoded(href.slice(1)))) : undefined);

/** What `goTo` uses of an element, so this package needs no DOM types. */
export interface PlaceElement {
  tabIndex?: number;
  open?: boolean;
  readonly parentElement: PlaceElement | null;
  querySelectorAll(selector: string): ArrayLike<PlaceElement>;
  contains(other: unknown): boolean;
  closest(selector: string): PlaceElement | null;
  focus?(options: { preventScroll: boolean }): void;
  scrollIntoView?(options: { block: "start" }): void;
}

/**
 * Takes the reader to a heading of the answer in `root`: unfolds what hides it, scrolls as the page scrolls, and moves the
 * focus there, so that a keyboard and a screen reader go on from it. The address of the page stays as it is.
 */
export function goTo(root: PlaceElement | null | undefined, place: number): void {
  // The headings of a card are not the answer's.
  const all = root ? Array.from(root.querySelectorAll(".prg-markdown :is(h1, h2, h3, h4, h5, h6)")) : [];
  const heading = all.filter((h) => !root!.contains(h.closest(".prg-surface")))[place];
  if (!heading) return;
  for (let fold = heading.closest("details"); fold && root!.contains(fold); fold = fold.parentElement?.closest("details") ?? null) fold.open = true;
  heading.tabIndex = -1;
  heading.focus?.({ preventScroll: true });
  heading.scrollIntoView?.({ block: "start" });
}
