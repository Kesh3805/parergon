# 72. Nothing an answer said is lost, and the model hears what was changed

Accepted, 29 December 2026

**Context.** Parergon must not make a strong model worse. It did: `if x<y then z>w` was drawn as "if xw". We fixed a rule before any repair ([experiments/no-loss](../../experiments/no-loss/README.md)), had three models answer 24 everyday questions, and looked for every word and formula of the 72 answers on the page. Nobody read the answers before the repair was finished.

| | 0.1.0-alpha.0 | After | The rule |
|---|---|---|---|
| Words lost, first run | 268 in 8 answers | 9 in 2 | 0: **missed** |
| Words lost, checker put right | 259 in 6 | 0 of 24,828 | 0 |
| Formulas not drawn, of 133 | 0 | 0 | 0 |
| Model calls and prompt words added | 0 | 0 | 0 |
| Tests on hostile input | pass | pass, none changed | all |
| Compressed script, Markdown part | 58.5 KB | 62.0 KB | at most 3 KB more: **missed**, 3.5 |

The nine were faults of the checker, seen by reading both answers: it split "\`Integer\`s" in two, and could not read a formula ending in `\%`. It was corrected after the run, so the second row is not a blind result. Both outputs are kept.

What was lost was mostly one table with `<br>` in its cells, two lists of footnotes, and the titles of folded answers.

**Decision.**

- **A tag that only sets words is drawn as the element Markdown would give,** with no attribute except an address, and goes through the same sanitizer. Any other tag is text. In a line a tag counts only with its other half, since "the `<p>` tag" is about it.
- **We read the tags ourselves.** A full HTML parser would cost more than the whole repair.
- **A folded answer and an HTML table are one block,** and what is folded is read as Markdown.
- **A footnote keeps its name and its place.** Blocks parse alone, so there is no list to number it in.
- **`\(` and `\[` are maths,** unless plain words are between them. None of the 72 answers wrote them, so this rests on our own examples.
- **`pnpm no-loss` runs with every check,** on the same 72 answers.
- **`onChange` says what a reader changed,** compared with how the answer started. `changesForModel` puts it in words, quoted. Nothing is sent unless the app sends it. A figure the app worked out is left out unless asked for, as in `askAbout`.

**Consequences.** The test that holds everything the React package exports to a size went from 47.5 to 48.5 KB, and the one for core from 50.5 to 51 KB. What a small app loads stays under its 45 KB. A tag such as `<thinking>` used to vanish and its words stayed. Now the tag shows too.

**Not shown.** That answers are better with Parergon, that anyone prefers them, or that a model answers a follow-up better when it hears what was changed. The first two need people. All three models are by one company.
