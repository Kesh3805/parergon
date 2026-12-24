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

[An example app](https://github.com/Kesh3805/parergon/tree/main/examples/your-design) draws three tools in two design systems. Each took under 30 lines to connect. Both were written for the example: it has not been tried with a published component library.

React only for now.
