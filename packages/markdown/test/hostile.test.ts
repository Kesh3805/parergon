import { expect, it } from "vitest";
import { loadMath, markdownBlocks, parseBlock, splitBlocks } from "../src/index.js";

it("a million blank lines inside a list are split, not thrown on", () => {
  const blocks = splitBlocks(`- a${"\n".repeat(1_000_000)}- b`);
  expect(blocks).toHaveLength(1);
  expect(blocks[0]!.endsWith("\n- b")).toBe(true);
});

const cited = (n: number) => `${Array.from({ length: n }, (_, i) => `Fact ${i} [source ${i}][${i}].`).join("\n\n")}\n\n${Array.from({ length: n }, (_, i) => `[${i}]: https://example.com/${i}`).join("\n")}`;

it("a block is given the definitions it uses and no others, so an answer full of citations stays linear", () => {
  const size = (n: number) => markdownBlocks(cited(n)).reduce((sum, b) => sum + b.text.length, 0);
  expect(size(400)).toBeLessThan(size(100) * 5);
  const blocks = markdownBlocks(cited(30));
  expect(blocks[3]!.text).toBe("Fact 3 [source 3][3].\n\n[3]: https://example.com/3");
  expect(JSON.stringify(parseBlock(blocks[3]!))).toContain("https://example.com/3");
});

it("a new citation changes only the block that uses it", () => {
  const text = cited(20);
  const [before, after] = [markdownBlocks(text), markdownBlocks(`${text}\n[20]: https://example.com/20`)];
  expect(after.filter((b, i) => b.text !== before[i]?.text)).toHaveLength(1);
});

it.each(["See [Two  Words].\n\n[two words]: https://example.com/a", "See [![alt][img]][Page].\n\n[img]: https://example.com/i\n[page]: https://example.com/a", "See [a][x].\n\n[x]: https://example.com/a\n[X]: https://example.com/b"])("finds the definition as CommonMark does: %s", (text) => {
  expect(JSON.stringify(parseBlock(markdownBlocks(text)[0]!))).toContain("https://example.com/a");
});

it("a formula cannot switch on what is not trusted, nor stop the answer when it cannot be read", async () => {
  await loadMath();
  const drawn = (text: string) => JSON.stringify(parseBlock({ text, math: true }));
  for (const text of ["$\\href{javascript:alert(1)}{x}$", "$\\includegraphics{https://example.com/a.png}$", "$\\htmlData{a=b}{x}$"]) expect(drawn(text)).not.toMatch(/"tagName":"(a|img)"|"(href|src|dataA)":/);
  expect(drawn("```math\nx^2\n```")).toContain('"tagName":"math"');
  expect(drawn("$\\frac{a$ after")).toContain("after");
});
