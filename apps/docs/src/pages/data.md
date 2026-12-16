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

There is nothing else: no formulas and no code. If you need a margin or a forecast, work it out in your app and pass it as data.

## Let a reader choose

A control keeps its choice under a `stateKey`. A filter can read it with `{ "state": "quarter" }`, so one control moves everything that uses it. Nothing goes back to the server.

::example planned

## When there is no figure

Zero is a figure. "We do not know" is not. The engine keeps them apart, and each has its own words on screen.

::example value-states

| State | When | What a reader sees |
|---|---|---|
| present | There is a value, including `0`, `false` and `""` | The value |
| null | Your data says `null` | No value |
| missing | Nothing is there | Not available |
| loading | You marked it `loading` | Loading |
| suppressed | You marked it `suppressed` | Suppressed |
| invalid | The value or a step does not fit | Unavailable |

`suppressed` holds everywhere. A withheld salary is also taken out of a table that shows every row.

## Say where it comes from

Add `provenance` to a [descriptor](/automatic#describe-your-data), and figures from that part of your data say so underneath. It is said once when a whole card shares a source. The words are yours. Parergon never works out a source, and a model cannot supply one.

## Units

`unit` is a prop. A currency code such as `USD` is written as money, `%` sits against the figure, and anything else follows it. Numbers are written the US English way for now.

> In an answer a model planned, labels and units are the model's words. Use `descriptors` when you need to be sure of them.
