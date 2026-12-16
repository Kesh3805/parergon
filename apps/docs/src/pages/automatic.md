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

It is careful by design. If dates are out of order or units are mixed, it shows a table rather than a chart that could mislead. If nothing fits, you get the text alone.

The rules see field names and types, never the values. The same data gives the same answer every time.

## Use it with or without a model

Automatic mode is the default, and it steps aside when a message already has a plan. Set `mode` on `ParergonMessage` to fix it:

- `auto`: a given plan, or else one made from descriptors.
- `planned`: only a given plan.
- `markdown`: only the text.
