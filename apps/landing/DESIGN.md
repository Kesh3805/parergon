---
version: 1
name: Parergon
description: "The look of parergon.ostriumlabs.org: answers hung in an oxblood frame on a grey wall, Familjen Grotesk for everything but code, pill controls, and a light and a dark theme. Written from apps/landing/src/landing.css and the SDK's Gallery brand."
source:
  site: apps/landing/src/landing.css
  answers: packages/react/src/brand.ts (brands.gallery) and packages/react/src/styles.css
  siblings: apps/docs/src/docs.css, apps/showcase/src/showcase.css
colors:
  wall: "#DFE3E4"          # --wall: the page
  mat: "#F1F3F3"           # --mat: inside a frame
  paper: "#FFFFFF"         # --paper: code panels, the plain answer, the question bubble
  picked: "#FFFFFF"        # --picked: the chosen button in a toggle group
  groove: "#15181A1F"      # --groove: 12% ink; tracks, toggle groups, code chips, hover
  ink: "#15181A"           # --ink: text and headings
  ink-2: "#454D51"         # --ink-2: lead paragraphs, notes, the footer line
  frame: "#7C1023"         # --frame: the frame round live work, the mark, a highlighted value
  fill: "#7C1023"          # --fill: primary buttons and the filled part of a slider
  fill-hover: "#8C2D3D"    # --fill-hover
  on-fill: "#FFFFFF"       # --on-fill: text on --fill
  link: "#7C1023"          # --link: focus rings, and the colour a link takes when it is coloured
  lit: "#F3CCD3"           # --lit: a code chip that is lit while the slider moves
  refused: "#873400"       # --refused: a value the engine refused
  refused-wash: "#F6E3D8"  # --refused-wash: behind a refused value
  code-string: "#2B6A3C"   # --t-str
  code-tag: "#7C1023"      # --t-tag
  code-key: "#33557C"      # --t-key
  # Inside an answer (the SDK's Gallery brand, set on <ParergonProvider brand={brands.gallery}>)
  card: "#FFFFFF"          # --prg-surface
  card-text: "#15181A"     # --prg-text
  card-muted: "#555E62"    # --prg-muted: labels, captions, placeholders
  card-border: "#DDE1E2"   # --prg-border
  control-border: "#788085" # --prg-control-border
  accent: "#7C1023"        # --prg-accent
  accent-fill: "#A01F38"   # --prg-accent-fill: filled controls and the first chart series
  series: ["#A01F38", "#2B6CB8", "#A1770C", "#7A4FB0", "#2B8A63", "#C2571A"]
colors-dark:
  wall: "#0C0F10"
  mat: "#15191A"
  paper: "#181C1E"
  picked: "#454E52"
  groove: "#FFFFFF1C"      # 11% white
  ink: "#EDF0F1"
  ink-2: "#AAB4B8"
  frame: "#94203A"
  fill: "#CC415C"
  fill-hover: "#B43951"
  on-fill: "#FFFFFF"
  link: "#F09AA8"
  lit: "#5C1424"
  refused: "#FF9057"
  refused-wash: "#3A2216"
  code-string: "#8FD19E"
  code-tag: "#F09AA8"
  code-key: "#9EC3EA"
  card: "#262B2E"
  card-text: "#EDF0F1"
  card-muted: "#A6B0B4"
  card-border: "#353C3F"
  control-border: "#7F8A8F"
  accent: "#F09AA8"
  accent-fill: "#CC415C"
  series: ["#D9566E", "#4F8AE0", "#B08A14", "#A071E0", "#2FA37C", "#DD6D2F"]
