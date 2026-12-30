`@parergon/angular` shows the same answers as the React package, in an Angular app. It reads the same messages, and every figure still comes from your data. It has not been used in a real app outside this project.

To see it first, copy the example. It needs no key:

```sh
npx degit Kesh3805/parergon/examples/angular/basic my-app
cd my-app
npm install
npm run dev
```

## Install

```sh
npm install @parergon/angular@alpha
```

Your app needs Angular 22.2 or newer. It is an alpha, so names and props may still change.

Add the styles in `angular.json`, beside your own:

```json
"styles": ["src/styles.css", "@parergon/angular/styles.css"]
```

Answers are light or dark as the reader's system is, but your page does not change with them. Let the page follow too, in `src/styles.css`, or text outside the cards cannot be read in dark mode:

```css
:root {
  color-scheme: light dark;
}
```

If your page is always light, keep answers light instead, with `provideParergon({ theme: "light" })`.

It is published in Angular's partial format, so your app's compiler finishes it. Tested on 22.2.0 and 22.3.4.

Markdown brings one small CommonJS module, and Angular's builder warns about it. To say you know, add `"allowedCommonJsDependencies": ["extend"]` to the build options in `angular.json`.

With `styles.css` it adds to your first load. Measured on 22.3 in a new app from `ng new`, one `<parergon-message>` took it from 219 kB to 482 kB (60 to 125 kB compressed). A new app warns above 500 kB, so a little more of your own code will pass that. Raise the budget in `angular.json`, or load the route that shows answers lazily. The Markdown parser is not in these figures: it loads on first use.

## One tool result

```ts
import { Component, input } from "@angular/core";
import { ParergonToolAnswer } from "@parergon/angular/tool-answer";

@Component({
  selector: "app-tool-result",
  imports: [ParergonToolAnswer],
  template: `<parergon-tool-answer [result]="result()" amounts="cents"><p>Nothing to show.</p></parergon-tool-answer>`,
})
export class ToolResult {
  readonly result = input.required<unknown>();
}
```

It draws what a tool returned, as a receipt, a tracker or another finished card when the result is one, and as charts and tables otherwise. What is inside the element is shown when there is nothing to draw. Add `@parergon/angular/tool-answer.css` to `styles`: it has the other stylesheets it needs in it. `amounts` says what whole amounts of money are in: leave it out for a tool that returns none. [How it chooses](/ai-sdk-tool-results), and [a skill](/agents) that lets a coding agent put it in.

To see what would be drawn without drawing it, call `inspectResult(result)` from `@parergon/angular/tool-answer/inspect`.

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
  // What the model wrote: words, and a layout that points at your data.
  readonly answer = {
    id: "m1",
    parts: [
      { type: "text", id: "words", text: "Revenue is **still rising**." },
      {
        type: "surface",
        id: "sales",
        surface: {
          id: "sales",
          revision: 0,
          rootId: "card",
          nodes: {
            card: { id: "card", type: "Card", props: {}, children: ["revenue", "change"] },
            revenue: { id: "revenue", type: "Kpi", props: { label: "Revenue", unit: "USD", value: { path: "/revenue" } } },
            change: { id: "change", type: "Kpi", props: { label: "Change", unit: "USD", value: { path: "/change" } } },
          },
        },
      },
    ],
  };
  readonly figures = { revenue: 4812000, change: 382000 };
  readonly log = console.warn;
}
```

`message` takes the same JSON the React renderer takes, or plain text. `data` is yours: a `Kpi` whose value is bound to `/revenue` shows `$4,812,000`, and a literal number from the model is refused. If a figure is missing or null, the answer says so ("No value", "Not available"), never 0. `diagnostic` reports each thing refused or corrected, once.

## Laid out from the data

Give `descriptors` and a message with no layout of its own, and the layout is worked out from the data. `describeData` writes the descriptors from a tool's result, with fixed rules and no model:

```ts
import { Component, computed, signal } from "@angular/core";
import { ParergonMessage } from "@parergon/angular";
import { describeData } from "@parergon/angular/describe";

@Component({
  selector: "app-orders",
  imports: [ParergonMessage],
  template: `<parergon-message message="Orders are up." [data]="result()" [descriptors]="descriptors()" />`,
})
export class Orders {
  readonly result = signal({ orders: [{ market: "Germany", paid: 420 }, { market: "Spain", paid: 180 }] }); // your tool's result
  readonly descriptors = computed(() => describeData(this.result()));
}
```

Work them out once for each result and not in the template, where they would be worked out again at every check. The `computed` above does that. `toolDescriptors` does the same for the tool results in a message, by the tool's name. `tidy` opens nested results first, and corrections work [as they do in React](/automatic). [How the layout is chosen](/how-it-works).

`mode` says who may lay an answer out:

- `"auto"` (the default): the model's layout if there is one, else one from `descriptors`
- `"planned"`: the model's only
- `"markdown"`: words only

A source named in a descriptor's `provenance` is shown under its figures in every mode.

## Settings every message shares

```ts
import { bootstrapApplication } from "@angular/platform-browser";
import { provideParergon } from "@parergon/angular";
import { brands } from "@parergon/angular/brand";
import { App } from "./app/app";

