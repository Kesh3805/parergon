import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("never asks for the system's own scrollbar, which has arrows on Windows, where the quiet one can be drawn", () => {
  for (const file of readdirSync("src").filter((f) => f.endsWith(".css"))) {
    const css = readFileSync(`src/${file}`, "utf8").replace(/@supports not selector\(::-webkit-scrollbar\) \{[\s\S]*?\n\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(css.match(/scrollbar-(?:width: (?!none)|color: ).*/g), file).toBeNull();
  }
});
