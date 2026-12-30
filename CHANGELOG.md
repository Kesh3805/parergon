# Changelog

This file lists what changed between versions, with what to do about anything that breaks.

## Not released yet

**Fixed.** A table row with more cells than its header lost the ones past it. A second test on 72 new answers found it, in one of them ([ADR-073](docs/decisions/073-mcp-and-keep-place.md)).

**Fixed.** `readResult` and `readTools` open a result of the Model Context Protocol and draw its data, as `ToolAnswer` did. **If you wrote fixes for one,** take `/structuredContent` off the front of their paths.

**Fixed.** With `tool-answer.css` on the same page as `grid.css` or `runs.css`, the grid and the run lost most of their look, and some buttons could not be pressed.

**New.** A link to a heading of the same answer, such as `[Amount](#amount)`, takes the reader there. Before, only its words were shown ([ADR-074](docs/decisions/074-places-in-an-answer.md)). If a header of yours stays on top of the page, set `scroll-margin-top` on `.prg-markdown h2` and the other headings.

**New.** `KeepPlace` in Angular: `<div parergonKeepPlace [follow]="messages().length">`, from `@parergon/angular/grid`.

## 0.1.0-alpha.1, 29 December 2026

**Fixed.** Some answers lost words. On 72 answers by three models, 0.1.0-alpha.0 left out 259 of 24,828 words, in 6 answers: footnotes, the lines after a `<br>` in a table, and the titles of folded answers. None are left out now ([ADR-072](docs/decisions/072-nothing-lost.md)).

- HTML in an answer is read and not dropped. `<br>`, `<kbd>`, `<sub>`, `<details>`, lists and tables are drawn, without attributes. Any other tag is shown as text, so `List<String>` is whole. If you counted on tags such as `<thinking>` disappearing, take them out before you pass the text.
- Footnotes are drawn.
- Formulas written with `\(` and `\[` are drawn.

**New.** `onChange` on `ParergonMessage`, and `(changed)` in Angular, say what the reader changed in an answer. `changesForModel` puts it in words for the next question.

## 0.1.0-alpha.0, 29 December 2026

The first release. What is in it:

- Five packages at one version: `@parergon/core`, `@parergon/react`, `@parergon/angular`, `@parergon/cards` and `@parergon/markdown`.
- React 18 and 19, and Angular 22.2 or newer, with server rendering.
- 39 built-in components. 35 extras, 26 business cards and 15 agent cards are separate imports.
- Automatic mode: `readResult` lays out a tool's result with no model, and reports what it did not show.
- `ToolAnswer`, one line for one tool result: a receipt, a tracker or another finished card when the result is one, and charts and tables otherwise. `inspectResult` says what would be drawn. A skill for coding agents puts it in.
- In a chat bubble, `ToolAnswer` draws no cards of its own. Rows that do not fit are laid out field by field, long texts keep their lines, a status is a pill, and an error sent as data looks like one.
- A line says its highest or lowest value beside the latest one, when that is where the news is. Rows with a status and a date are a table, not bars.
- An app's own rules for plain elements, such as `button { … }`, no longer reach into cards, charts and tables. `ccy` is read as a currency everywhere.
- Amounts in one column or chart have the same decimals: €642.00 beside €1,284.50.
- Planned answers: a model sends a plan in JSON, which is checked before it is drawn. Every figure comes from your data.
- Streaming that holds up when events are lost, repeated or late.
- Ask your data: questions about rows, in answers the reader can change.
- Your own components in place of ours, one at a time or all of them.
- One package to install and import from. `/ask/server`, `/ask/sql`, `/adapters` and `/decide` are in the React and Angular packages, so nothing has to be imported from `@parergon/core`, which pnpm would not find.
- Messages from the AI SDK, and parts of A2UI 1.0 and AG-UI 1.0.
- Four brands, light and dark, with a contrast check.
- A large grid, larger charts, runs and gated actions, as imports of their own.

What is missing is on the [status page](https://parergon.ostriumlabs.org/docs/status/). Names and props may change between alphas.
