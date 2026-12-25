`@parergon/angular` shows the same answers in an Angular app. It reads the same messages and checks them against the same component definitions as React (`@parergon/core/catalog`; a test holds the two equal). It writes the same markup, so the same stylesheet gives it the same look. The model still never supplies a figure: every number comes from your data.

It draws every component in React's built-in catalog:

| Kind | Components |
|---|---|
| Words | Heading, Text, Markdown, Callout, CodeBlock, Citation, Image |
| Layout | Stack, Row, Grid, Card, Section, Divider, Tabs, Accordion |
| Figures | Kpi, Table, KeyValue, Progress, Ranking, Gauge, Steps, Checklist, Timeline, Calculation |
| Charts | LineChart, BarChart, DonutChart, Sparkline |
| Controls | Select, Segmented, Choices, Slider, Stepper, TextField, Checkbox, Switch |
| Actions | Button, Form |

Charts are drawn from geometry in `@parergon/core/catalog` (`lineChart`, `barChart`, `donutChart`, `sparkline`): ticks, paths, bars, slices, labels and the sentence a screen reader hears. A test in the React package holds React's charts to the same numbers, so a chart reads the same in both. As in React, a chart redraws at the width it is given, pointing at it reads the values out where a legend would be, every chart keeps its data table, and a chart that would mislead (parts that are not a whole, more series than can be told apart, one point for a line) is replaced by its table, saying why.

Text is Markdown, from `@parergon/markdown`, the same parser and sanitizer React uses: GFM tables and task lists, code with a copy button, footnotes, and maths drawn as MathML. Raw HTML is dropped, and the page is built element by element from the sanitized tree; nothing is set with `innerHTML`. Links follow `urlPolicy` (by default https, http and mailto), and images load only from origins it allows. The parser loads on first use, with the text shown as its paragraphs until then, and KaTeX only when a block holds maths. While an answer streams, only the block that changed is parsed, and a paragraph that grows stays the same element. Ten samples are drawn by both renderers and compared with one set of files, so the two produce the same DOM.

A component this package does not know shows its words, never a blank, and the message's checks refuse it.

The cards of `extras`, `packs` and `agents` are here too, and so are `prompt`, `feed`, `experience` and `headless`. React has one thing this package does not: `KeepPlace`, which holds the page still while a conversation above it changes.

A test draws every one of those cards in both packages, from ordinary data and from awkward data, uses its controls, and compares the two. A browser then draws them all with both, and compares the place, size and look of every element. Another installs the package in new Angular apps, on 22.2.0 and on the newest version, builds them, draws the page on a server and lets a browser take it over.

It has not been used in a real app outside this project.

## Install

```sh
npm install @parergon/angular @parergon/core
```

Add the styles in `angular.json`, beside your own:

```json
"styles": ["src/styles.css", "@parergon/angular/styles.css"]
```

It needs Angular 22.2 or newer. It is published in Angular's partial format, so your app's compiler finishes it. Tested on 22.2.0 and 22.3.4.

Markdown brings one small CommonJS module, and Angular's builder warns about it. To say you know, add `"allowedCommonJsDependencies": ["extend"]` to the build options in `angular.json`.

## A finished answer

```ts
import { Component } from "@angular/core";
import { ParergonMessage } from "@parergon/angular";

@Component({
  selector: "app-answer",
  imports: [ParergonMessage],
  template: `<parergon-message [message]="answer" [data]="figures" (diagnostic)="log($event)" />`,
})
export class Answer {
  answer = /* the message the model wrote */;
  figures = { revenue: 4812000, change: 382000 };
  log = console.warn;
}
```

`message` takes the same JSON the React renderer takes, or plain text. `data` is yours: a `Kpi` whose value is bound to `/revenue` shows `$4,812,000`, and a literal number from the model is refused. If a figure is missing or null, the answer says so ("No value", "Not available"), never 0. `diagnostic` reports each thing refused or corrected, once.

## Laid out from the data

Give `descriptors` and a message with no layout of its own, and the layout is worked out from the data. `describeData` writes the descriptors from a tool's result, with fixed rules and no model:

```ts
import { describeData } from "@parergon/angular/describe";

result = await this.api.orders();
descriptors = describeData(this.result);
```

```html
<parergon-message message="Orders are up." [data]="result" [descriptors]="descriptors" />
```

Work them out once for each result and not in the template, where they would be worked out again at every check. A `computed` does that. `toolDescriptors` does the same for the tool results in a message, by the tool's name. `tidy` opens nested results first, and corrections work [as they do in React](/automatic). [How the layout is chosen](/how-it-works).

