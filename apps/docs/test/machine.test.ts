import { describe, expect, it } from "vitest";
import { ALL } from "../src/content";
import { headOf, listed, machineFiles, markdownOf, questionsOf, titleOf, urlOf } from "../src/machine";
import { inline, markdown } from "../src/markdown";
import { PAGES, SITE } from "../src/site";

const files = machineFiles();
const graph = (html: string) => (JSON.parse(/ld\+json">(.*?)<\/script>/s.exec(html)![1]!) as { "@graph": { "@type": string }[] })["@graph"];

describe("the head of a page", () => {
  it("is its own: no two pages share a title or a description", () => {
    expect(new Set(ALL.map(titleOf)).size).toBe(ALL.length);
    expect(new Set(ALL.map((p) => p.description)).size).toBe(ALL.length);
  });

  it("has one address, crumbs that end at it, and data that is JSON", () => {
    for (const page of ALL) {
      const head = headOf(page);
      expect(head.match(/rel="canonical" href="([^"]+)"/)![1]).toBe(urlOf(page.path));
      const crumbs = graph(head).find((g) => g["@type"] === "BreadcrumbList") as unknown as { itemListElement: { item: string }[] };
      expect(crumbs.itemListElement.at(-1)!.item).toBe(urlOf(page.path));
    }
  });

  it("marks up questions only where the page shows them, in the page's words", () => {
    for (const page of PAGES) {
      const questions = questionsOf(page.path);
      expect(graph(headOf(page)).some((g) => g["@type"] === "FAQPage")).toBe(questions.length > 0);
      for (const { question, answer } of questions) {
        expect(markdownOf(page.path)).toContain(`### ${question}`);
        expect(answer.length).toBeGreaterThan(20);
      }
    }
    expect(questionsOf("charts-in-ai-chat")).toHaveLength(3);
  });
});

describe("the files", () => {
  it("a page is in the site map, or asks not to be listed, and never both", () => {
    const urls = [...files["sitemap.xml"]!.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
    expect(urls).toEqual([...new Set(urls)]);
    for (const page of ALL) {
      expect(urls.includes(urlOf(page.path)), page.path).toBe(listed(page));
      expect(headOf(page).includes('name="robots" content="noindex, follow"'), page.path).toBe(!listed(page));
    }
    for (const page of PAGES) expect(listed(page), page.path).toBe(true);
  });

  it("llms.txt links to every page of the docs, and says how to install it", () => {
    for (const page of PAGES) expect(files["llms.txt"]).toContain(`(${urlOf(page.path)}index.md)`);
    expect(files["llms.txt"]).toContain("npm install @parergon/react@alpha");
    // The shortest way that works comes before any other.
    expect(files["llms.txt"]).toMatch(/readResult\(result\)[^]*When a model plans/);
  });

  it("robots.txt keeps nobody out and names the site map", () => {
    expect(files["robots.txt"]).not.toMatch(/^Disallow/m);
    expect(files["robots.txt"]).toContain(`Sitemap: ${SITE}sitemap.xml`);
  });

  it("a Markdown page has nothing left to fill in, and no link that only works on the site", () => {
    for (const page of ALL) {
      const text = markdownOf(page.path);
      expect(text, page.path).not.toMatch(/^::|\{\{\w+\}\}|\]\(\//m);
    }
  });
});

describe("our Markdown", () => {
  it("lets bold and links reach across code, and leaves code alone", () => {
    expect(inline("**Use `a*b*` now** and [`x`](/y)")).toBe('<strong>Use <code>a*b*</code> now</strong> and <a href="/y"><code>x</code></a>');
    expect(inline("`<b>` & 1")).toBe("<code>&lt;b&gt;</code> &amp; 1");
    expect(markdown("## A `b`", () => "").headings).toEqual([{ level: 2, id: "a-b", text: "A b" }]);
  });
});
