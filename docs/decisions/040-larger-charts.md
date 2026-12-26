# 40. Charts: one checked description, any painter, a table for every chart

Accepted, 18 December 2026

**Context.** The catalog's charts each work out their own scales and labels, and nothing can draw a long series.

**Decision.** `normalizeChart` checks a `ChartSpec` against its rows and returns one description: x kind, series with stable ids, a domain with round ticks, short labels that stay apart, and every row as a table. Each field declares what it is; nothing is guessed from how a number looks. Two units on one chart are refused, never a second axis, and `splitByUnit` splits them. A line longer than the painter shows is thinned with LTTB, keeping both ends and every gap, and the chart says it is an approximation. A painter implements `ChartAdapter` (mount, update, resize, setHighlight, setFocus, pixelToIndex, getPlotBounds, export, destroy) and takes its geometry from `placer`, so SVG and Canvas draw alike. The React shell owns what is read: title, legend, tooltip, keys row by row, table and note. `VizGroup` highlights series by id across charts and prose.

**Not chosen.** WebGL and WebGPU painters, a million-point promise, a second axis. ECharts stays rejected (size, canvas without text).

**Not measured.** Frame times for Canvas on a slow phone. Whether readers prefer the table or the keys.

**Separate entries.** `@parergon/core/viz` and `@parergon/react/viz`; the first load is unchanged (44.99 KB).
