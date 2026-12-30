# Does Parergon lose anything a model said?

Locked on 29 December 2026, before any fix and before any of the answers below was read.

**The principle.** A strong model with Parergon must never be worse than the same model without it. This is the part of that which a program can settle: an answer drawn by Parergon still says everything the answer said.

## What prompted it

A probe of 30 short lines, on the published `0.1.0-alpha.0`, found words that were in the answer and not on the page. `if x<y then z>w` became "if xw". `List<String>` became "List". Everything inside `<details>` on one line was gone, and so was a footnote's text.

## The test

- **Answers.** Three models (Opus, Sonnet and Haiku) each answer the 24 questions in `prompts.json` in their usual way, not told what is looked for. 72 answers. Nobody working on the fix reads them before the run that counts.
- **A word is lost** when it is in the source and neither in the text drawn nor in an attribute that carries it (a link's address, a picture's description, a code block's language). The names and attributes of real HTML elements, comments and Markdown's own signs are not words of the answer. A name in angle brackets that is no HTML element is.
- **Maths** written as `$…$`, `$$…$$`, `\(…\)` or `\[…\]` has to be drawn as maths, or be shown as it was written.
- **Run once** on the build before the fix and once on the build after it. The checker is written before either, and is tried on made-up lines only.

## Passes when

| | |
|---|---|
| Words lost, after the fix | 0 in all 72 answers |
| Formulas neither drawn nor shown as written | 0 |
| Model calls added, and words added to the model's instructions | 0 |
| Tests on hostile input | All pass, none changed to allow more |
| Markdown's own load, compressed | At most 3 KB more |

A miss is reported as a miss. What it shows may be fixed afterwards, and the figures here stay.

## What it cannot show

That answers are better with Parergon, or that people prefer them. All three models are by one company. It says nothing was taken away, and no more.

# The second test

Locked on 30 December 2026, before any answer below was written.

**Why.** After the first test two faults of the checker were corrected, so its zero was measured on answers that had been seen. This one is on answers nobody has seen, and of kinds the first had few of: long reasoning, proofs, API documentation, citations, six languages, tool results and a request with several turns in it.

- **Answers.** Opus, Sonnet and Haiku each answer the 24 questions in `prompts-2.json` in their usual way, and are not told what is looked for: 72 answers, in `answers-2/`. Nobody reads them before the run.
- **The build** is `main` as it was released in 0.1.0-alpha.1. **The checker** is `check.mjs` as committed with this text. Neither changes before the run.
- **A reply that stops part of the way** is new. Each answer is cut at up to 24 places and drawn as if the model had stopped there. All that came before its last line must be on the page. This check was tried on the first 72 answers.

| Passes when | |
|---|---|
| Words lost in whole answers | 0 |
| Formulas neither drawn nor shown as written | 0 |
| Words lost in answers that were cut | 0 |

One run. If something is lost, each case is looked at by eye and called a fault of Parergon or of the checker, and the first figure stays as it was printed. The limits are those of the first test: the models are still all by one company.

## Result, 30 December 2026

**It did not pass.** The run is in `results/second.txt` and `results/second-cut.txt`, on 0.1.0-alpha.1 as npm has it.

| | Found | The rule |
|---|---|---|
| Words lost in whole answers | 63 of 30,434, in 3 of 72 answers | 0: **missed** |
| Formulas neither drawn nor shown as written | 0 of 329 | 0 |
| Words lost in answers that were cut | 1,316 over 62 of 1,717 cuts, all in the same 3 answers | 0: **missed** |

Each was looked at by eye, and none is a fault of the checker:

- **Cells of a table, in one answer.** A pattern with a `|` in it made its row wider than the header, and Markdown leaves out what is past the header. This was a real loss: 20 words. Every cell is now kept.
- **Addresses inside the answer, in two answers.** `[Slow](#4-slow-internet)` shows "Slow", and does nothing when it is pressed. No word a reader would see is missing. A list of contents that cannot be used is still less than the model wrote, and it is **not repaired**.

After the repair the checker counts those links apart, as `linksInside`, and no longer as lost words. With that, both sets lose nothing, whole or cut (`results/second-after.txt`, `results/second-cut-after.txt`). Those two files are not blind results. Since [ADR-074](../../docs/decisions/074-places-in-an-answer.md) those links lead to their headings, and `linksInside` counts only the ones that still do nothing: none in either set.
