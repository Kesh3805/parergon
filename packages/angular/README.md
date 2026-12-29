# @parergon/angular

Turn AI responses into interfaces. An SDK for React and Angular that draws charts, tables, cards and forms from your app's own data, in answers people can edit.

Install it with `npm install @parergon/angular@alpha`. It is an alpha: names and props may still change. [How to install it](https://parergon.ostriumlabs.org/docs/angular/).

It draws every component and card of `@parergon/react`, from the same definitions and with the same stylesheets.

Add the styles in `angular.json`:

```json
"styles": ["src/styles.css", "@parergon/angular/styles.css"]
```

Answers are light or dark as the reader's system is, but your page does not change with them. Add `:root { color-scheme: light dark; }` to `src/styles.css`, or text outside the cards cannot be read in dark mode. If your page is always light, use `provideParergon({ theme: "light" })` instead.

```ts
import { ParergonMessage } from "@parergon/angular";
```

```html
<parergon-message [message]="answer" [data]="figures" [actions]="actions" />
```

With no model's layout, one is worked out from the data:

```ts
import { describeData } from "@parergon/angular/describe";
const result = { orders: [{ market: "Germany", paid: 420 }] }; // your tool's result
export const descriptors = describeData(result);
```

```html
<parergon-message [message]="words" [data]="result" [descriptors]="descriptors" />
```

`provideParergon({ theme, brand, motion, catalog, actions, urlPolicy, onDiagnostic })` sets what every message shares.

| Entry | What it holds |
|---|---|
| `@parergon/angular` | `<parergon-message>`, `provideParergon`, the catalog and `defineComponent` for your own components |
| `@parergon/angular/describe` | `describeData`, `tidy` and `toolDescriptors` for automatic mode |
| `@parergon/angular/brand` | Ready-made brands, and `checkBrand` for yours |
| `@parergon/angular/grid` | `<parergon-grid>`: a large table that sorts, filters and turns a selection into a question. Styles in `grid.css` |
| `@parergon/angular/viz` | `<parergon-chart>`: larger charts in SVG or Canvas, with keys, a table and spans to ask about. Styles in `viz.css` |
| `@parergon/angular/gate` | `<prg-gated-action>` and `provideGates`: the reader approves the exact plan your server prepared. Styles in `gate.css`, after `extras.css`, `packs.css` and `agents.css` |
| `@parergon/angular/runs` | `<parergon-run>` and `<parergon-workspace>`: places held for charts before their data, pins and a drawer. Styles in `runs.css` |
| `@parergon/angular/extras`, `/packs`, `/agents` | Cards for decisions, for businesses and for agents, as catalogs to spread into yours. Styles in `extras.css`, `packs.css` and `agents.css` |
| `@parergon/angular/tool-answer` | `<parergon-tool-answer>`: one tool result, drawn in one line. `/inspect` under it has `inspectResult`, which says what would be drawn. Styles in `tool-answer.css`, which has the others in it |
| `@parergon/angular/headless` | `ownCatalog`: answers drawn by your components only |
| `@parergon/angular/prompt` | What to tell a model, and how to read what it says |
| `@parergon/angular/adapters` | `fromUIMessage` for the AI SDK, and the same for A2UI and AG-UI |
| `@parergon/angular/ask` | `<parergon-ask-part>` and `<parergon-ask-answer>`: answers to questions about your rows. Styles in `ask.css`. Your server takes `createDesk` from `/ask/server`, or `openTable` from `/ask/sql` for rows in a database |
| `@parergon/angular/decide` | `attributeBetween` and the other sums behind a change, for your own cards |
| `@parergon/angular/feed` | An app's own events, folded into answers |
| `@parergon/angular/experience` | `<parergon-experience>`: how it feels and moves. Styles in `experience.css` |

It draws on a server too.

Needs Angular 22.2 or newer. Docs: https://parergon.ostriumlabs.org/docs/angular/

Apache-2.0.