`mode` says who may lay an answer out:

- `"auto"` (the default): the model's layout if there is one, else one from `descriptors`
- `"planned"`: the model's only
- `"markdown"`: words only

A source named in a descriptor's `provenance` is shown under its figures in every mode.

## Settings every message shares

```ts
import { provideParergon } from "@parergon/angular";
import { brands } from "@parergon/angular/brand";

bootstrapApplication(App, {
  providers: [provideParergon({ theme: "system", brand: brands.graphite, onDiagnostic: (d) => console.warn(d.code, d.message) })],
});
```

It also takes `motion`, `catalog`, `actions`, `urlPolicy`, `cents` and `markdown` (a component of yours that draws Markdown in place of ours). Give a function to `inject` your services and return a signal, so that a theme switch reaches every answer. An input on a message wins over the shared setting. A route or a component can provide its own.

## Your own components

```ts
import { defaultCatalog, defineComponent, s, type PrgPart } from "@parergon/angular";

@Component({ selector: "app-seats", template: `<p>{{ part().props.free }} seats free</p>` })
class Seats {
  readonly part = input.required<PrgPart<{ free: number }>>();
}

const catalog = {
  ...defaultCatalog,
  Seats: defineComponent<{ free: number }>({
    definition: { type: "Seats", role: "data", props: s.object({ free: s.number() }), bindable: ["free"], requiresBinding: ["free"] },
    component: Seats,
    fallbackText: (p) => `${p.free} seats free`,
  }),
};
```

`part()` holds the checked props, `state` for local state and `action(name)` for a registered action. `<prg-children [part]="part()" />` draws what is inside. With `requiresBinding`, a number the model typed is refused. If your component throws, the reader gets `fallbackText` and the rest of the answer stays.

### In place of ours

To draw a type Parergon already knows with your component, swap it. Its rules stay: the same props are checked, and its figures still come only from your data.

```ts
import { defaultCatalog, replaceComponents } from "@parergon/angular";

const catalog = replaceComponents(defaultCatalog, { Kpi: MyMetric });
```

### Only yours

```ts
import { ownCatalog, type StandardProps } from "@parergon/angular/headless";

@Component({ selector: "app-table", template: `<table mat-table [dataSource]="$any(part().props.rows ?? [])">…</table>` })
class MyTable {
  readonly part = input.required<PrgPart<StandardProps<"Table">>>();
}

provideParergon({ catalog: ownCatalog({ components: { Table: MyTable, Kpi: MyMetric } }) });
```

Only `Table` is needed. A figure or a chart you have not connected is said in your table with the same numbers, and a container draws what it holds and nothing round it. Leave `styles.css` out and nothing looks like ours. `Button`, `Form` and controls have to be connected before an answer may use them. Give `provideParergon` a `markdown` component to draw the words your way.

## More cards

```ts
import { defaultCatalog } from "@parergon/angular";
import { extraCatalog } from "@parergon/angular/extras";
import { packs, suggest } from "@parergon/angular/packs";
import { agentCatalog } from "@parergon/angular/agents";

provideParergon({ catalog: { ...defaultCatalog, ...packs.shop.catalog } });
```

Each has a stylesheet: `extras.css`, `packs.css`, `agents.css`. They are the [business cards](/business-cards) and [agent cards](/agent-cards) React has, drawn from the same source by a small renderer that comes with them (Preact, 12 KB with what it needs). There is no React in them. An app that imports none of these entries ships none of it. Compressed, `extras` adds 67 KB, `agents` 48 KB, `packs` 92 KB with the extras in it, and all three 103 KB. Load them with a route if your first page does not need them.

## Answers to questions about your data

```html
<parergon-ask-answer [answer]="answer" [data]="rows" (changed)="keep($event)" />
```