typography:
  display:                 # h1
    fontFamily: Familjen Grotesk Variable
    fontSize: clamp(2.6rem, min(5.6vw, 10.5svh), 5.6rem)   # 41.6px to 89.6px
    fontWeight: 700
    lineHeight: 0.98
    letterSpacing: -0.045em
  heading:                 # h2, one per section
    fontFamily: Familjen Grotesk Variable
    fontSize: clamp(2.2rem, 4.4vw, 4.2rem)                 # 35.2px to 67.2px
    fontWeight: 700
    lineHeight: 0.98
    letterSpacing: -0.045em
  motto:                   # the footer line
    fontFamily: Familjen Grotesk Variable
    fontSize: clamp(2rem, 3.6vw, 3.25rem)
    fontWeight: 700
    lineHeight: 1.02
    letterSpacing: -0.04em
  wordmark:
    fontFamily: Familjen Grotesk Variable
    fontSize: 1.5rem       # 1.25rem at 720px and below
    fontWeight: 700
    letterSpacing: -0.035em
  lead:                    # the paragraph under a heading
    fontFamily: Familjen Grotesk Variable
    fontSize: 1.1875rem
    fontWeight: 400
    lineHeight: 1.55
  body:
    fontFamily: Familjen Grotesk Variable
    fontSize: 1.0625rem
    fontWeight: 400
    lineHeight: 1.55
  caption:                 # figcaption over each half of a pair
    fontFamily: Familjen Grotesk Variable
    fontSize: 1.125rem
    fontWeight: 600
  label:                   # .button and .quiet
    fontFamily: Familjen Grotesk Variable
    fontSize: 1rem
    fontWeight: 600
    lineHeight: 1
  toggle:                  # buttons in a toggle group
    fontFamily: Familjen Grotesk Variable
    fontSize: 1rem
    fontWeight: 500
    lineHeight: 1.1
  small:
    fontFamily: Familjen Grotesk Variable
    fontSize: 0.9375rem
    fontWeight: 400
  code-block:
    fontFamily: Geist Mono Variable
    fontSize: 0.8125rem    # 0.75rem with line height 1.7 for the example on phones
    fontWeight: 400
    lineHeight: 1.85
  code-inline:
    fontFamily: Geist Mono Variable
    fontSize: 0.875em
    fontWeight: 500
    lineHeight: 1.7
  answer:                  # text inside an answer, set by the SDK
    fontFamily: inherit
    fontSize: 1rem         # labels 0.8125rem, titles 1.0625rem, a leading figure up to 1.875rem
    lineHeight: 1.55
rounded:
  pill: 999px              # buttons, toggles, chips, tracks, the focus ring on links and buttons
  frame: 46px              # 36px at 720px and below
  pair-panel: 40px         # 30px at 720px and below
  panel: 32px              # code panels; 26px at 720px and below
  wall: 24px
  card: 20px               # --prg-radius in the Gallery brand
  bubble: "22px 22px 6px 22px"   # the question
  plain-answer: "46px 46px 46px 12px"
spacing:
  page-width: "min(1320px, 100% - 2 * clamp(22px, 5vw, 80px))"
  section: "clamp(96px, 10vw, 140px)"   # space above each section; 80px at 720px and below
  stack: 40px              # heading block to what it shows
  group: 24px              # 22 to 28px inside a group
  frame-padding: 34px      # 22px 18px at 720px and below
  frame-border: 10px       # 8px at 720px and below
  answer-scale: [4px, 8px, 12px, 16px, 24px]   # --prg-space-1 to --prg-space-6
  card-sizes: [2px, 4px, 6px, 8px, 10px, 12px, 14px, 16px, 20px, 24px, 28px]   # nothing else inside answers and cards
  card-corners: [2px, 4px, 6px, 8px, 10px, 12px, 14px, 16px, 22px, 999px]      # a size that fits a drawn shape is listed in packages/react/test/sizes.test.ts
shadows:
  lifted: "0 1px 2px rgb(21 24 26 / 14%), 0 10px 22px -12px rgb(21 24 26 / 35%)"
  hung: "inset 0 1px 0 rgb(255 255 255 / 18%), 0 1px 2px rgb(0 0 0 / 12%), 0 34px 60px -32px rgb(124 16 35 / 50%)"
  thumb: "0 1px 2px rgb(0 0 0 / 25%), 0 6px 14px -4px rgb(0 0 0 / 40%)"