bootstrapApplication(App, {
  providers: [provideParergon({ theme: "system", brand: brands.graphite, onDiagnostic: (d) => console.warn(d.code, d.message) })],
});
```

In an app from `ng new`, add `provideParergon(…)` to the providers in `app.config.ts`.

It also takes `motion`, `catalog`, `actions`, `urlPolicy`, `cents` and `markdown` (a component of yours that draws Markdown in place of ours). Give a function to `inject` your services and return a signal, so that a theme switch reaches every answer. An input on a message wins over the shared setting. A route or a component can provide its own.

## Your own components

```ts
import { Component, input } from "@angular/core";
import { defaultCatalog, defineComponent, s, type PrgPart } from "@parergon/angular";

@Component({ selector: "app-seats", template: `<p>{{ part().props.free }} seats free</p>` })
class Seats {
  readonly part = input.required<PrgPart<{ free: number }>>();
}

export const catalog = {
  ...defaultCatalog,
  Seats: defineComponent<{ free: number }>({
    definition: { type: "Seats", role: "data", props: s.object({ free: s.number() }), bindable: ["free"], requiresBinding: ["free"] },
    component: Seats,
    fallbackText: (p) => `${p.free} seats free`,
  }),
};
```

Give it to one message with `[catalog]="catalog"`, or to all of them with `provideParergon({ catalog })`.

`part()` holds the checked props, `state` for local state and `action(name)` for a registered action. `<prg-children [part]="part()" />` draws what is inside. With `requiresBinding`, a number the model typed is refused. If your component throws, the reader gets `fallbackText` and the rest of the answer stays.

A component that holds others says so in its definition, with `children: "any"`, and imports `PrgChildren`:

```ts
import { Component, input } from "@angular/core";
import { defineComponent, PrgChildren, s, type PrgPart } from "@parergon/angular";

@Component({ selector: "app-box", imports: [PrgChildren], template: `<section><prg-children [part]="part()" /></section>` })
class Box {
  readonly part = input.required<PrgPart>();
}

export const box = defineComponent({
  definition: { type: "Box", role: "layout", props: s.object({}), children: "any" },
  component: Box,
});
```

Add it to your catalog as `Box: box`.

### In place of ours

To draw a type Parergon already knows with your component, swap it. Its rules stay: the same props are checked, and its figures still come only from your data.

```ts
import { Component, computed, input } from "@angular/core";
import { defaultCatalog, replaceComponents, type PrgPart } from "@parergon/angular";
import { formatNumber, type StandardProps } from "@parergon/angular/headless";

@Component({ selector: "app-metric", template: `<p>{{ part().props.label }}: <strong>{{ shown() }}</strong></p>` })
class MyMetric {
  readonly part = input.required<PrgPart<StandardProps<"Kpi">>>();
  readonly shown = computed(() => {
    const { value, unit } = this.part().props;
    return typeof value === "number" ? formatNumber(value, unit) : "Not available";
  });
}

export const catalog = replaceComponents(defaultCatalog, { Kpi: MyMetric });
```

`StandardProps<"Kpi">` is what a `Kpi` is given. Your component gets the number as it is in your data, and `formatNumber` writes it as ours would.

### Only yours

```ts
import { Component, computed, input } from "@angular/core";
import { provideParergon, type PrgPart } from "@parergon/angular";
import { formatCell, ownCatalog, rowsOf, type StandardProps } from "@parergon/angular/headless";

@Component({
  selector: "app-table",
  template: `<table>
    <caption>{{ part().props.caption }}</caption>
    <thead>
      <tr>@for (c of part().props.columns; track c.key) { <th>{{ c.label }}</th> }</tr>
    </thead>
    <tbody>
      @for (row of rows(); track $index) {
        <tr>@for (c of part().props.columns; track c.key) { <td>{{ cell(row, c) }}</td> }</tr>
      }
    </tbody>
  </table>`,
})
class MyTable {
  readonly part = input.required<PrgPart<StandardProps<"Table">>>();
  readonly rows = computed(() => rowsOf(this.part().props.rows));
  cell(row: Readonly<Record<string, unknown>>, c: StandardProps<"Table">["columns"][number]) {
    return formatCell(row[c.key], c.unit);
  }
}

