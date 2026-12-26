# 51. Angular gets what React has, on shared rules

Accepted, 24 December 2026

**Context.** [ADR-049](049-what-parergon-is.md) paused the Angular renderer until an app outside this repository used it. That was lifted for Angular only. It had no automatic mode, which is the main thing Parergon offers, and six types of the catalog showed only their words.

**Decision.** Angular draws the whole built-in catalog, lays data out by itself, and has the entries `describe`, `brand`, `grid`, `viz`, `gate` and `runs`. No component was added that React lacks.

**The gaps closed.** Shared settings (`provideParergon`), brands, motion, streaming plain text, annotations, source lines, components of the app's own, a replacement for Markdown, a component that throws giving way to its sentence, new table rows settling in, `onDiagnostic`, and a chart scale that holds still while a slider moves. Charts set a shared selection.

**What is shared.** Rules and words that touch no page moved to core, and React reads them there: how the grid sorts, filters and says so, what a gate says in each state, prices, brands, source lines, what a run says of its steps, and what the workspace says of a pin. React's first load is unchanged at 44.97 KB. The chart painters need a canvas and core has no DOM types, so Angular keeps a copy that a test holds byte for byte equal to React's.

**How it is held to React.** Tests draw the same input in both and compare elements, attributes and text, at rest and after each step of clicking, typing and dragging. The class names are React's, so one stylesheet serves both.

**Functions as inputs.** `onAsk`, `onPromote` and `onNext` are inputs that take a function. An Angular output cannot tell whether anyone listens, and a button that does nothing must not be drawn.

**Not built.** The cards of `extras` and `packs` (about 6,000 lines of drawing with little to share), the agent cards, the experience layer, and the model prompt. The run and the larger charts therefore move as React's do outside its experience layer.

**Not known.** No app outside this repository uses it. Server rendering has not been tried, and no person has tested it with a screen reader.
