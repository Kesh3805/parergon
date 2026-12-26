# 36. Other layouts for one answer, and a trial of which people read best

Accepted, 17 December 2026

**Context.** Learning which layout helps needs a layout that can be swapped without changing the answer, and a measure of which is better. Neither existed.

**Decision.** `experiments/trials`, private and apart from the packages an app installs. Core and React know nothing of it.

- **Rewrites.** Eight fixed rules make other layouts of one answer, one change each. A separate reader, `factsOf`, lists what each layout tells a person: names, figures, units, headings, order. A layout is kept only when the lists match. What it adds or moves must be declared, and the order of time is never broken. `checkPlan` judges it as it would a model's plan.
- **A record.** Each layout has one: its parent, its steps, a hash, and nothing the answer says. The steps make the layout again, or are refused.
- **A trial.** One comparison: the chart, or a table of the same figures. Four kinds of question over made-up rows, each asked once in either layout, in an order drawn beforehand. The measure is right answers. Giving up, running out of time and leaving all count as not right. It is a pilot, and cannot name a winner. [The protocol](../../experiments/trials/protocol.md) was written before anyone took part.
- **A report.** People are the unit, not answers. Nothing is said of a layout until 699 people have seen both. The ranges hold however often someone looks, and the four comparisons share one chance in twenty of being wrong. When more than one pair in twenty is left half done, no result is given.

**What was wrong with the first version.** It had five kinds, seven rewrites and ten comparisons, and would have needed more people for a vaguer answer. A hostile review then proved fifteen faults in it. Among them: a layout could name a best row by a figure the reader was never shown, a donut rounded two values to the same text, a file could claim a layout nobody saw, people who left because of a layout made it look better, and on a phone a bar chart lost most of its names. Each is fixed and has a test.

**Same facts, not same reading.** The check shows that a layout says the same. It cannot show that it is as easy to read, and does not claim to.

**Not built.** A bandit, preference learning, a reward model, simulated users as evidence, and any layout promoted by itself. Each needs a difference to learn from, and none has been shown. Simulated people are used only to test the sums, are marked, and are never added to real ones.

**When to drop it.** If enough people take part and no layout is better by a margin worth having, or only one trick on one kind of question is, then one fixed layout is the right answer and choosing between them is not worth its cost.

**Limits.** No person has taken part yet. Answers stay in the browser until someone exports them, so a file can be made up: a report trusts whoever sent it, though not its sums. The people who take part will not be a sample of anyone. The figures are short and tidy, which real ones are not.

**Also.** A pipe step could not name a field with a space or an accent, such as "Fuel cost", so such a column could not be sorted or added up. It can now.
