# 73. A second look at lost words, MCP results read in one place, and KeepPlace in Angular

Accepted, 30 December 2026

**Context.** The zero in [ADR-072](072-nothing-lost.md) was measured after the checker had been put right. A second set of 72 answers, on other kinds of question and unseen until the run, did not pass: 63 of 30,434 words, in 3 answers ([the record](../../experiments/no-loss/README.md#the-second-test)). Apart from that, `readResult` and `readTools` drew a result of the Model Context Protocol as a table of its envelope, with the JSON as text in a cell. `ToolAnswer` read it well. And Angular still had no `KeepPlace`.

**Decision.**

- **A table keeps every cell of a row wider than its header,** up to 20,000 cells in all, so that one wide row cannot make a page of empty ones.
- **An address inside the answer stays dead.** Its words are shown. To make it work, headings need ids in the app's page, where another message or the app's router may use the same ones. It is counted, and waits for someone who needs it. ([ADR-074](074-places-in-an-answer.md) makes it work, without ids.)
- **The protocol's envelope is opened in core,** and all three use that. Structured content comes first, then JSON sent as text, one text for each row too, then the words as they are. A picture or a file is not laid out, and is reported.
- **`KeepPlace` in Angular is a directive, `parergonKeepPlace`.** React can look at the page just before it changes. Angular has nothing that runs then, and a message may change with nothing round it checked. So the directive notes the place after each render, scroll and change of size, as a distance down the page, which scrolling does not change.
- **`keep.mjs` moves real pages in both,** eleven ways in Angular and ten in React, and shows that the page does move without it.

- **`tool-answer.css` takes the browser's look back only inside an answer.** Its rules are heavy on purpose, against a chat's own. They also won over `grid.css` and `runs.css` on the same page. The docs now load both, so their tests would show it. In a bubble with hostile rules, 139 elements are styled as they were.

**Consequences.** Fix paths written for `/structuredContent/…` lose that first part. The limit for all that core exports went from 51 to 51.5 KB, and for what Ask adds to a page from 48 to 48.5 KB. A small app still loads 41 KB, under its 45.
