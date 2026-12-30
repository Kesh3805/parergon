import { DOCUMENT } from "@angular/common";
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, input, PendingTasks, signal, untracked } from "@angular/core";
import { checkUrl, DEFAULT_LIMITS, displayableText, type UrlPolicy } from "@parergon/core";
import { PRG_CONTEXT, renderError } from "./context.js";
import type { Element as HastElement, ElementContent, Places, Root } from "@parergon/markdown";

type Lib = typeof import("@parergon/markdown");

// Loaded once, on first use, so an app that never shows Markdown never downloads it.
let lib: Lib | undefined;
let loading: Promise<Lib> | undefined;
const load = (): Promise<Lib> =>
  (loading ??= import("@parergon/markdown").then(
    (m) => (lib = m),
    (error: unknown) => {
      // The next text to be drawn tries again.
      loading = undefined;
      throw error;
    },
  ));

const MATHML = "http://www.w3.org/1998/Math/MathML";
const TABLE = new Set(["table", "thead", "tbody", "tfoot", "tr"]);
const el = (tagName: string, properties: HastElement["properties"], children: ElementContent[]): HastElement => ({ type: "element", tagName, properties, children });
const words = (value: string): ElementContent => ({ type: "text", value });

/**
 * The tree as it is drawn: the same choices React's Markdown makes, as tree to tree, so the DOM is
 * built from one shape. Links pass the URL policy or become plain words; images load only from
 * allowlisted origins; tables scroll in a named region; code gets a header and a copy button.
 */
function present(nodes: readonly ElementContent[], policy: UrlPolicy | undefined, places: Places): ElementContent[] {
  return nodes.flatMap((n): ElementContent[] => {
    if (n.type !== "element") return n.type === "text" ? [n] : [];
    // Between table rows and cells, whitespace is not content (React drops it too).
    const kids = present(TABLE.has(n.tagName) ? n.children.filter((c) => c.type !== "text" || c.value.trim() !== "") : n.children, policy, places);
    const p = n.properties;
    switch (n.tagName) {
      case "a": {
        const href = p["href"];
        if (lib!.placeOf(href, places) !== undefined) return [el("a", { href }, kids)];
        return [typeof href === "string" && checkUrl(href, policy, DEFAULT_LIMITS).ok ? el("a", { href, rel: ["noopener", "noreferrer", "nofollow"], target: "_blank" }, kids) : el("span", { className: ["prg-link-blocked"] }, kids)];
      }
      case "img": {
        const src = p["src"];
        const alt = typeof p["alt"] === "string" ? p["alt"] : "";
        const allowed = (policy?.origins?.length ?? 0) > 0 && typeof src === "string" && checkUrl(src, policy, DEFAULT_LIMITS).ok;
        return [allowed ? el("img", { src, alt, loading: "lazy" }, []) : el("span", { className: ["prg-image-blocked"] }, [words(alt ? `[image: ${alt}]` : "[image]")])];
      }
      case "table":
        return [el("div", { className: ["prg-scroll"], tabIndex: 0, role: "region", ariaLabel: lib!.tableName(n) }, [el("table", {}, kids)])];
      case "input":
        return p["type"] === "checkbox" ? [el("input", { type: "checkbox", checked: p["checked"] === true, disabled: true, ariaLabel: p["checked"] ? "Done" : "Not done" }, [])] : [];
      case "pre": {
        const code = n.children.find((c): c is HastElement => c.type === "element" && c.tagName === "code");
        const language = lib?.languageOf(code?.properties["className"]);
        return [
          el("figure", { className: ["prg-codeblock"] }, [
            el("figcaption", { className: ["prg-code-head"] }, [el("span", {}, [words(language ?? "Code")]), el("button", { type: "button", className: ["prg-code-copy"] }, [el("span", { ariaLive: "polite" }, [words("Copy")])])]),
            el("pre", { className: ["prg-code"], tabIndex: 0, dataLanguage: language }, kids),
          ]),
        ];
      }
      case "th":
      case "td": {
        // A GFM column's alignment, as React draws it: the sanitizer keeps \`align\`; the page reads text-align.
        const { align, ...rest } = p;
        return [el(n.tagName, typeof align === "string" ? { ...rest, style: `text-align: ${align};` } : rest, kids)];
      }
      default:
        return [{ ...n, children: kids }];
    }
  });
}

