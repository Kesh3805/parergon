import { describe, expect, it } from "vitest";
import { ALL } from "../src/content";
import { headOf, listed, machineFiles, markdownOf, questionsOf, titleOf, urlOf } from "../src/machine";
import { inline, markdown } from "../src/markdown";
import changelog from "../../../CHANGELOG.md?raw";
import react from "../../../packages/react/package.json";
import { asOf, before, RELEASED } from "../src/released";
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
      expect(text, page.path).not.toMatch(/^::|\{\{(\w+|\/?before[^}]*)\}\}|\]\(\//m);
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

describe("the version on npm", () => {
  const pages = import.meta.glob<string>("../src/pages/**/*.md", { eager: true, query: "?raw", import: "default" });

  it("is one that was released, and is not ahead of this repository", () => {
    expect(changelog).toContain(`## ${RELEASED},`);
    expect(before(react.version, RELEASED)).toBe(false);
    expect(files["llms.txt"]).toContain(`(${RELEASED}) on npm`);
    expect(JSON.parse(files["agents/capabilities.json"]!)).toMatchObject({ version: RELEASED, onNpm: true });
  });

  it("is written by hand on no page", () => {
    for (const [path, text] of Object.entries(pages)) expect(text.replace(/\{\{before [^}]+\}\}/g, ""), path).not.toMatch(/\d-alpha\.\d/);
  });

  it("puts versions in order", () => {
    const order = ["0.1.0-alpha.1", "0.1.0-alpha.2", "0.1.0-alpha.10", "0.1.0-beta.0", "0.1.0", "0.1.1-alpha.0", "0.2.0"];
    order.forEach((a, i) => order.forEach((b, j) => expect(before(a, b), `${a} before ${b}`).toBe(i < j)));
  });

  it("a note about what is missing goes when the version has it", () => {
    const text = "It holds.{{before 0.1.0-alpha.2}} Not in {{released}}.{{/before}} Next.";
    expect(asOf(text, "0.1.0-alpha.1")).toBe("It holds. Not in 0.1.0-alpha.1. Next.");
    expect(asOf(text, "0.1.0-alpha.2")).toBe("It holds. Next.");
    for (const [path, page] of Object.entries(pages)) expect(asOf(page, "9.0.0"), path).not.toMatch(/\{\{\/?before|alpha\.\d/);
  });
});
