# 29. A model may design a card, from parts that are ours

Accepted, 16 December 2026

**Context.** No catalog has a card for everything.

**Decision.** `Design` takes a layout: what goes beside what, and which field plays which part. It is data, checked like any other props; there is no markup, style or code in it. A label or unit with any sign for a number in it is refused, the record's own currency wins over the one named, and a field the record lacks is not echoed, since its name would be the model's words.

**Layouts are plain lists.** The limit on how deep props may go is a safety limit, so it was not raised. A list is a column, and a list inside it is a row.

**Limit.** `title` and `label` are still the model's words, as in every component. "Best price" above a figure is possible, and so is a number spelt out.
