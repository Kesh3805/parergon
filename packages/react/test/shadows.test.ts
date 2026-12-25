/** A blurred shadow is what Safari's engine takes longest to redraw, and every card has one: see ADR-024. */
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const css = readFileSync("src/styles.css", "utf8");
const layers = (shadow: string) => shadow.split(/,(?![^(]*\))/).map((l) => l.trim());
const blur = (layer: string) => parseFloat(layer.replace(/^inset /, "").split(/\s+/)[2] ?? "0");

it("gives a card's shadow one blurred layer at most, in either scheme", () => {
  const raises = [...css.matchAll(/--prg-raise:\s*([^;]+);/g)].map((m) => m[1]!);
  expect(raises).toHaveLength(3);
  for (const raise of raises) expect(layers(raise).filter((l) => blur(l) > 0), raise).toHaveLength(1);
  // The check must see the blurs that were there.
  expect(layers("0 0 0 1px color-mix(in srgb, red 6%, transparent), 0 1px 2px rgb(0 0 0 / 4%), 0 8px 24px -10px rgb(0 0 0 / 10%)").filter((l) => blur(l) > 0)).toHaveLength(2);
});
