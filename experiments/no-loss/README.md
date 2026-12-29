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