motion:
  ease: cubic-bezier(0.22, 1, 0.36, 1)        # --ease, the site
  answer-ease: cubic-bezier(0.16, 1, 0.3, 1)  # --prg-ease, inside answers
  press: 120ms
  colour: 160ms to 200ms
  theme-change: 420ms
  longest: 560ms           # the first answer being drawn, once, when the page opens
components:
  button-primary:
    selector: .button
    backgroundColor: "{colors.fill}"
    hoverBackgroundColor: "{colors.fill-hover}"
    textColor: "{colors.on-fill}"
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: 0 24px
    minHeight: 48px
  button-quiet:
    selector: .quiet
    textColor: "{colors.ink}"
    decoration: underline in {colors.ink-2}, currentcolor on hover
    typography: "{typography.label}"
    rounded: "{rounded.pill}"
    padding: 0 8px
    minHeight: 48px
  toggle-group:
    selector: .switch, .trades
    backgroundColor: "{colors.groove}"
    item: "transparent, {colors.ink}, {typography.toggle}, min-height 44px, padding 0 20px"
    itemPicked: "{colors.picked} with {shadows.lifted}; state in aria-pressed"
    rounded: "{rounded.pill}"
  slider:
    selector: .hand input[type=range]
    track: "10px, {rounded.pill}, {colors.fill} up to the value, {colors.groove} after it"
    thumb: "32px white circle with {shadows.thumb}, 1.12 while held"
    height: 34px
  frame:
    selector: .framed, .live, .work, .as-interface
    border: "{spacing.frame-border} solid {colors.frame}"
    backgroundColor: "{colors.mat}"
    rounded: "{rounded.frame}"
    shadow: "{shadows.hung}"
  panel:
    selector: pre, .as-text, .ask
    backgroundColor: "{colors.paper}"
    shadow: "{shadows.lifted}"
    rounded: "{rounded.panel}"
  code-chip:
    selector: .hand code, .verdict code
    backgroundColor: "{colors.groove}"
    litBackgroundColor: "{colors.lit}"
    textColor: "{colors.ink}"
    typography: "{typography.code-inline}"
    rounded: "{rounded.pill}"
    padding: 2px 9px
  highlighted-value:
    selector: mark
    backgroundColor: "{colors.frame}"
    textColor: "#FFFFFF"
    refused: "{colors.refused} on {colors.refused-wash}, struck through"
    rounded: "{rounded.pill}"
  card:
    note: "Drawn by the SDK in the Gallery brand. Style it through the brand, never from the page."
    backgroundColor: "{colors.card}"
    textColor: "{colors.card-text}"
    rounded: "{rounded.card}"
---

# Parergon design

A *parergon* is the frame around a work, and the site is built on that one idea: a grey wall, and on it answers hung in an oxblood frame. The frame is the only ornament. Everything inside a frame is live, and is drawn by the SDK itself.

This file covers the shared look of the site at parergon.ostriumlabs.org, measured from its source. The landing page comes first, since it uses the look as it is. The [showcase](../showcase/DESIGN.md), the [Studio](../studio/DESIGN.md) and the [docs](../docs/DESIGN.md) have notes of their own. Where they differ from this file, theirs is the rule for that app.

## The landing page

The page at the root of the site. It has one job: show, before any explanation, that a model chooses the interface and the host supplies the figures.

### Direction: show it, then say it

The first screen is the claim beside one live answer in a plain oxblood frame. A slider moves June in the host's data: the total and the chart follow, and the plan's pointer lights up without changing.

- **The check is the centre of the page.** What the model sent stands beside what the reader sees, as ordinary readable code. Three buttons show a pointer (accepted), a typed figure (refused) and a figure in a sentence (not checked). The third is there because a careful reader would try it first.
- **Everything is the SDK at work.** The glass shows one answer as text and as interface. The refusal is the engine's, and the reason under it is the diagnostic it raised. The cards are the packs' own examples, except that the receipt was given a total that is $20 out, so that it can say so.
- **Shared look.** The wall, the oxblood and Familjen Grotesk come from the showcase. Geist Mono is only for code.

Tried and dropped: a frame round the whole page made of the plan's own characters. It read as noise.

Left out on purpose: a glow, a headline that types itself, a terminal look, small capital labels over headings.

