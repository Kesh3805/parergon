import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("never gives a summary inherited corners: in a browser it inherits from the slot it sits in, which has none", () => {
  for (const file of readdirSync("src").filter((f) => f.endsWith(".css"))) {
    const css = readFileSync(`src/${file}`, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    const wrong = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, selector, body]) => /summary(?::[\w-]+)?\s*(?:,|$)/.test(selector!.trim()) && /border-radius:\s*inherit/.test(body!));
    expect(wrong.map(([, selector]) => selector!.trim()), file).toEqual([]);
  }
});
