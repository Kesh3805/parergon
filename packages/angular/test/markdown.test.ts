/** Angular's Markdown: built from the sanitized tree, never from HTML, and updated in place while it streams. */
import { TestBed, type ComponentFixture } from "@angular/core/testing";
import axe from "axe-core";
import { PrgMarkdown } from "../src/public-api";

async function show(text: string, streaming = false, policy?: object): Promise<ComponentFixture<PrgMarkdown>> {
  const f = TestBed.createComponent(PrgMarkdown);
  f.componentRef.setInput("text", text);
  f.componentRef.setInput("streaming", streaming);
  if (policy) f.componentRef.setInput("urlPolicy", policy);
  await f.whenStable();
  await import("@parergon/markdown");
  for (let i = 0; i < 5 && f.nativeElement.classList.contains("prg-plain"); i++) {
    await new Promise((r) => setTimeout(r, 10));
    await f.whenStable();
  }
  return f;
}
const html = (f: ComponentFixture<PrgMarkdown>): HTMLElement => f.nativeElement;

it("draws headings, emphasis, lists and quotes", async () => {
  const c = html(await show("## Q3\n\nRevenue **grew** and *held*.\n\n- North\n- South\n\n> Provisional"));
  expect(c.querySelector("h2")!.textContent).toBe("Q3");
  expect(c.querySelector("strong")!.textContent).toBe("grew");
  expect(c.querySelector("em")!.textContent).toBe("held");
  expect([...c.querySelectorAll("li")].map((l) => l.textContent)).toEqual(["North", "South"]);
  expect(c.querySelector("blockquote")!.textContent!.trim()).toBe("Provisional");
  expect(c.classList.contains("prg-markdown")).toBe(true);
});

it("never lets raw HTML through", async () => {
  const c = html(await show('Hi <script>window.hit = 1</script><img src=x onerror="window.hit = 1"> <iframe src="https://evil.example"></iframe>\n\n<b onclick="x()">bold</b>'));
  expect(c.querySelector("script, iframe, [onerror], [onclick]")).toBeNull();
  expect((window as { hit?: number }).hit).toBeUndefined();
});

it("follows a link only when the policy allows it", async () => {
  const c = html(await show("[ok](https://example.com) and [bad](javascript:alert(1)) and [data](data:text/html,x)"));
  const a = c.querySelector("a")!;
  expect(a.getAttribute("href")).toBe("https://example.com");
  expect(a.getAttribute("rel")).toBe("noopener noreferrer nofollow");
  expect(a.getAttribute("target")).toBe("_blank");
  expect([...c.querySelectorAll(".prg-link-blocked")].map((s) => s.textContent)).toEqual(["bad", "data"]);
  expect(c.querySelectorAll("a")).toHaveLength(1);
});

it("loads no image unless its origin is allowed", async () => {
  expect(html(await show("![Chart](https://cdn.example.com/a.png)")).querySelector(".prg-image-blocked")!.textContent).toBe("[image: Chart]");
  const c = html(await show("![Chart](https://cdn.example.com/a.png)", false, { origins: ["https://cdn.example.com"] }));
  expect(c.querySelector("img")!.getAttribute("loading")).toBe("lazy");
});

it("puts tables in a named scroll region, and gives task boxes a name", async () => {
  const c = html(await show("| Region | Revenue |\n| - | -: |\n| North | $1.9M |\n\n- [x] Closed\n- [ ] Audited"));
  expect(c.querySelector(".prg-scroll[role=region][aria-label='Table: Region, Revenue'] > table")).not.toBeNull();
  expect([...c.querySelectorAll("td")].map((td) => td.getAttribute("style"))).toEqual([null, "text-align: right;"]);
  expect([...c.querySelectorAll("input[type=checkbox]")].map((i) => [i.getAttribute("aria-label"), i.hasAttribute("disabled")])).toEqual([["Done", true], ["Not done", true]]);
  const result = await axe.run(c, { rules: { "color-contrast": { enabled: false }, region: { enabled: false } } });
  expect(result.violations).toEqual([]);
});

it("frames code with its language and a copy button", async () => {
  const c = html(await show("```ts\nconst a = 1;\n```"));
  expect(c.querySelector(".prg-codeblock .prg-code-head span")!.textContent).toBe("ts");
  expect(c.querySelector("pre.prg-code")!.getAttribute("data-language")).toBe("ts");
  expect(c.querySelector("pre.prg-code code")!.textContent).toBe("const a = 1;\n");
  expect(c.querySelector("button.prg-code-copy")!.textContent).toBe("Copy");
});

it("keeps money as money, and draws maths as MathML", async () => {
  expect(html(await show("It cost $960 against $560.")).textContent).toContain("$960 against $560");
  const f = await show("The area is $\\pi r^2$.");
  for (let i = 0; i < 50 && !html(f).querySelector("math"); i++) {
    await new Promise((r) => setTimeout(r, 20));
    await f.whenStable();
  }
  const math = html(f).querySelector("math");
  expect(math?.namespaceURI).toBe("http://www.w3.org/1998/Math/MathML");
});

it("grows a streaming paragraph in place, so it fades in once", async () => {
  const f = await show("Revenue grew", true);
  const p = html(f).querySelector("p")!;
  expect(html(f).hasAttribute("data-streaming")).toBe(true);
  f.componentRef.setInput("text", "Revenue grew in the third quarter");
  await f.whenStable();
  expect(html(f).querySelector("p")).toBe(p);
  expect(p.textContent).toBe("Revenue grew in the third quarter");
  f.componentRef.setInput("text", "Revenue grew in the third quarter.\n\n## Next");
  f.componentRef.setInput("streaming", false);
  await f.whenStable();
  expect(html(f).querySelector("p")).toBe(p);
  expect(html(f).querySelector("h2")!.textContent).toBe("Next");
  expect(html(f).hasAttribute("data-streaming")).toBe(false);
});
