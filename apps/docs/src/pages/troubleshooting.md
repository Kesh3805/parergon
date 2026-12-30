Start with `onDiagnostic` on the provider. It names what was refused, where, and why. For a stream, `store.getDiagnostics(messageId)` has the same list.

## "Part of this answer could not be shown"

A plan is accepted whole or not at all, so one wrong part takes the plan with it. The usual reasons:

| What the diagnostic says | What to do |
|---|---|
| `component.unknown` | The component is not in the catalog. If it is your own, give the same catalog to the provider and to `registryFromCatalog` for the store |
| `binding.required` | A figure was typed. The model has to send a pointer |
| `binding.not-permitted` | This prop does not accept a pointer. The message lists the ones that do |
| `props.invalid` | A prop has the wrong shape, or is missing. The message names it |
| `action.*` | The store was not given your action names. Pass `policy: { actions: Object.keys(actions) }` |
| `surface.*`, `node.*` | A child that is not there, a loop, or a plan over a [limit](/protocol#limits) |

[Every code, with what to do about it](/agents#error-codes).

## Nothing appears at all

- **No styles.** Import `@parergon/react/styles.css` once.
- **An old id.** An answer that has ended takes no more events. Give each answer a new `messageId`.
- **A gap.** The store is waiting for a `seq` that never came. `message.stream` says so. See [When events are lost](/streaming#when-events-are-lost).
- **Data that is too large.** A message's data must be plain JSON: no dates, functions or classes. The diagnostic says what was found.

## "Attempted to call createAnswer() from the server"

Next.js treats a file as server code unless it says otherwise. Put `"use client"` at the top of the file that calls `createAnswer`. [More on Next.js](/your-design-system#in-next-js).

## A figure reads "Not available"

The pointer leads nowhere. Check it against your data: pointers start with `/`, use names exactly as they are spelled, and count rows from 0. If you pass the `data` prop, it replaces the stream's data.

## Data became a table, not a chart

The reason is written above the table. Most often a `unit` is missing, a line has no `time`, the dates are out of order, or the figures mix units.

## Coming from a Markdown renderer

`<ParergonMessage message={text} />` takes its place. Some things differ:

- Links open in a new tab, and only `https`, `http` and `mailto` work. A link to a heading of the same answer goes to it.{{before 0.1.0-alpha.2}} That is not in {{released}} yet, which shows its words.{{/before}}
- Images from other sites are blocked until you allow their origin with `url`. Doing so also limits links to the origins you list.
- HTML is never put on the page as HTML. `<br>`, `<kbd>`, `<sub>`, `<details>`, lists and tables are drawn as Markdown would draw them, without their attributes. Any other tag is shown as it was written, so `List<String>` keeps its `<String>`.
- Formulas may be written with `$` or with `\(` and `\[`.
- A footnote keeps the name the answer gave it, and stands where the answer wrote it.
- There are no plugins and no custom tags. For your own look, pass your own component as `markdown`.

## Testing plans

`normalizeMessage` and `validateSurface` from `@parergon/core` run without a browser, so a unit test can check the plans your model sends. Add that package to your development dependencies first. The [Studio](https://parergon.ostriumlabs.org/studio/) exports any of its answers as a Vitest test.
