/**
 * One stylesheet for `ToolAnswer`, for a chat that has rules for its own Markdown: `.bubble td { border: 1px solid }` is in
 * nearly every one, and is stronger than `.prg-table td`. Every selector here is given the weight of two more classes, all
 * alike, so that their order among themselves stays. Custom properties keep theirs, so that an app can still set them.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import postcss from "postcss";

const MORE = ":not(.p.p)";
/**
 * A rule that takes the browser's own look back is heavy only inside the answer. Anywhere else on the page it would win
 * over the stylesheets that are not in this one, such as the grid's.
 */
const INSIDE = ":where(.prg-tool-answer, .prg-tool-answer *)";
/** Said again with the weight of the rest: elements of ours, and the plain ones in parts that hold nothing of the app's. */
const GUARD = `${INSIDE}:where([class^="prg-"], [class*=" prg-"]):not(:where(.prg-tool-answer, svg, svg *, img, video, canvas, iframe), i i i i i i),
${INSIDE}:where(.prg-table, .prg-keyvalue, .prg-chart, .prg-tool-all) :where(table, caption, thead, tbody, tr, th, td, dl, dt, dd, div, p, span, ul, ol, li, button, details, summary, h3, h4, strong):not(i i i i i i) { all: revert; }`;

const heavier = (selector) => {
  const at = /^[a-z*][\w-]*/i.exec(selector)?.[0].length ?? 0;
  return selector.slice(0, at) + MORE + selector.slice(at);
};
const inKeyframes = (rule) => rule.parent?.type === "atrule" && /keyframes$/i.test(rule.parent.name);

export function toolStyles(folder) {
  const read = (file) => readFileSync(join(folder, file), "utf8").replace(/^@import "\.\/(.+?)";$/gm, (_, inner) => read(inner));
  const root = postcss.parse(GUARD + read("tool-answer.css"));
  root.walkComments((c) => void c.remove());
  root.walkRules((rule) => {
    if (inKeyframes(rule) || rule.selector.includes(":root") || rule.selector === ".prg-tool-answer") return;
    if (rule.nodes.some((n) => n.prop === "all") && !rule.selector.startsWith(INSIDE)) {
      rule.before(rule.clone());
      rule.selectors = rule.selectors.map((s) => heavier(INSIDE + s));
      return;
    }
    const own = rule.nodes.filter((n) => n.type === "decl" && n.prop.startsWith("--"));
    if (own.length === rule.nodes.length) return;
    if (own.length) {
      rule.before(postcss.rule({ selector: rule.selector, nodes: own.map((n) => n.clone()) }));
      for (const n of own) n.remove();
    }
    rule.selectors = rule.selectors.map(heavier);
  });
  return root.toString();
}
