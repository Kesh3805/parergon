`@parergon/angular` shows the same answers in an Angular app. It reads the same messages and checks them against the same component definitions as React (`@parergon/core/catalog`; a test holds the two equal). It writes the same markup, so the same stylesheet gives it the same look. The model still never supplies a figure: every number comes from your data.

It is new, and smaller than the React package. What it draws today:

| Kind | Components |
|---|---|
| Words | Heading, Text, Callout |
| Layout | Stack, Row, Grid, Card, Section, Divider |
| Figures | Kpi, Table, KeyValue, Progress |

The rest of the catalog is not drawn yet: charts, Markdown, forms and controls, actions, the grid, runs and the workspace. Text shows as plain paragraphs. A component this package does not know shows its words, never a blank, and its definitions refuse it, so a model told about these types cannot use the others.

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

## While it streams

Feed events to a store from `@parergon/core` and give the component the store:

```ts
import { createEngineStore } from "@parergon/core";
import { standardRegistry } from "@parergon/angular";

store = createEngineStore({ registry: standardRegistry });
// on each event from your server:
this.store.dispatch(event);
```

```html
<parergon-message [store]="store" messageId="m1" />
```

The component follows the store with signals and is `OnPush`. It works without zone.js.

## Themes

`theme` is `"system"` (the default), `"light"` or `"dark"`, as in React. Brands, motion profiles and the experience layer are not in this package yet.