### Honesty

The page says that its companies and figures are made up, that it calls no model, and that the package is not on npm. It says a *figure* typed where data belongs is refused, not that a model can never write a number: a title or a sentence still can.

### Without script

The page is rendered to HTML at build time, so the words, the answer and the links are there before any script runs.

### Addresses

The showcase was at the root until 17 Dec 2026. It is now at `showcase/`, and an old link to a conversation (`#c=…`) is sent on to it.

## Colour

Every colour is a custom property on `:root`, written with `light-dark()`, so one name holds both themes. The page follows the system theme until the reader picks one with the switch, which is then kept in `localStorage` under `parergon.landing.theme`.

### Surfaces, lowest first

| Name | Property | Light | Dark | Used for |
| --- | --- | --- | --- | --- |
| Wall | `--wall` | `#dfe3e4` | `#0c0f10` | The page |
| Mat | `--mat` | `#f1f3f3` | `#15191a` | Inside a frame |
| Paper | `--paper` | `#ffffff` | `#181c1e` | Code panels, the plain answer, the question bubble |
| Picked | `--picked` | `#ffffff` | `#454e52` | The chosen button in a toggle group |
| Groove | `--groove` | ink at 12% | white at 11% | Tracks, toggle groups, code chips, hover |

### Text

| Name | Property | Light | Dark | Used for |
| --- | --- | --- | --- | --- |
| Ink | `--ink` | `#15181a` | `#edf0f1` | Headings and text |
| Second ink | `--ink-2` | `#454d51` | `#aab4b8` | Lead paragraphs, notes, the footer line |

Two levels of text, no more. Inside an answer the SDK has its own muted colour, `--prg-muted` (`#555e62`, dark `#a6b0b4`), for labels and captions.

### Oxblood

One hue, in four roles. They share a value by day and part at night, because a deep red reads on a pale wall but not on a dark one.

| Name | Property | Light | Dark | Used for |
| --- | --- | --- | --- | --- |
| Frame | `--frame` | `#7c1023` | `#94203a` | The frame, the mark, a highlighted value |
| Fill | `--fill` | `#7c1023` | `#cc415c` | Primary buttons and the filled part of a slider |
| Fill, hovered | `--fill-hover` | `#8c2d3d` | `#b43951` | A primary button under the pointer |
| Link | `--link` | `#7c1023` | `#f09aa8` | Focus rings, and red text |

White is the only colour on a fill (`--on-fill`). A hovered fill moves away from white, never towards it.

### Everything else

| Name | Property | Light | Dark | Used for |
| --- | --- | --- | --- | --- |
| Lit | `--lit` | `#f3ccd3` | `#5c1424` | The code chip that lights while the slider moves |
| Refused | `--refused` | `#873400` | `#ff9057` | A value the engine refused |
| Refused wash | `--refused-wash` | `#f6e3d8` | `#3a2216` | Behind a refused value |
| Code string | `--t-str` | `#2b6a3c` | `#8fd19e` | Strings in the example |
| Code tag | `--t-tag` | `#7c1023` | `#f09aa8` | JSX tags in the example |
| Code key | `--t-key` | `#33557c` | `#9ec3ea` | Object keys in the example |

### Inside an answer

Answers are drawn by `<ParergonMessage>` in the SDK's Gallery brand (`brands.gallery` in `packages/react/src/brand.ts`). Its colours become `--prg-*` properties on each message, so cards, charts and controls match the wall without the page styling them.

| Role | Light | Dark |
| --- | --- | --- |
| Card | `#ffffff` | `#262b2e` |
| Card text | `#15181a` | `#edf0f1` |
| Card muted text | `#555e62` | `#a6b0b4` |
| Card border | `#dde1e2` | `#353c3f` |
| Control border | `#788085` | `#7f8a8f` |
| Accent (text) | `#7c1023` | `#f09aa8` |
| Accent fill | `#a01f38` | `#cc415c` |
| Chart series | `#a01f38` `#2b6cb8` `#a1770c` `#7a4fb0` `#2b8a63` `#c2571a` | `#d9566e` `#4f8ae0` `#b08a14` `#a071e0` `#2fa37c` `#dd6d2f` |

