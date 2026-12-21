/** Angular's Markdown must draw what React's does: the same files (packages/markdown/test/drawn). */
import { TestBed } from "@angular/core/testing";
import { samples, serialize } from "@parergon/markdown/samples";
import { PrgMarkdown } from "../src/public-api";

it.each(Object.entries(samples))("%s", async (name, text) => {
  const f = TestBed.createComponent(PrgMarkdown);
  f.componentRef.setInput("text", text);
  await f.whenStable();
  await import("@parergon/markdown");
  const host = f.nativeElement as HTMLElement;
  for (let i = 0; i < 250 && (host.classList.contains("prg-plain") || (name === "math" && !host.querySelector("math"))); i++) {
    await new Promise((r) => setTimeout(r, 20));
    await f.whenStable();
  }
  // React's element is a div; Angular's is its own. What is inside must be the same.
  const drawn = [...host.childNodes].map(serialize).join("");
  await expect(`<div class="prg-markdown">${drawn}</div>`).toMatchFileSnapshot(`../../markdown/test/drawn/${name}.html`);
});
