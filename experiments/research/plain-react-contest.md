# Parergon against ordinary React, December 2026

Would a coding agent do as well without Parergon? We asked before publishing, with the thresholds set beforehand.
The short answer: on showing every fact correctly, yes, it does as well.

## How it was run

- An agent that knew nothing of Parergon wrote a small chat app that shows raw JSON, nine hidden tool results, the
  facts a reader needs from each, and a scorer that reads the page in a browser. All were locked by hash.
- Four fresh agents got the same app and two example results. Two used ordinary React and any library, two used
  Parergon. All were told that unknown tools would come later. The same model family wrote and built everything.
- A second author wrote twelve more results. The builds were not touched before they were scored on them.

## Results

| Build | First set, 84 facts | Second set, 178 facts | Lines the agent wrote | First-load JavaScript |
| --- | --- | --- | --- | --- |
| Ordinary React, A and B | 83 and 84 | 176 and 176 | about 340 and 315 | 71 KB |
| Parergon with their own code around it, A and B | 84 and 84 | 174 and 176 | about 470 and 370 | 109 and 114 KB |
| Parergon alone, as our recipe has it, before the fixes | 67 | 120 | a few | 112 KB |
| Parergon alone, after the first fixes | 81 (seen) | **169 (unseen)** | a few | about the same |

"Seen" means that we had read those cases when we made the fix, so the figure is no evidence. After the second set we
fixed what it had shown us and scored 178 on it, which is no evidence either.

The scorer is not perfect. It does not take "8,650" under "Quote pence", nor "4.9" under "Scrap pct", as right. We
left it as it was.

## What it showed

- **Both agents given Parergon turned its automatic reading off.** They found that it left out lists and records inside
  rows, and rounded 0.9987 to 1. It also dropped the currency of rows in several currencies. None of it was reported.
- **Being complete is not an advantage.** A plain renderer that walks through any JSON is complete by default.
- **Where the two differ is in the layout.** Marks for five students, kept under their ids, were a nested list 1,400
  pixels tall in ordinary React, and one table in Parergon. That is an observation from pictures, not a measurement.

## The next two blind sets, and two agents who were free to leave

| Set | Facts | Parergon, unseen | Misleading | Ordinary React, A and B | Misleading |
| --- | --- | --- | --- | --- | --- |
| Third, 16 results | 149 | 134 | 7 | 140 and 140 | 1 and 1 |
| Fourth, 14 results | 99 | 91 | 2 | 95 and 95 | 0 and 0 |

The misleading figures were rounded rates and coordinates, and commas in years, a supplier number and a port. The
build between the two sets had been changed for the third.

Two fresh agents were then told that Parergon was optional. **Both tried it and both dropped it**, and wrote about 430
and 500 lines of their own. Both said that a result such as "Done" or an empty list drew nothing and gave no warning,
and that a list of repairs opened with bars of what each would cost.

## The last test, with its pass marks set before it is run

Written on 25 December 2026, before its cases existed. The build is frozen at the commit that adds this section.

A new author, who sees none of the failures above, writes 20 results with at least 150 facts. They include single
values, empty results, partial results, nested lists, identifiers and figures whose meaning is unclear. Parergon runs
as our recipe has it, with no code around it, beside the same two builds in ordinary React.

| Measure | To pass |
| --- | --- |
| Misleading facts. A rounded mark on an axis is not one when the exact figure can be read | 0 |
| Blank results | 0 |
| A result that says it is partial, shown without saying so | 0 |
| Facts found | no more than 2 points below the better of the two |
| Runtime failures | 0 |
| First load | 45 KB or less |

Two fresh agents get the same optional brief as before. One has kept Parergon when it draws the actual tool results,
its automatic reader is used, and no second general renderer stands beside it. A small fallback is allowed.

| Correct | Kept by | What we do |
| --- | --- | --- |
| Pass | 2 of 2 | Publish the alpha |
| Pass | 1 of 2 | Publish the alpha, and look into the refusal |
| Pass | 0 of 2 | At most an experimental package. No more work on broad automatic layout |
| Fail | any | Hold back the automatic behaviour that is unsafe. Publish a smaller part if that part is safe |

There is no further round of fixing and testing after this one. A fact marked wrong by the scorer is looked at by hand,
and each such decision is written down here.

## The result of the last test: it failed

Run on 25 December 2026 on the frozen build (`3ab1b16`), once. 20 results, 172 facts.

| Measure | To pass | Parergon | Ordinary React, A and B |
| --- | --- | --- | --- |
| Misleading facts | 0 | **1** | 1 and 0 |
| Blank results | 0 | 0 | 0 and 0 |
| Partial, and not saying so | 0 | 0 | 0 and 0 |
| Facts found | at least 169 | 170 | 168 and 171 |
| Runtime failures | 0 | 0 | 0 and 0 |
| First load | 45 KB or less | 38.8 KB | not measured in this round |
| Kept by a fresh agent | see above | **0 of 2** | |

The misleading fact was a cost centre, 4410, written "4,410". No decision by hand was needed. With the two agents
before them, **four of four agents who were free to leave did**, and wrote 430 to 755 lines of their own.

What the last two gave as reasons:

- Values that vanish: one deep inside an object, rows that hold two lists, a `null` that stands for a closed day.
  The first of these was drawn as a heading with nothing under it, by the fix for blank results made that same day.
- Charts nobody asked for: order numbers by year, and margin by barcode.
- On a phone the table of repairs hides its status, date and price behind sideways scrolling.
- Dates and numbers are written the American way only.
- Warnings and errors look like any other fact.

By the rule written above, the unsafe part is held back: no whole number gets a comma unless it has a unit. The faults
in values that vanish, except the `null`, are mended too. **None of this has been tested on cases we had not seen, so it is not a pass.**

## What we may and may not say

We may say that Parergon turns tool results into interfaces with no extra call to a model, and that every value is
shown or reported. We may not say that it is more correct, less work or smaller than ordinary React, nor that its
layouts are better, until people have been timed finding answers in both.
