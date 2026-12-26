# 50. Descriptions can be worked out from the data

Accepted, 23 December 2026

**Context.** Automatic mode needed descriptors written by hand before it drew anything, and a tool's result needed its call id in a path, which is only known at run time. Both would turn a developer away in the first minutes.

**Decision.** `describeData` reads JSON and writes descriptors with fixed rules. `toolDescriptors` finds tool results by tool name. Both are in `@parergon/react/describe`, outside the first load. The front page draws whatever JSON a reader pastes, in the page, with a reason for each part.

**The three questions.** Developers trying Parergon on their own data need it. Today they write descriptors or a component. They would switch because the first result takes one line and can then be corrected.

**Three rules changed.** Rows sorted newest first are drawn oldest first instead of being refused; any other order is still a table. One measure on its own may be charted without a unit, since it cannot clash with itself; several still need one in common. A descriptor may say `whole: false`, so prices are bars and not slices.

**It would rather say less.** It never infers a donut, since nothing in JSON proves that rows are complete and add up; a developer asks for one by writing the descriptor. No unit is guessed from a value. A lower-case currency is ignored, because services that write it that way send cents. Two currencies stay in a table. Fields a chart would drop follow in a table, except a plain `id` and values nested inside a row.

**Corrections.** `describeData` and `toolDescriptors` take fixes by path: a label, a unit, hidden, or kept in a table. They apply before the layout is picked, since a unit decides what may share an axis. Choosing a chart type, colours, axes and expressions were refused, because that would be a second layout language.

**Tidying.** `tidy` is separate from `describeData` because descriptor paths must point at data that exists, and the renderer needs that data too. It converts no value. It refuses to open deeper than four levels, lists with several items in a row, mixed shapes, cells without names unless the app gives them, name collisions, ragged rows, bad column names and oversized lists. 40 response shapes from public API docs are kept as a test (`packages/core/test/corpus-public.ts`).

**Known limits.** It reads English field names. Times written as epoch numbers are shown as numbers. A name can mislead it, so its output is meant to be read and kept.

**Not taken.** Metric definitions a model cannot rename. They would add a second contract to learn before any app has asked for one.
