/**
 * Draws the maths in a sanitized tree as MathML. It does what rehype-katex does, which is held to KaTeX 0.16 and
 * cannot take the fix for GHSA-238p-pmpm-9mq7. Kept apart so that KaTeX loads with the first formula.
 */
import type { Element, ElementContent, Root } from "hast";
import { fromHtmlIsomorphic } from "hast-util-from-html-isomorphic";
import katex from "katex";

/** The source of a formula: all the text in the element. */
const sourceOf = (node: ElementContent): string => (node.type === "text" ? node.value : node.type === "element" ? node.children.map(sourceOf).join("") : "");

/** A formula KaTeX cannot read is shown as its source, marked `katex-error`, by KaTeX itself or here. */
function draw(source: string, displayMode: boolean): ElementContent[] {
  try {
    const html = katex.renderToString(source, { displayMode, output: "mathml", strict: "ignore", throwOnError: false, trust: false });
    return fromHtmlIsomorphic(html, { fragment: true }).children as ElementContent[];
  } catch (error) {
    return [{ type: "element", tagName: "span", properties: { className: ["katex-error"], style: "color:#cc0000", title: String(error) }, children: [{ type: "text", value: source }] }];
  }
}

const classesOf = (node: Element): readonly unknown[] => (Array.isArray(node.properties["className"]) ? node.properties["className"] : []);

function visit(parent: Root | Element): void {
  parent.children = (parent.children as ElementContent[]).flatMap((child): ElementContent[] => {
    if (child.type !== "element") return [child];
    // A block of maths is a <pre> round a <code>, and the formula takes the place of both.
    const inner = child.tagName === "pre" ? child.children.find((c): c is Element => c.type === "element" && c.tagName === "code") : undefined;
    if (inner && classesOf(inner).includes("language-math")) return draw(sourceOf(child), true);
    const classes = classesOf(child);
    if (classes.includes("math-display") || classes.includes("math-inline") || classes.includes("language-math")) return draw(sourceOf(child), classes.includes("math-display"));
    visit(child);
    return [child];
  });
}

/** A unified plugin. */
export const drawMath = () => (tree: Root): void => visit(tree);
