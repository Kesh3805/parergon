# Showcase design

The showcase is a host product that embeds Parergon, not a second Studio (PRD §12: "independent application shell and original visual design"). It answers one question: what does an assistant built on Parergon feel like to use?

## Direction

- **Editorial, warm, quiet.** Paper-toned surfaces (#f7f4ee light, #141311 dark), ink text, one deep green accent (#1d5c48 light, #86cfb0 dark). No gradients, no glass, no decoration that is not information.
- **Two faces.** Newsreader (variable, optical sizing) for titles, conversation names and KPI values; Instrument Sans for reading and controls. Both are OFL and bundled through Fontsource, so nothing loads from a third party.
- **Answers wear the host's brand.** Messages render with a `Folio` brand passed to `ParergonProvider`, so cards, controls and charts match the shell. All of Folio's pairs pass `checkBrand`.

## Layout

- **Desktop:** a 300px rail (wordmark, the five conversations numbered 01–05 with their flagship and question, then the Answers and Theme controls) and a 760px reading column: header, conversation, composer.
- **Narrow (≤ 900px):** the rail becomes a header with a scrolling strip of conversation chips and a Display button that opens the controls.
- **Scrolling:** a new question scrolls to the top and its answer grows beneath it. The log never follows the stream, so the reader keeps their place.
- **Questions are `h2`s:** a screen reader can jump between turns, and an answer's own headings sit at the right level.

## Honesty

The composer note says every answer is recorded and streamed through the real engine, and that no model is called. Typed questions are routed to a recorded answer by keyword; anything else gets a reply that says so. All figures are sample data about fictional companies.

## Motion

Turns rise 6px as they appear. A three-dot indicator shows while an answer streams. Reduced motion delivers each answer at once and removes animations and transitions.
