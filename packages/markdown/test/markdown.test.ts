import { describe, expect, it } from "vitest";
import { attributesOf, languageOf, markdownBlocks, parseBlock, readDollars, splitBlocks, type Element, type Root } from "../src/index.js";

const tags = (root: Root): string[] => {
  const out: string[] = [];
  const walk = (n: Root | Element) => n.children.forEach((c) => c.type === "element" && (out.push(c.tagName), walk(c)));
  walk(root);
  return out;
};
const text = (root: Root): string => {
  let out = "";
  const walk = (n: Root | Element) => n.children.forEach((c) => (c.type === "text" ? (out += c.value) : c.type === "element" && walk(c)));
  walk(root);
  return out;
};

describe("blocks", () => {
  it("splits at blank lines, keeping fences, $$ maths and lists whole", () => {
    expect(splitBlocks("a\n\nb")).toEqual(["a", "b"]);
    expect(splitBlocks("```\nx\n\ny\n```\n\nz")).toEqual(["```\nx\n\ny\n```", "z"]);
    expect(splitBlocks("$$\nx\n\ny\n$$")).toEqual(["$$\nx\n\ny\n$$"]);
    expect(splitBlocks("- a\n\n- b")).toEqual(["- a\n\n- b"]);
    expect(splitBlocks("$$x^2$$")).toEqual(["$$\nx^2\n$$"]);
  });
  it("gives a block that uses a reference the definition found elsewhere", () => {
    const [first] = markdownBlocks("See [docs][1].\n\n[1]: https://example.com");
    expect(first!.text).toContain("[1]: https://example.com");
  });
  it("reads dollars as money unless they pair as maths", () => {
    expect(readDollars("$960 against $560").math).toBe(false);
    expect(readDollars("so $x^2$ grows").math).toBe(true);
  });
});

describe("parsing", () => {
  it("drops raw HTML: no script, no handler, no iframe", () => {
    const tree = parseBlock({ text: '<script>alert(1)</script><img src=x onerror="alert(1)"><iframe src="https://x"></iframe>ok', math: false });
    expect(tags(tree).filter((t) => ["script", "iframe"].includes(t))).toEqual([]);
    expect(JSON.stringify(tree)).not.toContain("onerror");
    expect(JSON.stringify(tree)).not.toContain("alert(1)\"");
  });
  it("keeps GFM: tables, task lists, strikethrough", () => {
    expect(tags(parseBlock({ text: "| a | b |\n| - | - |\n| 1 | 2 |", math: false }))).toContain("table");
    expect(tags(parseBlock({ text: "- [x] done", math: false }))).toContain("input");
    expect(tags(parseBlock({ text: "~~gone~~", math: false }))).toContain("del");
  });
  it("names a fenced block's language", () => {
    const pre = parseBlock({ text: "```ts\nconst a = 1;\n```", math: false }).children[0] as Element;
    expect(languageOf((pre.children[0] as Element).properties["className"])).toBe("ts");
    expect(text(parseBlock({ text: "```ts\nconst a = 1;\n```", math: false }))).toContain("const a = 1;");
  });
});

it("spells attributes as the DOM does", () => {
  const el: Element = { type: "element", tagName: "input", properties: { className: ["a", "b"], ariaHidden: "true", checked: true, disabled: false, dataFootnoteRef: true }, children: [] };
  expect(attributesOf(el)).toEqual([["class", "a b"], ["aria-hidden", "true"], ["checked", ""], ["data-footnote-ref", ""]]);
});