// Add this to your providers.
export const ownComponents = provideParergon({ catalog: ownCatalog({ components: { Table: MyTable } }) });
```

Only `Table` is needed. A figure or a chart you have not connected is said in your table with the same numbers, and a container draws what it holds and nothing round it. Leave `styles.css` out and nothing looks like ours. `Button`, `Form` and controls have to be connected before an answer may use them. Give `provideParergon` a `markdown` component to draw the words your way.

## More cards

```ts
import { defaultCatalog, provideParergon } from "@parergon/angular";
import { extraCatalog } from "@parergon/angular/extras";
import { packs, suggest } from "@parergon/angular/packs";
import { agentCatalog } from "@parergon/angular/agents";

// Add this to your providers.
export const cards = provideParergon({ catalog: { ...defaultCatalog, ...packs.shop.catalog } });
```

Each has a stylesheet: `extras.css`, `packs.css`, `agents.css`. They are the [business cards](/business-cards) and [agent cards](/agent-cards) React has, drawn from the same source by a small renderer that comes with them (Preact, 12 KB with what it needs). There is no React in them. An app that imports none of these entries ships none of it. Compressed, `extras` adds 67 KB, `agents` 48 KB, `packs` 92 KB with the extras in it, and all three 103 KB. Load them with a route if your first page does not need them.

## Answers to questions about your data

```html
@for (part of message.parts; track $index) {
  @if (part.type === "text") { <p>{{ part.text }}</p> } @else { <parergon-ask-part [part]="part" [chat]="chat" /> }
}
```

It comes from `@parergon/angular/ask`, with `ask.css`. `chat` is a `Chat` of `@ai-sdk/angular`. It finds the rows an answer stands on in the chat, and keeps what your reader changed for the next question. A part that is not an answer draws nothing. Without such a chat, `<parergon-ask-answer [answer]="answer" [data]="result" (changed)="keep($event)" />` takes the whole tool result as `data`. A model says what a question means, and the figures are worked out from your rows. [The five lines on the server](/ask#add-it-to-a-chat-you-have), with `createDesk` from `@parergon/angular/ask/server`, and [a whole chat in Angular](https://github.com/Kesh3805/parergon/tree/main/examples/angular/ask).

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
import { Component, input } from "@angular/core";
import { ParergonMessage, type HostActions } from "@parergon/angular";

@Component({
  selector: "app-rooms",
  imports: [ParergonMessage],
  template: `<parergon-message [message]="answer()" [data]="figures()" [actions]="actions" />`,
})
export class Rooms {
  readonly answer = input.required<unknown>();
  readonly figures = input<unknown>();
  readonly actions: HostActions = {
    hold_rooms: {
      confirm: (p) => `Hold ${p?.["rooms"]} rooms?`,
      // schema: holdSchema, // optional: Zod, Valibot, ArkType or any Standard Schema
      handler: async (payload, { actionId }) => {
        const response = await fetch("/api/holds", { method: "POST", body: JSON.stringify({ payload, actionId }) });
        if (!response.ok) throw new Error("The rooms could not be held");
        return { message: "Held for five days" };
      },
    },
  };
}
```

- `confirm` asks first, with a string or a function of the payload. A string is shown with the payload under it. The question takes focus, not its Confirm button, so a second Enter does not answer it. What was confirmed is what is sent: if the payload changes while the question is open, the question closes. Throw an Error to refuse with its message.
- `schema` checks the payload as it is sent. One that does not match is not sent.
- `handler` runs once per press; a second press while it runs does nothing. The answer shows "Working…", then "Done" or the `message` you return, or the message of the Error you throw. `actionId` is new for each attempt, so your server can ignore a repeat.
- `diagnostic` reports `action.rejected` and `action.failed`.

Your server must still check who is asking. The payload comes from the model and the reader.

## While it streams

Feed events to a store and give the component the store:

```ts
import { Component } from "@angular/core";
import { createEngineStore, ParergonMessage, standardRegistry, type HostActions } from "@parergon/angular";

const actions: HostActions = {
  hold_rooms: { handler: async () => ({ message: "Held for five days" }) },
};

@Component({
  selector: "app-live",
  imports: [ParergonMessage],
  template: `<parergon-message [store]="store" messageId="m1" [actions]="actions" />`,
})
export class Live {
  readonly actions = actions;
  readonly store = createEngineStore({ registry: standardRegistry, policy: { actions: Object.keys(actions) } });

  /** Call this with each event from your server. */
  receive(event: unknown) {
    this.store.dispatch(event);
  }
}
```

