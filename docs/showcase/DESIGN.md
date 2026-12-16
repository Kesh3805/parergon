# Showcase design

The showcase is a host product that embeds Parergon, not a second Studio (PRD §12: "independent application shell and original visual design"). It answers one question: what does an assistant built on Parergon feel like to use?

## Direction: The frame

A *parergon* is the frame around a work. So the showcase is a gallery wall: every answer hangs in an oxblood frame, and one quiet line above it says what it is made of and how many events built it. Chosen by the product owner on 15 Dec 2026 from three drawn directions; the other two were a printer's press proof and a transit map.

- **The frame is the only ornament.** One flat band of oxblood with round corners that follow the panels inside it. A square, thicker frame with an inner shadow was used until 16 Dec 2026 and rejected in review as dated. Mitred, shaded sides were tried and dropped: they read as a bevelled CSS border. Nothing else on the page has a shadow deeper than a card's.
- **One typeface.** Familjen Grotesk (OFL, bundled through Fontsource), from 14 px labels to 40 px questions. Weight and size carry the hierarchy.
- **Colours.** Wall #dfe3e4, the mat inside the frame #f1f3f3, cards and labels #ffffff, ink #15181a, oxblood #7c1023. At night: wall #101314, paper #1c2022, and the accent becomes #f09aa8 where it carries text and #cc415c where it fills a button or slider (a pink button outshone the frame).
- **Answers wear the host's brand.** Messages render in the SDK's `Gallery` preset, so controls and charts match the wall. An answer's figures, chart and controls share one white card on the mat (ADR-022), and the line under them names the sample data they come from.

### History

The first version was editorial: warm paper, a Newsreader serif and a green accent, with numbered conversations. It was rejected in review as generic. Its stylesheet is kept at [archive/showcase-v1-editorial.css](archive/showcase-v1-editorial.css) and is not built or imported.

## Layout

- **Desktop:** the collection on the left (wordmark, the questions, links, theme), the works on the right, and the composer under them. Over the work, the line that says what it is made of, and the Rich or Markdown switch in the corner. A card in the left column used to hold both; it broke up the list and repeated the question, so it went on 16 Dec 2026. The question is the title inside the frame.
- **Narrow (960 px and below):** the left column becomes a header with a strip of conversation names and a Menu button. Over the work only the switch stays, so the answer starts high on the first screen. A table too wide for the screen shows a shadow at its edge.
- **Scrolling:** a new question scrolls to the top and its answer grows beneath it. The log never follows the stream, so the reader keeps their place.
- **Questions are `h2`s:** a screen reader can jump between works, and an answer's own headings sit at the right level.

## Honesty

The composer note says every answer is recorded and streamed through the real engine, and that no model is called. The line over the work is computed from the message and the events delivered, never written by hand. Typed questions are routed to a recorded answer by keyword; anything else gets a reply that says so. All figures are sample data about fictional companies.

## Motion

A new work is hung: it settles 10 px onto the wall and its shadow tightens, once. The blocks inside then arrive with the SDK's own motion (ADR-019), not one written for this site. Three small dots show that an answer is still arriving. Reduced motion delivers each answer at once and removes animations and transitions.
