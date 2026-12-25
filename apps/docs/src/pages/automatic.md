## Start from the data alone

`describeData` reads a result and writes the descriptions for you, with fixed rules and no model.

::example described

Describe a result once, not on every render: `useMemo(() => describeData(result), [result])`. While text streams, that saves working out the layout again for every word.

What its rules do:

- A unit comes from a field's own name, such as `latency_ms`, a `currency` beside it, or a `unit` every row shares. Otherwise none is shown. A fraction such as 0.042 under a percent name gets no percent sign.
- Whole amounts beside `"USD"` may be dollars or cents, and nothing in them says which. They get no sign, the currency is shown beside them, and `onProblem` says `cents-or-whole`. Settle it with the unit `"USD"`, or `"USD/100"` for cents. An amount such as 12.50 settles it for all amounts in that currency, unless it is only a unit price beside whole amounts. So does a name such as `total_usd`. A code in small letters, such as `"usd"`, puts no sign on amounts.
- Money in two currencies stays in a table, as do several figures when nothing says they share a unit.
- A date with a time is written as it came, in the zone it came in: `2026-12-20T23:30:00Z` reads "Dec 20, 2026, 23:30 UTC". It is not moved to the reader's zone, and one with no zone is given none.
- Ids, coordinates, account numbers and times in seconds or milliseconds are never amounts. Ids are never grouped by thousands. Paging objects are left out.
- A line needs dates at about even gaps. Rows marked forecast, budget or estimate are not joined to rows without the mark.
- Running totals (`ytd`, `mtd`), changes, and figures more than ten times apart get an axis of their own.
- Rows to compare are drawn as bars, never as slices, because nothing proves they add up to a whole. For a donut, write the descriptor.
- Rows that include their own total stay in a table. So do four or more rows whose first or last equals the sum of the others.

A result that is one value with no name, such as `"Done"`, `[]` or `null`, is shown as it came, and `data` has it under `result`. A whole number gets a comma only where it has a unit, so port 5060 stays 5060. For one that is an amount, `unit: null` in a fix brings the comma back. When a result says that there is more than it holds, as in `"total": 47` over ten rows, that is shown. Page numbers and cursors are not.

A list of plain values under a name, such as `"tags": ["a", "b"]`, is one fact: "a, b". Past 12 items it says how many more there are. When each row holds one list of rows, as orders hold their lines, `readResult` draws a row for each inner one, under a heading that says once what belongs to the outer row, such as its total. Other records inside a row are written in its cell, with their names. `readResult` turns dates and figures kept as separate lists, such as `{ time: [...], temp: [...] }`, into rows, and records kept under their ids too. Anything too deep to draw is reported as `not-shown`, never dropped in silence. A part with more than 10,000 rows, or more than 20,000 characters in one value, is not drawn, and `onDiagnostic` says so.

