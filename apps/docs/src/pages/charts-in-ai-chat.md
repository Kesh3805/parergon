Two things go wrong when a chart is left to the model. It types figures that are not in your data, and it sends code or JSON that breaks the page halfway. Both go away when the model never handles the figures, and what it sends is checked before it is drawn.

## Draw what a tool returned, with no model in the layout

`describeData` reads the names and values in a result and says what each part is: a figure, a series over time, rows to compare. Fixed rules pick the total, chart or table. The same data gives the same picture every time.

::live described

::code recipes/tool-result/Answer.tsx

The unit above comes from `currency` in the data, and the line from the dates in `month`. [What it reads, and what it leaves out](/automatic).

## Let the model choose the chart

When the layout should depend on the question, ask a model for a plan. It names components and points at your data, and never writes a figure. This is what it sends for a total:

```json
{
  "type": "Kpi",
  "props": {
    "label": "Revenue",
    "unit": "USD",
    "value": { "path": "/months", "pipe": [{ "sum": "revenue" }] }
  }
}
```

Your app adds up the rows. [Models and agents](/models-and-agents) has the prompt, the check and the retry.

## Stop a model making up the numbers

- **Do not show it any.** `questionFor` tells the model what your fields are called and leaves the values out.
- **Refuse typed ones.** In a chart, a table or a KPI, a figure has to be a pointer into your data. A plan with a typed one is not drawn, and your app is told why.
- **Say what is left.** A sentence is still a sentence. If the model writes that revenue doubled, nothing checks it. Keep figures out of the text, or put them in a component.

Here the model typed the second figure:

::live refused

## With Recharts, Chart.js or ECharts

You do not need Parergon to draw a chart in a chat. If each tool always gets the same chart, map the tool to a chart of your own and pass it the tool's output. The AI SDK documents this as [generative user interfaces](https://ai-sdk.dev/docs/ai-sdk-ui/generative-user-interfaces). It is less to learn, and those libraries draw many more kinds of chart. Parergon has a line, a bar and a donut chart, a gauge, rankings and tables.

Parergon helps when there are more results than you want to write charts for, or when a model picks the layout. You can also use both: [wrap your own chart as a component](/custom-components) and mark its data as `requiresBinding`.

## Questions

### Which model do I need?

None for a chart made from a tool result. For a planned answer, use any model that can return JSON. You make the call yourself, with any provider.

### Can a reader see the figures behind a chart?

Yes. Line, bar and donut charts have a "Data" button that opens the same figures as a table.

### Can I install it from npm?

Not yet. Parergon is an alpha, and you run it from a copy of the repository. The [quick start](/quick-start) has the commands.