interface Drawn {
  readonly key: string;
  readonly nodes: ChildNode[];
}

/**
 * Markdown, drawn from the sanitized tree in `@parergon/markdown`. Raw HTML never reaches the page
 * and nothing is set with innerHTML: every element is created from the tree. While the module loads,
 * the text shows as the paragraphs it will become, so nothing moves when it arrives.
 *
 * Streaming costs what changed: only a block whose text changed is parsed, and its elements are
 * updated in place, so a paragraph that grows is the same paragraph and fades in once, not per word.
 */
@Component({
  selector: "prg-markdown",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: "prg-markdown",
    style: "display: block",
    "[class.prg-plain]": "!ready() && !given()",
    "[attr.data-streaming]": "streaming() || null",
    "(click)": "copy($event); follow($event)",
  },
  template: ``,
})
export class PrgMarkdown {
  readonly text = input.required<string>();
  readonly streaming = input(false);
  /** Which links and images may be followed. Default: https, http and mailto links; no images. */
  readonly urlPolicy = input<UrlPolicy>();
  /** All the pieces of Markdown in the answer round this one, if a link here may lead to a heading in another. */
  readonly within = input<readonly string[]>();

  protected readonly ready = signal(lib !== undefined);
  private readonly mathReady = signal(lib?.mathReady() ?? false);
  private readonly host: HTMLElement = inject(ElementRef<HTMLElement>).nativeElement;
  private readonly doc = inject(DOCUMENT);
  /** What the server drew stays until this can be drawn as well, so its text never turns back into marks. */
  protected readonly given = signal(this.host.hasChildNodes());
  private drawn: Drawn[] = [];
  private places: Places = new Map();
  private live = true;
  private copyTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.live = false));
    const context = inject(PRG_CONTEXT, { optional: true });
    // A server sends the page once nothing is pending: with the text drawn, not with its marks.
    const tasks = inject(PendingTasks);
    const wait = (loads: Promise<unknown>, then: () => void, failed?: (error: unknown) => void) => {
      const done = tasks.add();
      void loads.then(() => this.live && then(), (error: unknown) => this.live && failed?.(error)).finally(done);
    };
    let was: string | undefined;
    // Tried again when the text has ended, and not with every word that arrives.
    const tried = computed(() => this.streaming() || this.text());
    effect(() => {
      tried();
      if (!lib) wait(load(), () => this.ready.set(true), (error) => context?.report(renderError("Markdown", error)));
    });
    effect(() => {
      const text = this.text();
      const streaming = this.streaming();
      const policy = this.urlPolicy();
      was ??= text;
      if (!this.ready() || !lib) {
        if (untracked(this.given) && was === text) return;
        this.given.set(false);
        return this.plain(displayableText(text, streaming));
      }
      const math = this.mathReady();
      this.places = lib.placesIn(this.within() ?? [text]);
      const blocks = lib.markdownBlocks(text, streaming);
      if (!math && blocks.some((b) => b.math)) wait(lib.loadMath(), () => this.mathReady.set(true));
      this.draw(blocks, math, policy);
    });
  }

  /** Readable, unparsed: the same paragraphs Markdown will use. */
  private plain(text: string): void {
    const paragraphs = text.split(/\n[^\S\n]*\n\s*/).filter((p) => p.trim() !== "");
    this.drawn = [];
    this.patch(this.host, [...this.host.childNodes], paragraphs.map((p) => el("p", {}, [words(p.trimEnd())])), null);
  }

  private draw(blocks: ReturnType<Lib["markdownBlocks"]>, math: boolean, policy: UrlPolicy | undefined): void {
    // The page on a server has only the older ways to change a node.
    if (this.drawn.length === 0) [...this.host.childNodes].forEach((n) => n.remove());
    const next: Drawn[] = [];
    // A heading that arrives may be what a link in another block was waiting for.
    const places = JSON.stringify([...this.places]);
    blocks.forEach((block, i) => {
      const key = `${math && block.math ? "m" : "t"}${block.text.includes("#") ? places : ""}${block.text}`;
      const before = this.drawn[i];
      if (before?.key === key) return next.push(before);
      let tree: Root;
      try {
        tree = lib!.parseBlock(math ? block : { ...block, math: false });
      } catch {
        tree = { type: "root", children: [el("div", { className: ["prg-plain"] }, [words(block.text)])] };
      }
      const old = before?.nodes ?? [];
      const after = old.length > 0 ? old[old.length - 1]!.nextSibling : null;
      next.push({ key, nodes: this.patch(this.host, old, present(tree.children as ElementContent[], policy, this.places), after) });
    });
    for (const gone of this.drawn.slice(blocks.length)) gone.nodes.forEach((n) => n.remove());
    this.drawn = next;
  }

  /** Makes `old` (children of `parent`, ending before `after`) match `wanted`, reusing what it can. */
  private patch(parent: Node, old: readonly ChildNode[], wanted: readonly ElementContent[], after: ChildNode | null, space?: string): ChildNode[] {
    const out: ChildNode[] = [];
    wanted.forEach((h, i) => {
      const was = old[i];
      if (was && h.type === "text" && was.nodeType === 3) {
        if (was.nodeValue !== h.value) was.nodeValue = h.value;
        return out.push(was);
      }
      if (was?.nodeType === 1 && h.type === "element" && (was as Element).localName === h.tagName) {
        this.update(was as Element, h, space);
        return out.push(was);
      }
      const made = this.make(h, space);
      parent.insertBefore(made, was ?? after);
      was?.remove();
      out.push(made);
    });
    old.slice(wanted.length).forEach((n) => n.remove());
    return out;
  }

  private make(h: ElementContent, space?: string): ChildNode {
    if (h.type !== "element") return this.doc.createTextNode(h.type === "text" ? h.value : "");
    const ns = h.tagName === "math" ? MATHML : space;
    const node = ns ? this.doc.createElementNS(ns, h.tagName) : this.doc.createElement(h.tagName);
    this.update(node, h, ns);
    return node;
  }

  private update(node: Element, h: HastElement, space?: string): void {
    const ns = h.tagName === "math" ? MATHML : space;
    // `open` is the reader's: what they unfolded stays so while the text round it grows.
    // Before the module loads only plain paragraphs are drawn, and they have no attributes.
    const attrs = new Map(lib?.attributesOf(h));
    for (const { name } of Array.from(node.attributes)) if (!attrs.has(name) && name !== "open") node.removeAttribute(name);
    for (const [name, value] of attrs) if (node.getAttribute(name) !== value) node.setAttribute(name, value);
    this.patch(node, [...node.childNodes], h.children, null, ns);
  }

  /** A link to a place in the answer itself. The app's own addresses may be after the #, so the page's stays as it is. */
  protected follow(event: MouseEvent): void {
    const link = (event.target as Element | null)?.closest?.("a[href^='#']");
    const place = lib?.placeOf(link?.getAttribute("href"), this.places);
    if (place === undefined || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    lib!.goTo(this.within() ? this.host.closest(".prg-message") : this.host, place);
  }

  protected copy(event: Event): void {
    const button = (event.target as Element | null)?.closest?.(".prg-code-copy");
    if (!button) return;
    const label = button.querySelector("span");
    const code = button.closest(".prg-codeblock")?.querySelector("pre");
    if (!label || !code) return;
    // The same states as React's: data-copied drives the check and the colour in the stylesheet.
    const say = (copied: "yes" | "no") => {
      button.setAttribute("data-copied", copied);
      label.textContent = copied === "yes" ? "Copied" : "Copy failed";
      clearTimeout(this.copyTimer);
      this.copyTimer = setTimeout(() => {
        button.removeAttribute("data-copied");
        label.textContent = "Copy";
      }, 2000);
    };
    navigator.clipboard.writeText(code.textContent ?? "").then(() => say("yes"), () => say("no"));
  }
}
