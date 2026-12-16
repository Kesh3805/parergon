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

There is nothing else: no formulas and no code. If you need a margin or a forecast, work it out in your app and pass it as data.

## Let a reader choose

A control keeps its choice under a `stateKey`. A filter can read it with `{ "state": "quarter" }`, so one control moves everything that uses it. Nothing goes back to the server.

::example planned

## When there is no figure

Zero and "we do not know" are different, so they are shown differently. In a KPI, a gauge or a sentence each state has its own words. In a table cell they are all a dash.

::example value-states

| State | When | What a reader sees |
|---|---|---|
| present | There is a value, including `0`, `false` and `""` | The value |
| null | Your data says `null` | No value |
| missing | Nothing is there | Not available |
| loading | You marked it `loading` | A placeholder with its label |
| suppressed | You marked it `suppressed` | Suppressed |
| invalid | The value or a step does not fit | Its label, and "This could not be shown." |

While an answer is still streaming, missing reads as "Loading".

`suppressed` reaches tables and totals too: a withheld salary is taken out of a table that shows every row, and a total, a filter or a sort that would give it away is withheld with it. The mark belongs to a place such as `/staff/0/salary`. It follows its row when a `data.patch` adds or removes others, but `setData` brings new rows, so send the marks again with it. The safest choice is not to send the value to the browser at all.

## Say where it comes from

Add `provenance` to a [descriptor](/automatic#describe-your-data), and figures from that part of your data say so underneath. It is said once when a whole card shares a source. The words are yours, and a model cannot write that line. It can still use a `Citation`, so read those as the model's own words.

## Units

`unit` is a prop. A currency code such as `USD` is written as money, `%` sits against the figure, and anything else follows it. Three capital letters are read as a currency, so write `rpm`, not `RPM`. Numbers are written the US English way for now.

> In an answer a model planned, labels and units are the model's words. Use `descriptors` when you need to be sure of them.