To change how an answer looks, spread the brand and change it there. Do not reach into `.prg-*` from the page.

### Contrast

Measured with the WCAG 2 formula. Every text pair passes AA, and nearly all pass AAA.

| Pair | Light | Dark |
| --- | --- | --- |
| Ink on wall | 13.8 | 16.8 |
| Second ink on wall | 6.7 | 9.1 |
| Second ink on mat | 7.8 | 8.4 |
| Ink on a code chip, on the mat | 12.6 | 11.3 |
| Ink on lit | 12.2 | 11.6 |
| White on fill | 10.7 | 4.7 |
| White on fill, hovered | 8.2 | 5.8 |
| White on frame (a highlighted value) | 10.7 | 8.3 |
| Refused on refused wash | 6.7 | 6.6 |
| Code string, tag, key on paper | 6.5, 10.7, 7.7 | 9.6, 8.1, 9.4 |
| Card muted text on card | 6.6 | 6.5 |
| Focus ring (link) on wall | 8.3 | 9.1 |
| Slider fill on mat (non-text, needs 3) | 9.6 | 3.8 |

## Type

Two families, both bundled through Fontsource, so nothing loads from a third party:

- **Familjen Grotesk Variable** for every word on the page, from the 15px note to the 90px headline. Weight and size carry the hierarchy: 400 for reading, 500 for navigation and toggles, 600 for buttons and captions, 700 for headings.
- **Geist Mono Variable** for code, and only for code.

Fallbacks: `ui-sans-serif, system-ui, sans-serif` and `ui-monospace, monospace`.

| Role | Size | Weight | Line height | Tracking |
| --- | --- | --- | --- | --- |
| Display (h1) | `clamp(2.6rem, min(5.6vw, 10.5svh), 5.6rem)` | 700 | 0.98 | -0.045em |
| Heading (h2) | `clamp(2.2rem, 4.4vw, 4.2rem)` | 700 | 0.98 | -0.045em |
| Motto | `clamp(2rem, 3.6vw, 3.25rem)` | 700 | 1.02 | -0.04em |
| Wordmark | 1.5rem (1.25rem on phones) | 700 | | -0.035em |
| Lead | 1.1875rem | 400 | 1.55 | |
| Body | 1.0625rem | 400 | 1.55 | |
| Caption | 1.125rem | 600 | | |
| Button | 1rem | 600 | 1 | |
| Toggle | 1rem | 500 | 1.1 | |
| Small | 0.9375rem | 400 | | |
| Code block | 0.8125rem | 400 | 1.85 | |
| Inline code | 0.875em | 500 | 1.7 | |

Headings use `text-wrap: balance`, and paragraphs `text-wrap: pretty`. Figures that change, such as the slider's value, use `font-variant-numeric: tabular-nums`. A line of reading text stays under about 34em.

## Layout

- **Page width:** `min(1320px, 100% - 2 * clamp(22px, 5vw, 80px))`, centred.
- **First screen:** the claim beside a live answer, in two columns of 11 to 10, filling the screen's height. One column at 1020px and below.
- **Sections:** `clamp(96px, 10vw, 140px)` above each (80px on phones). Each opens the same way: the heading, a paragraph under it, then what it shows, 40px below.
- **Pairs:** what was sent beside what came of it, in two columns, one above the other at 1020px and below.
- **Inside groups:** 22px to 28px between items.
- **Answers:** the SDK spaces its own parts on a 4px scale (4, 8, 12, 16, 24).

At 720px and below, rows of cards and rows of toggles become one strip that scrolls sideways with snap points, rather than a tall stack. The page itself never scrolls sideways (`html { overflow-x: clip }`), and each strip is `position: relative`, so nothing inside it can widen the page and let a phone zoom out.

## Shape and depth