It guesses from names, so check what it says. Its output is plain JSON: print it once, correct it, and keep that instead. [Try it with your own JSON](https://parergon.ostriumlabs.org/#own).

## Values inside each row

`describeData` leaves out what is nested in a row. `readResult`, from `@parergon/react/describe`, opens it first, then describes it, and tells you what stood in the way:

```tsx
const { data, descriptors } = readResult(result, {
  fixes,
  onProblem: (problem) => console.warn(problem.path, problem.reason),
});

<ParergonMessage message={answer} data={data} descriptors={descriptors} />;
```

Draw from the `data` it returns, and write fix paths for it. `readTools(message, tools, onProblem)` does the same for [the tool results in a message](/models-and-agents#from-the-ai-sdk). To do the steps yourself, `tidy(result)` returns `{ data, sourceOf, issues }`. It opens:

- objects in a row, up to four levels: `amount: { value }` becomes `amount.value`;
- a list that has one item in every row, such as `stats: [{ sent: 3 }]`;
- column names kept beside rows of cells;
- an object whose names are dates.

It does not open deeper values, a list with several items in one row, a field that is an object in only some rows, a new name that is already taken, ragged rows, bad column names, or lists that are too large. `onProblem` is told of each, with a `reason`. No value is converted, and `sourceOf(path)` says where each came from.

Rows of cells with no names, such as `prices: [[1767225600000, 45.5]]`, are reported as `no-names`, because only you know what the second number means. Name them:

```ts
readResult(result, { columns: { "/prices": ["time", "price"] } });
```

A field is called by the end of its path, as much as tells it from the others: `data.now.air_temperature` becomes "Air temperature".

An amount whose currency is one level down gets no sign, because some services send cents that way. Give the unit as a fix: `{ "/payments/*/amount.value": { unit: "USD" } }`, or `"USD/100"` for cents.

## Correct what it guessed

Pass corrections as the second argument of `describeData`. Here `result.orders` has `customer`, `amt`, `points_balance` and `margin_note`, with `currency: "USD"` beside it. `result.visits` has a `day` and a `count`.

```ts
const descriptors = describeData(
  result,
  {
    "/orders/*/amt": { label: "Amount", unit: "USD" },
    "/orders/*/points_balance": { unit: null }, // points, not money
    "/orders/*/margin_note": false, // not shown
    "/visits": { table: true }, // no chart
  },
  (problem) => console.warn(problem.path, problem.reason),
);
```

A key is a path into the data, and `*` means every row. `label` renames a part or a field. `unit` is for a value or a field, and `unit: null` removes a guessed one. `false` leaves a part or a field out. `table: true` keeps rows out of a chart.

Corrections apply before the layout is picked, because a unit decides what may share a chart. They go by path, so they still fit when new data arrives.

Hiding changes what is shown and protects nothing. Do not send secret data to the browser.

The third argument, `onProblem`, is told when a correction does not fit or is needed, and when the data stands in the way:

| `reason` | What happened |
|---|---|
| `nothing-there` | Nothing was found at that path |
| `not-a-number` | You gave a unit to a value that is not a number, so it is not used |
| `mixed-currencies` | The rows name more than one currency or unit, so your unit is not used |
| `cents-or-whole` | Whole amounts beside a currency may be cents, so they have no sign. Give their unit |
| `not-shown` | This part is deeper, or later in a very large result, than automatic mode looks. Give it its own descriptor, or pass a smaller result |
| `not-a-date` | One value is not written as the other dates in its field are, so there is no line. The path has its row |
| `nested-rows` | The rows have nothing at their own level. Use `readResult`, which opens them |

## Why is this a table?

`readResult` also returns `reasons`: where rows became a table and you might expect a chart. Print it when a layout surprises you.

```ts
readResult(result).reasons;
// [{ path: "/months", not: "line", because: "out-of-order" }]
```

| `because` | What to do |
|---|---|
| `stray-date` | One date is written another way. `onProblem` has its row |
| `out-of-order` | Sort the rows by date, either way |
| `dates-repeat`, `several-a-day` | Add up the rows to one for each date |
| `uneven-dates` | A gap is much longer than the others, so a line would mislead |
| `expected-beside-actual` | Split the forecast rows from the real ones |
| `one-row`, `too-many-figures`, `too-many-rows` | A line needs two rows and at most three axes. Bars hold 12 rows |
| `units-unknown` | Give the figures their units |
| `second-unit`, `mixed-currencies` | The rows name another unit, or several currencies. Split them |
| `rows-say-more` | Nothing: the rows hold sentences, three or more other facts each, or several figures to compare, and bars would show one of them |
| `holds-its-total` | Take the total out of the rows |
| `nothing-names-a-row` | No text field is different in every row |
| `asked` | You gave `table: true` |

These are about the data. A component you have not connected in `createAnswer` is also shown as a table, and that is not in this list.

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
| `group` | The field that rows next to each other share, such as a day. It is said once over them |
| `whole` | `false` when the rows are not parts of one total, as prices are not. They are then never a donut |
| `factId` | Two parts with the same one are the same fact, so it is shown once |
| `provenance` | The source, and its date |

## What it chooses

| Your data | What a reader gets |
|---|---|
| One or a few figures | KPIs |
| Figures over time, in order | A line chart |
| Figures for a handful of names | Bars, or a donut for parts of a whole |
| Many rows, many fields, or sentences | A table |
| One thing with several fields | A list of labels and values |
| Items that can be done | A checklist or a timeline |

A line needs `time`. Several figures in one chart need a `unit` they share; one figure on its own does not. Two to six names with one figure that has a unit and is never negative become a donut. If they do not add up to anything, as prices and averages do not, set `whole: false` and they become bars. One figure followed by charts in the same unit shares a card with them. Bars that show every column have no table under them, since the chart's Data view has it.

Rows sorted newest first are drawn oldest first. If dates are in no order, or units are mixed, it shows a table rather than a chart that could mislead. If nothing fits, you get the text alone.

## How it is arranged

- The first paragraph of your text leads. Figures and charts follow it, and the rest of the words come after them. A list, table, block of code or formula right under that paragraph is never cut in two: it goes with the rest. Text that opens with one goes after the figures.
- KPIs come before charts and tables. Facts about the answer stand beside it on a wide screen, and after it on a phone.
- Two small tables or lists share a row where there is room.
- Data marked `evidence` comes last. When all of it is evidence, it follows all the words.
- Rows compared on several things, or holding sentences, are one table that wraps. Bars would show only one of the things.
- A value that rows next to each other share, such as a day, heads them once. A last row called "Total" stands apart.
- A count that only says how many rows are shown is left out.

The rules look at the shape of your data: types, order, signs and repeats. They do not judge whether a figure is good or bad. The same data gives the same answer every time.

## Use it with or without a model

Automatic mode is the default, and it steps aside when a message already has a plan. Set `mode` on `ParergonMessage` to fix it:

- `auto`: a given plan, or else one made from descriptors.
- `planned`: only a given plan.
- `markdown`: only the text.
