Drag across the chart, or select rows in the table with Shift, then ask about what you selected. Nothing here calls a model: the question and what it would carry appear below.

## Try it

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

A header sorts: figures from largest, words from A. Press it again to turn the order around, and once more to stop. Empty cells go last whichever way it runs, and rows that tie keep their order.

To sort by several columns, hold Shift (or Ctrl, or Cmd) and press another header, or Shift with Enter from the keyboard: it sorts within the columns before it. Small numbers show the order. **Sort** opens the same thing as a list, for touch or when you would rather not hold a key: add a column, turn one around, or take one out. A screen reader hears the whole order each time it changes.

A selection shows a total for figures that add up and an average for those that do not, such as a margin.

**Filter** opens a row of filters under the headers: words a column contains, or the lowest and highest figure (`$100`, `1,200` and `15%` are read as numbers; anything else is left out, never guessed at). The count says how many rows are left, as "1,204 of 20,000 rows". A question about a selection says which filters the reader had, so the model knows they saw part of the table.

Each column's edge widens or narrows it: drag it, or focus it and use the arrow keys (Shift for bigger steps, Home and End for the narrowest and widest). Double-click it or press Enter to give the column back its share of the room. A table wider than its space scrolls sideways, filters and headers with it.

### Data that changes while it is read

Name the field that says which record a row is, and the reader's work follows the record. Select a load, open one, then press **Next update**:

::example live-grid

With `rowId`, the selection, the open rows, focus and the place scrolled to stay with their records when the data is sorted, filtered, reordered or replaced. A record that goes takes them with it, and is new if it comes back in a later update. Without `rowId`, new data clears the selection.

| Prop | What it does |
|---|---|
| `rowId` | The field that holds a record's id |
| `checkboxes` | A box in front of each row. Space on a row does the same |
| `details` | What a row opens to show, from its place in `data`. Enter on a row does the same |
| `search` | One box that finds text in any column |
| `words` | Words for a cell with no figure, by what the data holds there: `{ null: "Not reported", withheld: "Withheld" }`. They are left out of totals and sorted last. Any other text in a column of figures still refuses the table |
| `summary` | Drawn above the rows from what they show now |
| `labels` | The grid's own words for the search box, the boxes and the buttons |
| `height` | The most height the rows take before they scroll, 360 by default. `"all"` puts every row in the page, for a table of up to a few hundred |

`summary` is given the table and the rows on show, so a total never disagrees with them. `workOut(table, "cost", rows, "sum")` returns the figure and how it came about, as "Sum of 2 of 4 rows, 1 not reported, 1 withheld". With no figure at all it is a dash and has no `value`, which is not zero. `groupRows(table, "carrier", rows)` gives the rows of each carrier, for a chart.

`KeepPlace` goes round a conversation in a page that scrolls. What the reader is looking at stays where it is on the screen while the page above it grows or shrinks. Pass `follow` something that changes with each new piece, and a reader at the end is taken along.

The Angular grid has the same inputs. There, `details` and `summary` are templates: `<ng-template #more let-row>` and `<ng-template #above let-view>`. `KeepPlace` is a directive on the element round the conversation: `<div parergonKeepPlace [follow]="messages().length">`, from `@parergon/angular/grid`{{before 0.1.0-alpha.2}}, in the release after {{released}}{{/before}}.

### Data already in columns

`data` can be rows, or a table held as columns, such as an Apache Arrow table, passed as it is: anything with `numRows` and `getChild(name)` whose vectors have `get(i)`. Parergon reads it by that shape and has no Arrow dependency. A 64-bit integer is taken only while it is exact (up to 2^53); a larger one refuses the table rather than change silently. Dates are taken for time columns.

```tsx
import { tableFromIPC } from "apache-arrow";

<ParergonGrid id="orders" title="Orders" fields={fields} data={tableFromIPC(bytes)} />
```

## Ask about a selection

Pass `onAsk` and a selection gets an Ask button. It gives your app an `AskContext`: a question the reader can edit, and what the model is told. By default that is only the shape of the selection: its span, its size and the names of its series. Figures go too only with `includeFigures`, and then they are the ones your app computed.

```tsx
import { ParergonGrid } from "@parergon/react/grid";
import "@parergon/react/grid.css";

<ParergonGrid id="stores" title="Stores" fields={fields} data={rows} onAsk={(ask) => send(ask.draft, ask.context)} />
```

On a chart, drag across the plot, or focus it and use Shift with the arrow keys.

Not measured: scrolling speed on a slow phone, and whether columns beat rows on speed for your data; that is why Arrow stays optional.

## Keep an artifact: the dock and the drawer

In a chat, a chart scrolls away with the turn that made it. Inside a `ParergonWorkspace`, every artifact that has arrived gets **Pin** and **Open**. Pin it and try the correction:

::example dock

- **The dock** keeps a copy of the revision you pinned, under the same identity (run and artifact id) and with its lineage. Each pin says what it is: **Current** while the conversation still shows that revision, **Revision 1; 2 is newer** once a newer one arrives (Update pin takes it), and **As of** its data's date when it came from a restored conversation (`<ParergonRun history>`), because nothing live stands behind it.
- **The drawer** opens beside the conversation, which narrows rather than being covered. **Explore** draws the artifact with room. **Data & lineage** says where its figures came from: source, as of, rows, revisions, the query as the host described it (shown, never run), and the data itself. **Compare** sets two pins side by side, or a pinned revision beside the newer one, and says when they come from different sources or times.
- Escape closes it and puts focus back where you were. Its edge is a separator: drag it, or focus it and use the arrow keys. It is sized by ordinary layout, so charts inside fit with their own ResizeObserver; no transition has to finish first. On a narrow screen it is a sheet from the bottom.

**Download JSON** (in Data & lineage) saves the artifact as data with its lineage and revision (`exportArtifact`), never as a picture, so the figures stay figures. Pass `onPromote` and the drawer gets a button named by `promoteLabel` ("Add to report") that hands you the same record; what promoting means is your app's to say, so without it there is no button.

Keep the dock yourself to store it: pass `dock` and `onDockChange`, save `serializeDock(dock)`, and bring it back with `hydrateDock`. A dock that comes back is untrusted: every pin is checked again, like a run snapshot, and one that no longer passes is dropped and reported. A dock holds at most 24 pins; the oldest makes room.

```tsx
import { ParergonRun, ParergonWorkspace } from "@parergon/react/runs";

<ParergonWorkspace dock={dock} onDockChange={setDock}>
  <ParergonRun run={run} text={text} />
</ParergonWorkspace>
```

