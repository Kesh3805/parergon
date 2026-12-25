# @parergon/angular

Not on npm yet.

Show AI answers as figures, tables and callouts in Angular. The model picks the components, and your app supplies every figure.

It draws the whole built-in catalog of `@parergon/react` in the same markup, from the same definitions (`@parergon/core/catalog`) and the same stylesheet.

```ts
import { ParergonMessage } from "@parergon/angular";
import "@parergon/angular/styles.css";
```

```html
<parergon-message [message]="answer" [data]="figures" [actions]="actions" />
```

With no model's layout, one is worked out from the data:

```ts
import { describeData } from "@parergon/angular/describe";
descriptors = describeData(result);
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

Not here yet, and in `@parergon/react`: the cards of `extras` and `packs`, the agent cards, the experience layer and the model prompt. Server rendering has not been tried.

Needs Angular 22.2 or newer. Docs: https://parergon.ostriumlabs.org/docs/angular/

Apache-2.0.
