A chart is described once, checked against its data, and drawn by a painter: SVG for ordinary charts, Canvas for long series. Titles, legend, tooltip and table are text, so every reader gets them.

::example charts

Point at a phrase, the legend or the line: the series is picked out by its id everywhere in the group. Focus the chart and use the arrow keys to read it row by row, or switch to the table.

## Say what each field is

Every field has a `semantic`: `money`, `count`, `percent`, `ratio`, `duration`, `time`, `year`, `category` and more. Nothing is guessed from how a number looks. A large integer is a time only if its field says so. A numeric string becomes a number only for a measure, and only as a plain decimal: `"000123"` and `"1e3"` are refused.

## What is refused

- **Two units on one chart.** Two scales suggest a link the data may not have. `splitByUnit` gives one chart per unit.
- **An id as a series or an axis.**
- **Times out of order, unreadable values, more than 12 series or 100,000 rows.**

The chart says why it was not drawn.

## Long series

A line longer than the painter shows is thinned with LTTB, which keeps its shape, both ends and every gap. The chart says it is an approximation; the table keeps every row. Over 1,500 points it is painted on Canvas, once per frame.

```tsx
import { ParergonChart } from "@parergon/react/viz";
import "@parergon/react/viz.css";

<ParergonChart spec={spec} data={rows} />
```

## Bars into a line, and back

When a reader switches a chart between bars and a line, each bar contracts to the point its value has on the line while the line appears, and grows back the other way. That only happens when the chart says which row is which observation:

::example morph

```ts
const spec: ChartSpec = { /* … */ mark, datum: { key: "id" } };
```

Every chart transition uses one identity check, `correspond` in `@parergon/core/viz`, and adds only its own rule on top (`morphPlan` for a change of mark, `updatePlan` for new values). A morph keeps observations, so it is strict. It needs datum ids that are plain, unique across the rows and all text or all numbers; one bar per observation (no groups); the same x dimension and series in both charts; and every kept observation at the same place along the axis. The axes switch at the halfway point, so two scales are never on screen together, and the line keeps its own gaps. Anything else crossfades, and the SVG says why in `data-transition` (`crossfade:missing-datum-identity`, `duplicate-datum-identity`, `incompatible-x-dimension`, `unsupported-mark-topology`, `incompatible-grouping`, and `incompatible-units` for an update). Bad ids never refuse a chart: it draws, and `chart.identity` says what was wrong.

New values for the same chart (switch the year) move each mark to its new place (`chart.update`). It is a move, not a count: the tooltip and the table show the new numbers at once, and nothing passes through values in between. Values that arrive as a stream, faster than twice the move's length, are drawn as they come, so a live dashboard never looks like a trend. A line whose gaps open or close, an area, and anything the shared identity check (`correspond`) refuses are drawn at once. The first picture of a chart may be revealed (`chart.reveal`): a line from the start of the reading direction, bars from their own baseline, up or down, as the catalog's bars are.

The chart and its table are two views of the same observations. The row you read in one is the row you are on in the other: point at a bar, switch to Table, and that row is marked and in view; arrow keys move through rows in both. A span picked in either (drag, Shift with an arrow, or Shift-click a row) is the same rows in both, and can be asked about from either. When new data arrives, these rows are found again by their datum ids (`carryRows` in `@parergon/core/viz`); a row that is gone lets go of the place or the span, and never passes it to a neighbour. Without ids, they are kept only while the x values are unchanged. The new view fades in (`chart.view`); nothing pretends a row slides into a bar, because a table row holds more than one mark.

How it moves is the experience's `chart.morph` recipe: a quiet profile crossfades, balanced and expressive morph, and reduced motion switches at once. A change that arrives mid-motion jumps to the chart already committed, then moves from there. The Canvas painter draws the new chart at once.

## Your own painter

A painter implements `ChartAdapter`: `mount`, `update` (with an optional transition it may ignore), `resize`, `setHighlight`, `setFocus`, `pixelToIndex`, `getPlotBounds`, `export` and `destroy`. It draws from the same `placer` geometry, so it lines up with the shell's tooltip and keys.