A store checks each surface as it arrives, so it needs the names of your actions too; leave `policy` out if you have none.

`standardRegistry` knows the built-in components only, so a store refuses yours. With a catalog of your own, make the store's registry from it, and give the message the same catalog with `[catalog]`:

```ts
import { createEngineStore, registryFromCatalog, type Catalog } from "@parergon/angular";

export const storeFor = (catalog: Catalog) => createEngineStore({ registry: registryFromCatalog(catalog) });
```

The component follows the store with signals and is `OnPush`. It works without zone.js.

## Themes

`theme` is `"system"` (the default), `"light"` or `"dark"`, as in React. `brand` takes the same object as [React's](/theming), and `motion="none"` turns movement off. Movement is always off for readers who ask their system for less.

An element of yours that holds a part outside any message (a gated action, for example) needs `prgScope`, which gives it the theme and brand: `<div prgScope>…</div>`. Import `PrgScope` where you use it.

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
import { Component } from "@angular/core";
import { PrgScope } from "@parergon/angular";
import { PrgGatedAction, provideGates } from "@parergon/angular/gate";

const post = async (url: string, body: unknown) => (await fetch(url, { method: "POST", body: JSON.stringify(body) })).json();

// Add this to your providers.
export const gates = provideGates({
  actions: {
    refund_order: {
      label: "Refund an order",
      prepare: (orderId) => post("/refunds/prepare", { orderId }),
      execute: ({ planId, key }) => post("/refunds/execute", { planId, key }),
    },
  },
});

@Component({
  selector: "app-refund",
  imports: [PrgGatedAction, PrgScope],
  template: `<div prgScope><prg-gated-action action="refund_order" [input]="orderId" /></div>`,
})
export class Refund {
  readonly orderId = "A-1042";
}
```

Add `extras.css`, `packs.css`, `agents.css` and then `gate.css`, in that order. The rules, and what your server must still check, are in [Gated actions](/gated-actions). To let an answer show one, spread `gateCatalog` into your `catalog`.

## Runs and the workspace

```ts
import { Component, signal } from "@angular/core";
import { standardRegistry } from "@parergon/angular";
import { createRunStore, emptyDock, ParergonRun, ParergonWorkspace } from "@parergon/angular/runs";

@Component({
  selector: "app-report",
  imports: [ParergonRun, ParergonWorkspace],
  template: `<parergon-workspace [(dock)]="dock">
    <parergon-run [store]="run" [text]="answerText()" />
  </parergon-workspace>`,
})
export class Report {
  readonly run = createRunStore({ registry: standardRegistry });
  readonly dock = signal(emptyDock());
  readonly answerText = signal("");

  /** Call this with each event from your server. */
  receive(event: unknown) {
    this.run.push(event);
  }
}
```

Its styles are `runs.css`. The events are the ones in [Runs and artifacts](/runs), and pins work as in [Workspace](/workspace). Pass `onPromote` to add a button that hands you an open artifact.

## What it draws

Messages are checked against the same component definitions as React (`@parergon/core/catalog`; a test holds the two equal). It writes the same markup, so the same stylesheet gives it the same look. The model still never supplies a figure: every number comes from your data.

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

Text is Markdown, from `@parergon/markdown`, the same parser and sanitizer React uses: GFM tables and task lists, code with a copy button, footnotes, and maths drawn as MathML. Tags that only set words, such as `<br>`, are drawn as elements, any other tag is text, and the page is built element by element from the sanitized tree; nothing is set with `innerHTML`. Links follow `urlPolicy` (by default https, http and mailto), and images load only from origins it allows. The parser loads on first use, with the text shown as its paragraphs until then, and KaTeX only when a block holds maths. While an answer streams, only the block that changed is parsed, and a paragraph that grows stays the same element. Ten samples are drawn by both renderers and compared with one set of files, so the two produce the same DOM.

A component this package does not know shows its words, never a blank, and the message's checks refuse it.

The cards of `extras`, `packs` and `agents` are here too, and so are `prompt`, `feed`, `experience` and `headless`. `KeepPlace`, in `grid`, is a directive here: `<div parergonKeepPlace [follow]="messages().length">` round a conversation [holds the page still](/workspace) while what is above the reader changes.{{before 0.1.0-alpha.2}} It comes with the release after {{released}}.{{/before}}

## How it is tested

A test draws every one of those cards in both packages, from ordinary data and from awkward data, uses its controls, and compares the two. A browser then draws them all with both, and compares the place, size and look of every element. Another installs the package in new Angular apps, on 22.2.0 and on the newest version, builds them, draws the page on a server and lets a browser take it over.
