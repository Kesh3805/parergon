# 41. The workspace: column tables, a grid that shows a window, and Brush-to-Ask

Accepted, 18 December 2026

**Context.** Readers want to scroll and sort a large result, and to point at part of a chart or table and ask about it.

**Decision.** `columnize` reads rows into columns by declared type: figures into a Float64Array with a mask for empty cells, the rest as text. A value of the wrong kind refuses the table. `sortIndex` and `filterIndex` return row numbers and never copy rows. Sorting is stable, and empty cells go last both ways. `summarize` totals only what adds up: a percentage, a ratio, a rank or a time gets an average, never a sum. `ParergonGrid` keeps only the rows in view in the page and follows the ARIA grid pattern. `askAbout` turns a selection on a grid or a chart into a draft question and context. By default the context carries the selection's shape and no figures; `includeFigures` adds figures the host computed.

**Why no Arrow.** Typed arrays give the speed that matters here with no dependency. Arrow can come in when a benchmark asks for it.

**Built since.** Filters in the header (typed text and ranges, unparseable figures left out, filters carried into Ask context), column resizing by pointer and keys, and column input read by the shape of an Arrow table (`ColumnSource`), with no Arrow dependency: 64-bit integers only while exact, dates for time columns. The drawer and dock: [ADR-043](043-dock-and-drawer.md). Sorting by several columns: a modifier press adds or cycles a further key, and a Sort button does the same without one. Only the first key carries `aria-sort`; the others are described in words, and a status line announces the whole order.

**Not measured.** Scrolling on a slow phone. Whether readers find Shift-select.
