/**
 * Markdown every renderer must draw the same way: a conformance set. React's and Angular's tests each
 * draw these and compare with one set of files (packages/markdown/test/drawn), so they cannot drift
 * apart, and a renderer for another framework can be held to the same files.
 */
export const samples: Record<string, string> = {
  prose: "## Why the North led\n\nThree things moved revenue in the **North** region, *mostly* early renewals and `partner` sales. ~~Not~~ pricing.\n\n> Provisional until the 5th.\n\n---\n\nLine one  \nline two",
  lists: "1. Renewals closed early\n2. Partners grew\n   - in the North\n   - in the South\n\n- [x] Invoices sent\n- [ ] Audit closed",
  table: "| Region | Revenue | Change |\n| :-- | --: | :-: |\n| North | $1,920,000 | +9.4% |\n| South | $1,410,000 | +2.1% |",
  code: "```ts\nconst q3 = await revenue({ quarter: \"2026-Q3\" });\n```\n\n```\nplain\n```",
  links: "[guide](https://example.com/docs) and [bad](javascript:alert(1)) and <https://example.com/auto> and ![Chart](https://cdn.example.com/a.png)",
  contents: "[Setup](#setup) and [Gone](#gone)\n\n## Setup\n\nWords.",
  html: 'Hi <script>alert(1)</script><b onclick="x()">bold</b> <iframe src="https://x"></iframe>',
  money: "It cost $960 against $560, and $1.2M in total.",
  references: "See [the docs][1] and [the guide][guide].\n\n[1]: https://example.com/1\n[guide]: https://example.com/guide",
  footnotes: "Revenue grew.[^1]\n\n[^1]: Before refunds.",
  math: "The rate is $g = \\frac{a}{b}$.\n\n$$\nx^2 + y^2 = r^2\n$$",
};

/** What `serialize` reads of a DOM node, so this package needs no DOM types. */
export interface DrawnNode {
  readonly nodeType: number;
  readonly nodeValue: string | null;
  readonly childNodes: ArrayLike<DrawnNode>;
  readonly localName?: string;
  getAttributeNames?(): string[];
  getAttribute?(name: string): string | null;
}

/** An element tree as text, attributes sorted, so two renderers' DOMs compare whatever order they set them in. */
export function serialize(node: DrawnNode): string {
  // Node types: 1 is an element, 3 is text.
  if (node.nodeType === 3) return (node.nodeValue ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;");
  if (node.nodeType !== 1) return "";
  const attrs = (node.getAttributeNames?.() ?? []).sort().map((n) => ` ${n}="${node.getAttribute?.(n)}"`).join("");
  return `<${node.localName}${attrs}>${Array.from(node.childNodes, serialize).join("")}</${node.localName}>`;
}
