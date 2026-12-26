# 62. What the closed test found

Accepted, 26 December 2026

**Context.** 288 questions nobody here had read were put to the engine once ([the test](../../experiments/ask-exam/README.md)). With the small model it gave 126 right answers and 22 wrong ones. The same model writing SQL gave 147 and 34. The bar we had set was 95% of SQL's right answers, which is 140. **It was not met.** Most of what was lost was silence, and most of that had two causes.

**Decision.** Fixed at the cause, each with a test:

- **Results as `columns` with `values` or `data`**, as in one series of InfluxDB or a "split" of pandas, were no table at all. They are read now, with objects inside their cells opened as they are elsewhere. A whole InfluxDB answer, with lists of series inside lists of results, still is none: give it the series.
- **What an app says of a field did not reach the fields inside it.** "`this_month` is March 2025" was given, and the model was shown `this_month.parcels` and told that today is in April. It said that March was missing, and was right to.
- **"The average per depot" was the average of the rows.** `tally: "average"` is what one depot has on average. An ask that could be either is sent back with both ways to write it.
- **A count nobody asked for** is questioned.

**After it**, a review of the new code and a run with a real model found more, and these are fixed the same way:

- **A word is held against a count only when it says what kind of thing**: "overdue" in "overdue orders". "Orders placed" is counted and remarked on. The hold is for every way of counting, not only for one figure.
- **A first place that is shared is said to be shared.** Cut to one, a tie looked like a winner, and two equal meanings looked different.
- **Two meanings go on one scale only when they are of one kind.** A number of buyers and an amount without a currency both have no unit, and are not alike.
- **A model that stops at a defined word is sent back once**, because the reader can press what it means.
- **A month with no year is the last one there was.** Where the data has two, the other is questioned.
- **A unit is not passed to a nested field from one that has exactly that name.**
- **A model that is sent back may not fall silent.** `prepareStep: desk.again` asks for a tool call after an ask that was not taken, and a page says when nothing came. Before, the reader waited for an answer that had ended.
- **What is wrong besides is put right before a choice.** The buttons carry the rest of the ask, so a wrong month would have been in each.
- **Whose average it is** is questioned: "the average order per market" is of orders, and not of markets. An "average" that nothing in the ask stands for is told.

**What this does not show.** The questions are read now, so a better score on them would prove nothing and is not given. Whether these changes help needs questions that are new.
