## Draw every answer with your components

Connect your components once. After that a new tool result needs no new code: Parergon reads the data, picks the layout and gives each of your components its props.

::example own-design

Nothing on that card is ours. `@parergon/react/headless` has no stylesheet, no class names, no charts, and puts no element around yours.

## Start with a table

`Table` is the only component you must give. Any other type automatic layout picks is shown in your table, with the same figures, until you connect it:

| Connect | Until then |
|---|---|
| `Kpi`, `KeyValue` | A small table |
| `LineChart`, `BarChart`, `DonutChart` | The rows behind the chart, once |
| `Checklist`, `Timeline` | The items, one to a row |
| `Stack`, `Row`, `Grid`, `Card`, `Section` | What is inside them, in order. The title of a card or section is not shown |

You can also connect the other types on [Components](/components) marked as built in, such as `Button` and `Select`. An answer that asks for one you did not connect is refused, not guessed at.

## What your components receive

The same as [any component of yours](/custom-components): `props`, `children`, `state`, `action` and `node`. Props are typed from the rules that check them, so your editor knows that `LineChart` has `x` and `y`, and that a `Kpi` value may be `null`.

`formatField(key, value, unit)` writes a figure as ours do, and leaves an order number such as 20418 without a comma. `formatPoint` writes a month on an axis.

To say why a figure is not there, `stateOf(node, "/value")` gives `present`, `missing`, `null`, `loading`, `suppressed` or `invalid`.

## Around your components

| Option | Stands where |
|---|---|
| `Text` | The words are. They are Markdown, so pass the renderer your app uses |
| `Loading` | A component or a tool is on its way. Gets `label` and `type` |
| `Problem` | Something could not be shown, or the answer stopped. Gets `text` |
| `Source` | Your descriptors say where figures come from. Gets `text` |

Each has a plain default, so nothing goes missing in silence.

## Stream, and use a model

`Answer` takes what [`ParergonMessage`](/api) takes, along with `actions`, `url`, `cents` and `onDiagnostic`. For a stream, make the store with `Answer.registry`. For a model, pass `Answer.catalog` to `promptFor`, so it is told only of what you can draw.

```ts
const store = createEngineStore({ registry: Answer.registry });
const prompt = promptFor(Answer.catalog);
```

## In Next.js

Put `"use client"` at the top of the file that calls `createAnswer`. Without it the build stops with "Attempted to call createAnswer() from the server". The file that fetches the result can stay on the server:

```tsx
import { readResult } from "@parergon/react/describe";
import { Answer } from "./answer"; // starts with "use client"

export default async function Page() {
  const { data, descriptors } = readResult(await getOrders());
  return <Answer data={data} descriptors={descriptors} />;
}
```

`answer.tsx`, when Parergon draws with its own components:

```tsx
"use client";

import { ParergonMessage, ParergonProvider, type ParergonMessageProps } from "@parergon/react";
import "@parergon/react/styles.css";

export function Answer({ data, descriptors }: Pick<ParergonMessageProps, "data" | "descriptors">) {
  return (
    <ParergonProvider>
      <ParergonMessage message="" data={data} descriptors={descriptors} />
    </ParergonProvider>
  );
}
```

The figures are in the HTML the server sends. If your component library has its own setup for the App Router, do that too. Material UI, for one, reports a hydration error without [its provider](https://mui.com/material-ui/integrations/nextjs/), with or without Parergon.

When one page shows one conversation after another, give each message its own `id`. What a reader has chosen is kept under it.

## Or change only a few of ours

Keep our components and swap the ones you have better versions of:

```tsx
import { defaultCatalog, ParergonProvider, replaceComponents } from "@parergon/react";

const catalog = replaceComponents(defaultCatalog, {
  Kpi: ({ props }) => <Metric label={props.label} value={props.value} />,
});

<ParergonProvider registry={catalog}>{chat}</ParergonProvider>;
```

What a type means does not change with its looks. The same props are checked, the same figures must come from your data, and the layout is the same.

## Which to use

| You have | Use |
|---|---|
| No design system, or only colours and type to match | [A brand](/theming) |
| A few components you want kept | `replaceComponents` |
| A design system | `createAnswer` |

[An example app](https://github.com/Kesh3805/parergon/tree/main/examples/react/your-design) draws three tools in two design systems. Each took under 30 lines to connect. Both were written for the example. A table, a card and a plain list from Material UI 9 have been tried in Next.js, and no other published library has.

React only for now.
