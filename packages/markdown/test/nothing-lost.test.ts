/** An answer's words all reach the page (experiments/no-loss). What stands here is what was lost before. */
import { expect, it } from "vitest";
import { loadMath, markdownBlocks, parseBlock, type ElementContent, type Root } from "../src/index.js";

const html = (n: Root | ElementContent): string => (n.type === "text" ? n.value.replace(/</g, "‹") : n.type === "root" ? n.children.map((c) => html(c as ElementContent)).join("") : n.type === "element" ? `<${n.tagName}>${n.tagName === "math" ? "" : n.children.map(html).join("")}</${n.tagName}>` : "");
const drawn = (text: string) => markdownBlocks(text).map((b) => html(parseBlock(b))).join("").replace(/\s+/g, " ");

it.each([
  ["Use List<String> or Vec<T>.", "<p>Use List‹String> or Vec‹T>.</p>"],
  ["if x<y then z>w", "<p>if x‹y then z>w</p>"],
  ["The <title> tag and the <p> tag.", "<p>The ‹title> tag and the ‹p> tag.</p>"],
  ["Press <kbd>Ctrl</kbd>, H<sub>2</sub>O", "<p>Press <kbd>Ctrl</kbd>, H<sub>2</sub>O</p>"],
  ["Dear <Name>,", "<p>Dear ‹Name>,</p>"],
  ["<App>\n  <Child />\n</App>", "<pre><code>‹App> ‹Child /> ‹/App> </code></pre>"],
  ["Kept.[^why]\n\n[^why]: The note.", "<p>Kept.<sup>why</sup></p><p><sup>why</sup> The note.</p>"],
  ["Use <details> to hide.\n\nNext", "<p>Use ‹details> to hide.</p><p>Next</p>"],
  ["Close it with </summary> and </details> there.", "<p>Close it with ‹/summary> and ‹/details> there.</p>"],
  ["\\[optional\\] and `\\(x\\)`", "<p>[optional] and <code>\\(x\\)</code></p>"],
  ["a <!-- never closed", "<p>a ‹!-- never closed</p>"],
])("%j", (text, expected) => expect(drawn(text)).toBe(expected));

it.each(["<details><summary>Show</summary>It is **42**.</details>", "<details>\n<summary>Show</summary>\n\nIt is **42**.\n\n</details>", "<details>\n<summary>Show</summary>\nIt is **42**.</details>"])("folds an answer away, with Markdown in it: %j", (text) => {
  expect(drawn(`Q\n\n${text}\n\nafter`)).toMatch(/^<p>Q<\/p><details><summary>Show ?<\/summary><p>It is <strong>42<\/strong>\.<\/p><\/details><p>after<\/p>$/);
});

it("goes on after a fold: the next item is an item, and what stood open does", () => {
  expect(drawn("1. Q one\n   <details><summary>A</summary>Light.</details>\n2. Q **two**")).toMatch(/^<ol> <li> <p>Q one<\/p>.*<\/details> <\/li> <li> <p>Q <strong>two<\/strong><\/p> <\/li> <\/ol>$/);
  expect(drawn("<details><summary>A</summary>B</details> **after**")).toContain("</details><p><strong>after</strong></p>");
  expect(JSON.stringify(parseBlock(markdownBlocks("<details open><summary>A</summary>B</details>")[0]!))).toContain('"open":true');
});

it("keeps every cell of a row that has more of them than its header", () => {
  const table = drawn("| Pattern | Means |\n|---|---|\n| `a\\\\|b` | either | one |\n| c | d |");
  for (const word of ["either", "one", "b`"]) expect(table).toContain(word);
  expect(table).toContain("<td>c</td> <td>d</td>");
  expect(drawn("- in a list\n\n  | A |\n  |---|\n  | 1 | 2 |")).toContain("<td>2</td>");
});

it("does not let one wide row make a page of empty cells", () => {
  const text = `| A |\n|---|\n| ${"x | ".repeat(3000)}\n${"| y |\n".repeat(3000)}`;
  expect(drawn(text).length).toBeLessThan(200_000);
});

it("draws a table and a cell with lines, whether Markdown's or HTML's", () => {
  expect(drawn("| A |\n|---|\n| one<br>two |")).toContain("<td>one<br></br>two</td>");
  expect(drawn("<table>\n<tr><th>A\n\n<tr><td>1\n</table>")).toBe("<table><tbody><tr><th>A </th></tr><tr><td>1 </td></tr></tbody></table>");
});

it("reads \\( and \\[ as maths, in a line, an item and a quote", async () => {
  await loadMath();
  for (const text of ["So \\(x^2\\) grows.", "\\[\nx = 1\n\\]", "- item\n  \\[\n  x = 1\n\n  y = 2\n  \\]\n- next", "> \\[z=3\\]\n> more", "So \\[y=1\\] holds."]) expect(drawn(text), text).toContain("<math>");
  expect(markdownBlocks("- \\[z=3\\]\n- b\n\npara\n\npara two")).toHaveLength(3);
});

it("HTML brings no attribute, handler or address that Markdown could not", () => {
  const tree = JSON.stringify(markdownBlocks('<a href="javascript:alert(1)" onclick="x()" style="position:fixed" id="root">go</a> <b class="prg-button">b</b>\n\n<details open ontoggle="x()"><summary>s</summary>t</details>\n\n<svg onload="x()"><a href="data:x">y</a></svg>').map(parseBlock));
  expect(tree).not.toMatch(/"(?:onclick|onClick|style|id|className|onToggle|ontoggle|onload|onLoad|href)":/);
});

it("is no slower for tags and brackets that never close", () => {
  const time = (text: string) => { const t = Date.now(); markdownBlocks(text).forEach(parseBlock); return Date.now() - t; };
  for (const part of ["<!--", "<a ", "<b>", "\\(", "\\[", "`a ", "</b>", "<div a=b "]) expect(time(part.repeat(8000)), part).toBeLessThan(1500);
});
