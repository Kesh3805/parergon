Drag across the chart, or select rows in the table with Shift, then ask about what you selected. Nothing here calls a model: the question and what it would carry appear below.

::example workspace

## A table of any size

`ParergonGrid` reads rows into columns, each by the type its field declares, as [charts](/charts) do. Figures are held in typed arrays. Sorting and filtering return row numbers and never copy a row. Only the rows in view are in the page, so twenty thousand scroll like twenty.

It follows the grid pattern for keyboards and screen readers:

| Keys | What they do |
|---|---|
| Arrows | Move one cell |
| Home, End | To the start or end of the row; with Ctrl, of the table |
| Page Up, Page Down | One screen |
| Shift with Up or Down, or with a click | Select rows |
| Ctrl A | Select every row |
| Escape | Clear the selection |

A header sorts: figures from largest, words from A. Empty cells go last whichever way it runs. A selection shows a total for figures that add up and an average for those that do not, such as a margin.

## Ask about a selection

Pass `onAsk` and a selection gets an Ask button. It gives your app an `AskContext`: a question the reader can edit, and what the model is told. By default that is only the shape of the selection: its span, its size and the names of its series. Figures go too only with `includeFigures`, and then they are the ones your app computed.

```tsx
import { ParergonGrid } from "@parergon/react/grid";
import "@parergon/react/grid.css";

<ParergonGrid id="stores" title="Stores" fields={fields} data={rows} onAsk={(ask) => send(ask.draft, ask.context)} />
```

On a chart, drag across the plot, or focus it and use Shift with the arrow keys.

Not built yet: a drawer that keeps artifacts beside the chat, filters in the header, and Arrow tables. Not measured: scrolling speed on a slow phone.