It comes from `@parergon/angular/ask`, with `ask.css`. A model says what a question means, and the figures are worked out from your rows. [How that works](/ask), and [a whole chat in Angular](https://github.com/Kesh3805/parergon/tree/main/examples/ask-angular).

## Tell a model what it may use

```ts
import { promptFor } from "@parergon/angular/prompt";
```

It is the same code as [React's](/models-and-agents), and takes the same catalogs.

## How it feels

```html
<parergon-experience profile="balanced" density="compact">
  <parergon-message [message]="answer" [data]="figures" />
</parergon-experience>
```

Profiles, recipes and nesting work as [in React](/experience). Its styles are in `experience.css`. In a component of yours, `injectMotion("artifact.hydrate")` is a signal that says whether to move, for how long and how. A reader who asks for less motion always gets it.

## On a server

Answers, cards and the grid are drawn on the server, with the text already formatted. The browser takes the page over without a flash. The cards above are drawn once more by the browser, in place.

## Controls

A control writes one value of the answer's local state, under its `stateKey`. Anything bound to `{ "state": "…" }` with that key follows at once: a table's filter, a chart, a Calculation, another control. Nothing goes to your server. Choices made in an answer last as long as its message `id` does; a message with another `id` starts from its defaults.

They are native inputs, so the keyboard and screen readers work as they do anywhere. A field keeps its focus, its caret and what is half typed while the rest of the answer streams in. Movement (a slider coming to rest on a step, the pill behind the chosen option) is left out for readers who ask for less motion.

## Actions

A `Button` or a `Form` can only run an action your app registers. An answer that names any other is refused before it is drawn.

```ts
import type { HostActions } from "@parergon/angular";

actions: HostActions = {
  hold_rooms: {
    confirm: (p) => `Hold ${p?.["rooms"]} rooms?`,
    schema: holdSchema, // optional: Zod, Valibot, ArkType or any Standard Schema
    handler: async (payload, { actionId }) => {
      await this.api.hold(payload, actionId);
      return { message: "Held for five days" };
    },
  },
};
```

```html
<parergon-message [message]="answer" [data]="figures" [actions]="actions" />
```

- `confirm` asks first, with a string or a function of the payload. A string is shown with the payload under it. The question takes focus, not its Confirm button, so a second Enter does not answer it. What was confirmed is what is sent: if the payload changes while the question is open, the question closes. Throw an Error to refuse with its message.
- `schema` checks the payload as it is sent. One that does not match is not sent.
- `handler` runs once per press; a second press while it runs does nothing. The answer shows "Working…", then "Done" or the `message` you return, or the message of the Error you throw. `actionId` is new for each attempt, so your server can ignore a repeat.
- `diagnostic` reports `action.rejected` and `action.failed`.

Your server must still check who is asking. The payload comes from the model and the reader.

## While it streams

Feed events to a store from `@parergon/core` and give the component the store:

```ts
import { createEngineStore } from "@parergon/core";
import { standardRegistry } from "@parergon/angular";

store = createEngineStore({ registry: standardRegistry, policy: { actions: Object.keys(actions) } });
// on each event from your server:
this.store.dispatch(event);
```

```html
<parergon-message [store]="store" messageId="m1" />
```

A store checks each surface as it arrives, so it needs the names of your actions too; leave `policy` out if you have none.

The component follows the store with signals and is `OnPush`. It works without zone.js.

## Themes

`theme` is `"system"` (the default), `"light"` or `"dark"`, as in React. `brand` takes the same object as [React's](/theming), and `motion="none"` turns movement off. Movement is always off for readers who ask their system for less.

An element of yours that holds a part outside any message (a gated action, for example) needs `prgScope`, which gives it the theme and brand: `<div prgScope>…</div>`.

## The grid and larger charts

```ts
import { ParergonGrid } from "@parergon/angular/grid";
import { ParergonChart } from "@parergon/angular/viz";
```

```html
<parergon-grid id="stores" title="Stores" [fields]="fields" [data]="rows" [onAsk]="ask" />
<parergon-chart [spec]="spec" [data]="months" [onAsk]="ask" />
```

Their styles are `grid.css` and `viz.css`, added as above. They take the same fields and specs as [React's](/charts). `onAsk` is a function and not an event: with it there is a button to ask about a selection, and without it there is none. Put charts in an element with `prgVizGroup` to read them at the same point together.

## Gated actions

```ts
import { PrgGatedAction, provideGates } from "@parergon/angular/gate";

providers: [provideGates({ actions: { refund_order: { label: "Refund an order", prepare, execute } } })];
```

```html
<div prgScope><prg-gated-action action="refund_order" [input]="orderId" /></div>
```

Add `extras.css`, `packs.css`, `agents.css` and then `gate.css`, in that order. The rules, and what your server must still check, are in [Gated actions](/gated-actions). To let an answer show one, spread `gateCatalog` into your `catalog`.

## Runs and the workspace

```ts
import { createRunStore, ParergonRun, ParergonWorkspace } from "@parergon/angular/runs";

run = createRunStore({ registry: standardRegistry });
// on each event from your server:
this.run.push(event);
```

```html
<parergon-workspace [(dock)]="dock">
  <parergon-run [store]="run" [text]="answerText" />
</parergon-workspace>
```

Its styles are `runs.css`. The events are the ones in [Runs and artifacts](/runs), and pins work as in [Workspace](/workspace). Pass `onPromote` to add a button that hands you an open artifact.
