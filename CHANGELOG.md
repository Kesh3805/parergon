# Changelog

Nothing has been published to npm yet. From the first release on, this file lists what changed between versions, with what to do about anything that breaks.

## 0.1.0-alpha.0, not released

What the first alpha will contain:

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
