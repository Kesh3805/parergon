# 57. A whole answer: the sentence leads, one form for each part

Accepted, 24 December 2026

**Context.** We asked ChatGPT twenty ordinary questions and gave Parergon the same content ([what we found](../../experiments/research/chatgpt-layouts.md)). ChatGPT drew no cards. Its answers read well because a sentence that answers comes first, each part of the content is shown once in the form that suits it, and words in a table wrap. Ours had the better figures and the worse order: the words came last, a stranger's facts card came first, the numbers of the steps in a recipe were drawn as bars, and the same rows appeared more than once.

**Decision.** Automatic layout decides a whole answer, not one component at a time:

- **The first paragraph leads**, then what was asked for, then the rest of the words. This reverses "opens with the figures". The paragraph ends at a blank line or at the first line that opens a list, table, code or formula, so none of those is ever cut in two. A rule or a title alone is not a sentence. A text that opens with a list, a table or code has no such paragraph, and follows the data. Data that is all evidence follows all the words.
- **Facts support.** The fields of the thing asked about stand beside the answer from 880px, and after it below that. ChatGPT keeps one narrow column at every width.
- **One form for each part.** Rows compared on several measures, or holding sentences, are one table and no bars. `reasons` says `rows-say-more`. A place in an order, 1 to n, is not a measure. A count of the rows in view is not a figure.
- **What rows share is said once.** Rows together under one day get a heading (`group` on a descriptor, `groupBy` on Table). It is found only where most rows share, each value has one run, and a number counts only under a name such as day or week.
- **Words in a table wrap.** The table no longer runs off the edge to keep a sentence on one line. A last row called Total stands apart.
- **Small things stay small.** One figure is not as wide as the page, and nor is a table of two columns. A table or a list of facts is held narrower only where the gap it leaves looks meant, from about 800px (1120px for a wide one). In a narrower column it fills the width.

**No new component types.** [ADR-049](049-what-parergon-is.md) and [ADR-053](053-support-and-freeze.md) hold. Grid gained `lead`, and Table gained `groupBy`. What would need a new type is written down in the research as a case, not built.

**What it costs.** An answer that used to open with figures now opens with its first paragraph, in every app on automatic mode. Donuts and sparklines are fetched when first used, as Ranking is, to stay within 45 KB: their place is held at its size, with the names and values readable in it, until they arrive. The names along the axes of line and bar charts come with the same part; the marks, the reading and the data table do not wait for it. While an answer streams, a line is held for its first words, so the figures do not jump down. A last line that could still open a list, a table or code waits below the figures until it is known. Two things can still leave the lead once drawn, as only the line under them says what they are: a title underlined with dashes or equals signs, and a table header with no bar at its edge.

**Composed surfaces are no longer checked twice.** `compose` used to run the registry over its own output in the reader's browser. Property tests hold it to the same rules now, over any data.

**High, low, open and close.** A quote's high is money, and a count of open deals is not ([ADR-054](054-cents-or-whole.md)). These four are amounts only beside a price in the same object, or for a close that has a part of a unit and no other amount beside it. In every row the low must be lowest and the high highest, one of them must have a part of a unit, and nothing beside them may name weather. A quote in whole units gets no sign, which is the safe side.

**Not covered.** Steps in automatic mode, prose woven between the parts of a mixed answer, and marking what changed after a follow-up. The rules read names in English. A sentence is taken to lead because it is first: a model that opens with "Sure, here you go" has that lead.
