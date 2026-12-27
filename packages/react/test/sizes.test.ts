/**
 * Spacing and corners come from a short list, so that cards beside each other keep one rhythm.
 * A size off the list is either a mistake or fits something that is drawn: then it goes in FITS, with what it fits.
 */
import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

const SPACE = [0, 2, 4, 6, 8, 10, 12, 14, 16, 20, 24, 28];
const CORNER = [0, 2, 4, 6, 8, 10, 12, 14, 16, 22, 999];

/** File, selector, property: what it fits. The end of a long selector is enough. */
const FITS: Record<string, string> = {
  "agents | .prg-a-findings) > li | padding-inline-start": "the dot before each line",
  "agents | .prg-a-feed > li::before | margin-top": "centres a 9px dot on its line",
  "extras | .prg-how summary::after | margin-top": "centres the arrow by eye",
  "extras | .prg-how[open] summary::after | margin-top": "centres the arrow by eye",
  "extras | .prg-box-track | margin-inline": "half a dot, so the end ones are whole",
  'extras | .prg-box-track [data-part="dot"] | margin-inline-start': "half a dot",
  "extras | .prg-even-plot | margin-inline": "half the slider's thumb under it",
  "extras | .prg-spread-field | margin-inline": "half a dot at its largest",
  "extras | .prg-roadmap-field | padding-top": "the row of dates above",
  "extras | .prg-draft-text input | margin": "the words on each side of a field",
  "grid | .prg-dgrid-scroll | margin": "the focus ring",
  "grid | .prg-dgrid-scroll | padding": "the focus ring",
  "grid | .prg-dgrid-sorts select | padding": "the arrow",
  "packs | .prg-o-head > :not(div) | margin-block": "centres a 26px badge on the title",
  "packs | .prg-parcel-events li | padding-inline-start": "the dot and the line",
  "packs | .prg-vitals-band i | margin": "half the marker",
  "packs | .prg-uptime-days | gap": "ninety days across a phone",
  "packs | .prg-recipe-steps li | padding-inline-start": "the step's number",
  "packs | .prg-loan-set input::-webkit-slider-thumb | margin-top": "centres a 24px thumb on a 6px track",
  "runs | .prg-dock-open | gap": "two lines that read as one",
  "runs | .prg-ws-tabs | padding": "the pill inside, 3px smaller all round",
  "runs | .prg-ws-notes | padding": "the list's bullets",
  "tool-answer | .prg-tool-all > summary::after | margin-block-start": "centres the arrow by eye",
  "tool-answer | .prg-tool-all[open] > summary::after | margin-block-start": "centres the arrow by eye",
  "styles | .prg-sr | margin": "hides text from sight only",
  "styles | .prg-code-copy | margin-inline-end": "a 26px pill in a 36px target",
  "styles | .prg-code-copy | padding": "a 26px pill in a 36px target",
  "styles | (> .prg-node > :not(.prg-kpi))) | gap": "the hairline between figures",
  "styles | :is(.prg-tablist, .prg-segmented) | padding": "the pill inside, 3px smaller all round",
  "styles | .prg-kpi:not(.prg-total) | padding-inline-end": "the button in the corner",
  "styles | .prg-chart-title | padding-inline-end": "the Data button",
  "styles | .prg-chart[data-parts] .prg-plot | margin-inline": "centres the ring",
  "styles | :is(.prg-field, .prg-ask-choice) select::picker(select) | padding": "the options' corners inside the list's",
  "styles | :is(.prg-field, .prg-ask-choice) select::picker(select) | border-radius": "the options' corners, plus the 5px between",
  "styles | :is(.prg-field, .prg-ask-choice) select option | border-radius": "the list's corners, less the 5px between",
  "styles | .prg-stepper | padding": "the buttons inside, 3px smaller all round",
  "styles | .prg-checklist .prg-icon | margin-top": "centres an 18px box on its line",
  'styles | .prg-checklist [data-icon="success"] | padding': "the tick inside its box",
  "styles | .prg-timeline li | padding": "the dot and the line",
  "viz | .prg-viz-views | padding": "the pill inside, 3px smaller all round",
};

const used = new Set<string>();
const off: string[] = [];
for (const name of readdirSync("src").filter((f) => f.endsWith(".css"))) {
  const file = name.slice(0, -4);
  const css = readFileSync(`src/${name}`, "utf8").replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, " "));
  // A rule's own declarations: what is between its selector and its end, with no rule inside.
  for (const rule of css.matchAll(/([^{};]+)\{([^{}]*)\}/g)) {
    const selector = rule[1]!.trim().replace(/\s+/g, " ");
    for (const [, prop, value] of rule[2]!.matchAll(/([\w-]+)\s*:\s*([^;]+)/g)) {
      const corner = /^border-[\w-]*radius$/.test(prop!);
      if (!corner && !/^(gap|row-gap|column-gap|padding[\w-]*|margin[\w-]*)$/.test(prop!)) continue;
      const list = corner ? CORNER : SPACE;
      // In a corner's calc, `+ 3px` is the room between two shapes that share a centre, and not a size of its own.
      const wrong = [...(corner ? value!.replace(/[+-] [\d.]+px/g, "") : value!).matchAll(/(?<![\w.])(\d*\.?\d+)px\b/g)].map((m) => Number(m[1])).filter((n) => !list.includes(n));
      if (wrong.length === 0) continue;
      const fits = Object.keys(FITS).find((k) => {
        const [f, s, p] = k.split(" | ");
        return f === file && p === prop && selector.endsWith(s!);
      });
      if (fits) used.add(fits);
      else off.push(`${file}: ${selector.slice(-70)} { ${prop}: ${value!.trim()} }`);
    }
  }
}

it("takes spacing and corners from the list, or says what they fit", () => expect(off).toEqual([]));
it("keeps no exception that is not needed", () => expect(Object.keys(FITS).filter((k) => !used.has(k))).toEqual([]));
