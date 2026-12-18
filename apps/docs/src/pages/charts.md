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

## Your own painter

A painter implements `ChartAdapter`: `mount`, `update`, `resize`, `setHighlight`, `setFocus`, `pixelToIndex`, `getPlotBounds`, `export` and `destroy`. It draws from the same `placer` geometry, so it lines up with the shell's tooltip and keys.
