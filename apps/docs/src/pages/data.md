## Point at a value

Components that show data take a pointer in place of a value. It is a [JSON Pointer](https://www.rfc-editor.org/rfc/rfc6901): slashes, then names or positions.

```json
{ "path": "/sales/0/revenue" }
```

The [component pages](/components) say which props accept a pointer, and which accept nothing else.

## Filter and total

A pointer can carry a list of steps. They run in order, in the browser, on your rows.

```json
{ "path": "/sales", "pipe": [{ "filter": { "field": "region", "eq": "West" } }, { "sum": "revenue" }] }
```

| Step | What it does |
|---|---|
| `filter` | Keeps rows where a field passes `eq`, `ne`, `gte`, `lte` or `in` |
| `sort` | Orders rows by a field, `asc` or `desc` |
| `limit` | Keeps the first rows |
| `select` | Keeps the named fields |
| `sum`, `avg`, `min`, `max` | One figure from a field |
| `count` | How many rows |

Rows with no number in the field are left out of a sum or an average. `limit` cannot be followed by `count`. A pointer can have eight steps.

There is nothing else: no formulas and no code. To put figures together in the page, use a [calculation](#work-a-figure-out). For a margin or a forecast, work it out in your app and pass it as data.

## Let a reader choose

A control keeps its choice under a `stateKey`. A filter can read it with `{ "state": "quarter" }`, so one control moves everything that uses it. Nothing goes back to the server.

::example planned

## One selection, every view

Give a Table, Ranking, LineChart, BarChart or DonutChart a `selectKey`, and the chosen id is kept in state under that key. `defaultSelected` is the id chosen at first. Every component with the same `selectKey` marks the same id: the row is tinted, and the other lines, bars and slices fade.

Any of them can set it, and choosing the same id again clears it:

| Component | What a press chooses |
|---|---|
| Table, Ranking | The row, by its `rowKey` or `label` |
| BarChart | The bar's row, by its `x`, whichever series is pressed |
| LineChart | The line, by its `y` field: near the line, or its name in the legend |
| DonutChart | The slice, by its `label`: on the ring, or its name in the legend |

A bar chart is one Tab stop. The arrow keys, Home and End move along the bars, and Enter or Space chooses. Dragging along a chart still only reads it.

A chart only follows where a press would be a guess: bars or slices that share a name or have none, and the place where two lines run together.

Anything bound can follow it too, with a filter on the key:

```json
{
  "tickers": { "type": "Table", "props": { "caption": "Tickers", "rows": { "path": "/stocks" }, "rowKey": "ticker", "selectKey": "pick", "defaultSelected": "AMD", "columns": [{ "key": "ticker", "label": "Ticker" }, { "key": "r1y", "label": "1Y return", "unit": "%" }] } },
  "returns": { "type": "BarChart", "props": { "title": "1-year return", "unit": "%", "x": "ticker", "y": ["r1y"], "data": { "path": "/stocks" }, "selectKey": "pick" } },
  "picked": { "type": "Kpi", "props": { "label": "1-year return", "unit": "%", "value": { "path": "/stocks", "pipe": [{ "filter": { "field": "ticker", "eq": { "state": "pick" } } }, { "sum": "r1y" }] } } }
}
```

One `defaultSelected` is enough: the others that share the key start from it. If several give one, the first by node id wins.

## Work a figure out

A `Calculation` puts figures together in the open: it shows each term, how they combine, and the result.

| Prop | What it is |
|---|---|
| `label` | The result's name |
| `stateKey` | Where the result is kept, for others to read |
| `how` | `add`, `subtract` (the first less the rest), `multiply`, `divide` (the first by the rest), `min` or `max` |
| `terms` | 2 to 8 of `{ label, value, unit? }` |
| `unit` | The result's unit |
| `note` | A line underneath |

Each `value` is a pointer to your data or a `{ "state": "key" }`. A number typed into a term is refused: a model can say how a figure is put together, but not write a number into it.

The model does choose where a control starts and ends. So until the reader sets it, the result says so underneath: "Rests on suggested values: Days". Then: "Rests on values you set: Days". This carries through every calculation that reads it. A control that starts from your data (`"defaultValue": { "path": … }`) is not marked.

The result goes into state, so one calculation can read another. They are worked out in order on every change, and all move together.

```json
{
  "days": { "type": "Slider", "props": { "label": "Days", "stateKey": "days", "min": 1, "max": 14, "defaultValue": 5 } },
  "daily": { "type": "Slider", "props": { "label": "Daily budget", "stateKey": "daily", "min": 4000, "max": 40000, "step": 1000, "defaultValue": 12000, "unit": "JPY" } },
  "hotel": { "type": "Switch", "props": { "label": "Include hotel", "stateKey": "hotel", "defaultValue": true } },
  "ground": { "type": "Calculation", "props": { "label": "On-ground budget", "stateKey": "ground", "how": "multiply", "unit": "JPY", "terms": [{ "label": "Days", "value": { "state": "days" } }, { "label": "Daily budget", "value": { "state": "daily" }, "unit": "JPY" }] } },
  "stay": { "type": "Calculation", "props": { "label": "Hotel", "stateKey": "stay", "how": "multiply", "unit": "JPY", "terms": [{ "label": "Include hotel", "value": { "state": "hotel" } }, { "label": "Nights", "value": { "state": "days" } }, { "label": "Nightly rate", "value": { "path": "/hotel/nightly" }, "unit": "JPY" }] } },
  "trip": { "type": "Calculation", "props": { "label": "Trip total", "stateKey": "trip", "how": "add", "unit": "JPY", "terms": [{ "label": "On-ground budget", "value": { "state": "ground" } }, { "label": "Hotel", "value": { "state": "stay" } }] } }
}
```

- A switch counts as 1 when on and 0 when off, so multiplying by it includes a cost or leaves it out.
- Terms that are added, taken away or compared must share a unit. A term with no unit takes the result's. Multiply and divide may mix units.
- Calculations that read each other in a loop are left blank (`calc.cycle`); the rest still work. Two with the same `stateKey`: the second is blank (`calc.duplicate-key`).
- A missing term, a division by zero or a figure too large leaves the result blank and says which term stopped it.

The Studio's "Market and travel briefing" has both, working together.

## When there is no figure

Zero and "we do not know" are different, so they are shown differently. In a KPI, a gauge or a sentence each state has its own words. In a table cell they are all a dash.

::example value-states

| State | When | What a reader sees |
|---|---|---|
| present | There is a value, including `0`, `false` and `""` | The value |
| null | Your data says `null` | No value |
| missing | Nothing is there | Not available |
| loading | You marked it `loading` | A placeholder with its label |
| suppressed | You marked it `suppressed` | Withheld |
| invalid | The value or a step does not fit | Its label, and "This could not be shown." |

While an answer is still streaming, missing reads as "Loading".

`suppressed` reaches tables and totals too: a withheld salary is taken out of a table that shows every row, and a total, a filter or a sort that would give it away is withheld with it. The mark belongs to a place such as `/staff/0/salary`. It follows its row when a `data.patch` adds or removes others, but `setData` brings new rows, so send the marks again with it. The safest choice is not to send the value to the browser at all.

## Say where it comes from

Add `provenance` to a [descriptor](/automatic#describe-your-data), and figures from that part of your data say so underneath. It is said once when a whole card shares a source. The words are yours, and a model cannot write that line. It can still use a `Citation`, so read those as the model's own words.

## Units

`unit` is a prop. A currency code such as `USD` is written as money, `%` sits against the figure, and anything else follows it. Three capital letters are read as a currency, so write `rpm`, not `RPM`. Numbers are written the US English way for now.

> In an answer a model planned, labels and units are the model's words. Use `descriptors` when you need to be sure of them.
