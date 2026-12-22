`@parergon/angular` shows the same answers in an Angular app. It reads the same messages and checks them against the same component definitions as React (`@parergon/core/catalog`; a test holds the two equal). It writes the same markup, so the same stylesheet gives it the same look. The model still never supplies a figure: every number comes from your data.

It is new, and smaller than the React package. What it draws today:

| Kind | Components |
|---|---|
| Words | Heading, Text, Callout |
| Layout | Stack, Row, Grid, Card, Section, Divider, Tabs, Accordion |
| Figures | Kpi, Table, KeyValue, Progress, Ranking, Gauge, Steps, Calculation |
| Charts | LineChart, BarChart, DonutChart, Sparkline |
| Controls | Select, Segmented, Choices, Slider, Stepper, TextField, Checkbox, Switch |
| Actions | Button, Form |

Charts are drawn from geometry in `@parergon/core/catalog` (`lineChart`, `barChart`, `donutChart`, `sparkline`): ticks, paths, bars, slices, labels and the sentence a screen reader hears. A test in the React package holds React's charts to the same numbers, so a chart reads the same in both. As in React, a chart redraws at the width it is given, pointing at it reads the values out where a legend would be, every chart keeps its data table, and a chart that would mislead (parts that are not a whole, more series than can be told apart, one point for a line) is replaced by its table, saying why.

Text is Markdown, from `@parergon/markdown`, the same parser and sanitizer React uses: GFM tables and task lists, code with a copy button, footnotes, and maths drawn as MathML. Raw HTML is dropped, and the page is built element by element from the sanitized tree; nothing is set with `innerHTML`. Links follow `urlPolicy` (by default https, http and mailto), and images load only from origins it allows. The parser loads on first use, with the text shown as its paragraphs until then, and KaTeX only when a block holds maths. While an answer streams, only the block that changed is parsed, and a paragraph that grows stays the same element. Ten samples are drawn by both renderers and compared with one set of files, so the two produce the same DOM.

The rest is not drawn yet: CodeBlock, Citation, Image, Checklist and Timeline, the chart workspace (`@parergon/react/viz`), the grid, runs and the workspace. A component this package does not know shows its words, never a blank, and its definitions refuse it, so a model told about these types cannot use the others.

## Install

```sh
npm install @parergon/angular @parergon/core
```

It needs Angular 22. It is published in Angular's partial format, so your app's compiler finishes it. Built and tested with Angular 22.3.

## A finished answer

```ts
import { Component } from "@angular/core";
import { ParergonMessage } from "@parergon/angular";
import "@parergon/angular/styles.css";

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

`theme` is `"system"` (the default), `"light"` or `"dark"`, as in React. Brands, motion profiles and the experience layer are not in this package yet.