- **Pills (999px)** for every control: buttons, toggles, chips, slider tracks. The focus ring follows the same curve.
- **Nested corners:** a frame is 46px, the panels in a pair 40px, code panels 32px, the card wall 24px, cards 20px. Each step in is smaller, so corners nest. On phones these become 36, 30 and 26px.
- **The frame:** 10px of `--frame` (8px on phones) round the mat, lit along its top edge and with a long soft shadow under it (`--hung`). Only live work is framed.
- **Paper:** code panels, the plain answer and the question bubble sit on `--paper` with a small two-part shadow (`--lifted`). Nothing else casts a shadow.

## Components

- **Primary button** (`.button`): `--fill`, white 600 text, 48px tall, 24px each side, a pill. Hover is `--fill-hover`. One per group.
- **Quiet button** (`.quiet`): ink text, underlined in second ink, the underline darkening on hover. Same height as the primary, so the two sit on one line.
- **Toggle group** (`.switch`, `.trades`): buttons in a groove. The chosen one is `--picked` with the `--lifted` shadow, and its state is in `aria-pressed`. Each is at least 44px tall.
- **Theme switch** (`.theme`): a 44px round button showing the theme it would change to. The new theme spreads from it as a circle.
- **Slider** (`.hand input`): a 10px pill track, `--fill` up to the value and groove after it, and a 32px white thumb that grows a little while held.
- **Code chip:** inline code in a groove pill. While the slider moves, the pointer it changes lights up in `--lit`.
- **Highlighted value** (`mark`): white on `--frame` in a pill. When the engine refuses it, it turns `--refused` on `--refused-wash` and is struck through.
- **Cards:** drawn by the SDK. The page only lays them out.

## Motion

- **Easing:** `cubic-bezier(0.22, 1, 0.36, 1)` on the page; the SDK uses `cubic-bezier(0.16, 1, 0.3, 1)` inside answers.
- **Press:** buttons scale to 0.97 in 120ms.
- **Colour:** 160ms to 200ms.
- **Theme change:** 420ms, a circle from the switch; the icons turn in 420ms.
- **Once, when the page opens:** the plain answer blurs out (520ms) as the drawn one comes in (560ms). Cards hang 14px onto the wall in 420ms, 55ms apart.

Nothing on the page takes longer than 560ms, and nothing loops.

## Access

- **Focus:** a 2px `--link` ring, 3px out, on every link, button, input and scrolling region.
- **Targets:** at least 44px for any control; buttons are 48px.
- **Reduced motion:** every animation and transition stops, and the theme changes at once.
- **Forced colours:** the chosen toggle gets a `Highlight` outline, and buttons get a line, since fills are dropped.
- **Without script:** the page is rendered to HTML at build time, so the words, the answers and the links are there. Controls that need script are hidden.
- **Hover:** hover styles are inside `@media (hover: hover)`, so they do not stick after a tap.
- **Checked:** the landing page's end-to-end tests run axe in both themes and fail on any violation.

## Do

- Put the page on `--wall`, and lift work in small steps: mat inside a frame, paper for panels.
- Keep text to ink and second ink.
- Use oxblood for the frame, the one primary action in a group, and focus. Use `--fill` for anything filled, `--frame` for the frame, `--link` for red text and rings.
- Set headings in Familjen Grotesk at 700 with -0.045em tracking.
- Make controls pills, at least 44px tall.
- Let corners nest: each surface inside another has a smaller radius.
- Style answers through the brand passed to `<ParergonProvider>`.
- Keep a new colour readable in both themes, and check it against the table above.

## Don't

- Frame anything that is not live.
- Add a third family, or use Geist Mono outside code.
- Fill a large area or set body text in oxblood.
- Put red text on a fill, or lighten a fill on hover at night.
- Add a glow, a headline that types itself, a terminal look, or small capital labels over headings. All were left out on purpose.
- Make a transition slower than 420ms, or anything that loops.
- Style `.prg-*` classes from the page.

## Where the sites differ

The docs and the showcase share this wall and oxblood. Two small differences remain: their second ink is `#4b5357` (dark `#a6b0b4`) where the landing page uses `#454d51` (dark `#aab4b8`), and the docs set code in the system monospace rather than Geist Mono. The Studio is a tool and has its own denser look; see its own design page.
