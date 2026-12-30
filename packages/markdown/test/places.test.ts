/** Links to a heading of the answer itself. */
import { expect, it } from "vitest";
import { placeOf, placesIn } from "../src/index.js";

const leads = (href: string, ...texts: string[]) => placeOf(href, placesIn([`[to](${href})`, ...texts]));

it.each([
  ["#amount", "## Amount", 0],
  ["#2-no-internet", "## 1. Start\n\n## 2. No internet", 1],
  ["#one-device-wont-connect", "### One device won't connect", 0],
  ["#a--b", "## A & B", 0],
  ["#a-b", "## A & B", 0],
  ["#Line-Item", "## `Line` **item**", 0],
  ["#%C3%A9t%C3%A9", "## Été", 0],
  ["#rocket", "## 🚀 Rocket", 0],
  ["#notes-1", "## Notes\n\n## Notes", 1],
  ["#under", "Under\n---", 0],
  ["#folded", "<details><summary>S</summary>\n\n## Folded\n\n</details>", 0],
  ["#here", '## First\n\n<a id="here"></a>\n\n## Second', 1],
  ["#here", '## First\n\n## <a name="here"></a>Second', 1],
])("%s leads to a heading of %j", (href, text, place) => expect(leads(href, text)).toBe(place));

it("counts on through the pieces of an answer", () => expect(leads("#last", "## One\n\ntext", "## Two\n\n## Last")).toBe(2));

it.each([
  ["#gone", "## Amount"],
  ["#", "## Amount"],
  ["#amount", "```md\n## Amount\n```"],
  ["#amount", "Amount"],
  ["#here", '<a id="here"></a>\n\nWords between.\n\n## Later'],
  ["#here", '`<a id="here">` is a mark.\n\n## Later'],
  ["https://example.com/#amount", "## Amount"],
  ["#%E0%A4%A", "## Amount"],
])("%s leads nowhere in %j", (href, text) => expect(leads(href, text)).toBeUndefined());

it("reads no headings where no link asks for one", () => expect(placesIn(["## Amount\n\nSee [x](https://example.com)."]).size).toBe(0));

it("stays quick with many headings while an answer streams", () => {
  const text = `[a](#h-1)\n\n${Array.from({ length: 300 }, (_, i) => `## H ${i}\n\nWords.\n\n`).join("")}`;
  placesIn([text]);
  const from = Date.now();
  for (let i = 0; i < 20; i++) placesIn([`${text}more ${i}`]);
  expect((Date.now() - from) / 20).toBeLessThan(60);
});
