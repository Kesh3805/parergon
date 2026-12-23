## Start from the data alone

`describeData` reads a result and writes the descriptions for you, with fixed rules and no model.

::example described

Describe a result once, not on every render: `useMemo(() => describeData(result), [result])`. While text streams, that saves working out the layout again for every word.

A unit comes from a field's own name, such as `latency_ms`, from a `currency` beside it, or from a `unit` that every row shares. If none of them says, no unit is shown. Money in two currencies stays in a table, and so do several figures when nothing says they share a unit. Rows to compare are drawn as bars, never as slices, because nothing in the data proves they add up to a whole. For a donut, write the descriptor yourself.

Lists of plain values, such as `["a", "b"]`, are left out, and so are values nested inside rows and columns kept as separate lists, such as `{ time: [...], temp: [...] }`. Flatten those first, for example with `edges.map((e) => e.node)`. A part with more than 10,000 rows, or more than 20,000 characters in one value, is not drawn, and `onDiagnostic` says so.

It guesses from names, so check what it says. Its output is plain JSON: print it once, correct it, and keep that instead. [Try it with your own JSON](https://parergon.ostriumlabs.org/#own).

## Describe your data

A descriptor says what one part of your data is. From a list of them, fixed rules choose the components.

::example automatic

| Field | What it says |
|---|---|
| `path` | Where it is, as a pointer |
| `kind` | `metric`, `series`, `table`, `record` or `list` |
| `label`, `unit` | Your words for it |
| `role` | `answer` for what was asked, `evidence` for what supports it |
| `time` | The date field, and how far apart the dates are |
| `measures`, `dimensions` | Which fields are figures, and which are names |
| `key` | The field that tells rows apart |
| `whole` | `false` when the rows are not parts of one total, as prices are not. They are then never a donut |
| `factId` | Two parts with the same one are the same fact, so it is shown once |
| `provenance` | The source, and its date |

## What it chooses

| Your data | What a reader gets |
|---|---|
| One or a few figures | KPIs |
| Figures over time, in order | A line chart |
| Figures for a handful of names | Bars, or a donut for parts of a whole |
| Many rows or many fields | A table |
| One thing with several fields | A list of labels and values |
| Items that can be done | A checklist or a timeline |

A line needs `time`. Several figures in one chart need a `unit` they share; one figure on its own does not. Two to six names with one figure that has a unit and is never negative become a donut. If they do not add up to anything, as prices and averages do not, set `whole: false` and they become bars. KPIs come first, and anything marked `evidence` comes after.

Rows sorted newest first are drawn oldest first. If dates are in no order, or units are mixed, it shows a table rather than a chart that could mislead. If nothing fits, you get the text alone.

The rules look at the shape of your data: types, order, signs and repeats. They do not judge whether a figure is good or bad. The same data gives the same answer every time.

## Use it with or without a model

Automatic mode is the default, and it steps aside when a message already has a plan. Set `mode` on `ParergonMessage` to fix it:

- `auto`: a given plan, or else one made from descriptors.
- `planned`: only a given plan.
- `markdown`: only the text.
