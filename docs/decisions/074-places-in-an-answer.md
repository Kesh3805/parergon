# 74. A link to a heading of the answer leads there

Accepted, 30 December 2026

**Context.** Models write lists of contents: `[Amount](#amount)`. Two of the 72 answers of the second test had them, with 11 links. Their words were shown and the links did nothing. [ADR-073](073-mcp-and-keep-place.md) left it so, since a heading with an id from a model may take the place of one of the app's, or of another answer's.

**Decision.**

- **No heading gets an id.** A link knows which heading of its own answer it leads to, first, second and so on. A press finds that one on the page.
- **Names are read as GitHub makes them,** and more loosely where models are loose: any number of dashes counts as one. A mark such as `<a id="setup"></a>` right before a heading names it too.
- **It is a link only if its heading is there.** Otherwise its words are words, as before. While an answer streams, it becomes one when the heading arrives.
- **All of the answer's text counts,** also with a chart in the middle. Headings inside cards do not.
- **A press unfolds what hides the heading, scrolls to it, and moves the focus there.** The page's address stays as it is, as the app's router may use what is after the `#`. It scrolls at once, unless the app's own styles say smoothly.

**Consequences.** `places.mjs` tries all 11 links of those two answers in a real browser, by mouse and by key, in React and in Angular. An app with a header that stays on top sets `scroll-margin-top` on the headings. An app that draws Markdown with its own component does this itself.
