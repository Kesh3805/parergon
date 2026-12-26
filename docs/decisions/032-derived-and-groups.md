# 32. Sums between figures are components, and a checker reads meaning

Accepted, 17 December 2026

**Context.** ChatGPT and Gemini, asked for seats left or hours by team, could only hedge: a pipe ends in one figure from one list. Their answers to each other's questions then passed every check and were wrong in meaning ([the prompt trial](../../experiments/semantic/prompt-trial.md)).

**Decision.** `Derived` takes one figure from another, and `Groups` totals rows by a field. They are components and not pipe steps, so the protocol does not change, nothing is added to the first load, and the working is on show beside the result. A unit can say how a figure is stored (`"USD/100"`, `"ratio"`). `checkPlan` compares a plan with the data's own words, units and currencies, and refuses only what it can be sure of: a field named `_cents` is in cents, while 0.9 in a field named `fee` may be nine tenths of a percent.

**Values stay out, with three exceptions.** The model hears how long dates run for in coarse words ("a week or less") and that a number lies from 0 to 1. A refused plan is told how the data spells a word it used, and which currency its rows are in. The host can name fields whose words it may hear.

**Declined.** Merging look-alike components such as Progress and Gauge, as both models asked: it breaks plans that name them. Choosing components by the data before asking: packs do that, and the host knows its subject.
