# 33. Analysis components say what the data cannot carry, and every state has a picture

Accepted, 17 December 2026

**Context.** A chart that draws whatever it is given makes a guess look like a finding. Missing were distributions, groups over time, forecasts and tests.

**Decision.** `analysisSet` has ten components. A model names fields and never gives a figure or a conclusion. The component does the sums, says the result in a sentence, and says when there is not enough: no box for a group under 20 values, no usual range under 20 points, no winner while the range crosses zero. "How this is worked out" opens to the sums themselves.

**Methods.** Percentiles by linear interpolation. Individuals chart limits at 2.66 mean moving ranges. Newcombe's interval for two shares, checked against his published example, with Bonferroni when several are compared with the first. Far values beyond three times the interquartile range are gathered. Minitab's help advises at least [20 values for a box plot](https://support.minitab.com/en-us/minitab/help-and-how-to/graphs/boxplot/before-you-start/data-considerations/). Sources on control charts ask for anything from 10 to 30 points, so 20 there is our choice, as is ten events for a test. Eight points in a row on one side of the average is the usual sign of a change. In a simulation of plain noise it spoke up in a quarter of charts with 90 points, so the number grows with the points, to about one false alarm in twenty charts.

**Reviewed.** A reviewer who had not written it proved fourteen faults before release, each now a test: rates multiplied to a hundredth of what they are, a withheld first version replaced by the next one in silence, shares over sums with a part missing, rows drawn backwards when a query gave the newest first, and limits rounded away. A missing part now stops the claim, not only the part.

**Limits.** The test assumes its size was fixed beforehand, and the component cannot know: it says so. Retention takes the rows as complete. The control chart assumes neighbouring points do not depend on each other, and a slow rise will set it off.

**Gallery.** Each component is drawn as it should be, crowded, with one row, with long names, with gaps, empty, loading and withheld, in two themes, three widths and both directions. It found four older components that broke with long names. Pictures are compared with those of the last version that passed, built on the same machine, and none are kept in the repository: they would differ by system and grow it with every change. The cost is building two versions in CI.

**Declined.** Cutting `WhatIf`: its formula is already on show. A second axis on `Pareto`: each bar starts where the last ended, which shows the same climb on one scale. Making forecasts: a method chosen without knowing the data is a guess.
