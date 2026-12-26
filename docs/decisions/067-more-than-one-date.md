# 67. The order of the fields decides nothing

Accepted, 26 December 2026

**Context.** Another model ran the lists above an answer over orders with a day they were placed and a day they were paid. "Mar 2026" gave 150 or 950 for the same rows, by which of the two fields came first in the JSON, under the same words. A backend that writes its fields in another order would have changed a report and nothing on the page would have said so. The same guess stood in seven places: the lists, the buttons, comparisons, the note on a month that is only partly there, and both engines.

**Decision.** Two controls with the same words never stand for two calculations.

- **Where rows have more than one date, the one that is meant is said**: "placed Mar 2026", "by month (paid)", "Paid (by date paid)". With one date there is nothing to mix up, and nothing is added.
- **The same goes for a name that stands in two fields**: "billed to UK only", where goods are also sent to the UK. Two dates whose short names are alike, `paid_at` and `paid_on`, keep their whole names.
- **With no date settled, the list offers each** under its own name.
- **A comparison of two stretches without a date is sent back** to the model, which has to name one. It was a doubt before, and went by the first field when the model said the same again.
- **What needs a date and was given none** (a stock that is not added up over time) goes by names and never by place.
- **The test turns the fields round** and presses every way two deep. The same words must give the same answer. It found the partly-there month by itself.

What it costs: 0.5 KB compressed. The limit goes from 47.5 to 47.75 KB, for this only.

**Not shown.** That a model picks the date somebody meant. It is now on the page, where they can see it.
