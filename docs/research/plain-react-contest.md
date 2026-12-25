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

## What we may and may not say

We may say that Parergon turns tool results into interfaces with no extra call to a model, and that every value is
shown or reported. We may not say that it is more correct, less work or smaller than ordinary React, nor that its
layouts are better, until people have been timed finding answers in both.
