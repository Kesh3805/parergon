# 28. Cards for a business, found by name and filled from one path

Accepted, 16 December 2026

**Context.** A model has to write a chart's title, axes, fields and units, and weak models get some of them wrong. A card for one job knows those already.

**Decision.** A business card takes a path and little else. It finds its fields by name, with a few other names for each, and works out what follows: hours in the air, nights, the sum. `fields` settles any other name. Packs group the cards by business, so a model reads a short list. `suggest` goes further: it reads the data and returns finished cards, so a model may only choose, or not be asked. It is fixed rules, not a model, and gives the same list each time.

**Outside the built-in catalog.** The extras, packs and `Design` are entries of their own and add nothing to the first load.

**Wrong is worse than empty.** A hostile review ran the first version and found false figures: dollars added to yen, a line total multiplied again, a parcel "arrived" because its last event had happened, doses dropped in silence. The rules that came of it: nothing is added across currencies; a total the host gave is the one shown; a row or field that cannot be read is counted aloud, and where a sum needs it there is no sum; an ambiguous name is not an alias (`energy` may be kilojoules, `duration` may be seconds); figures keep the precision they came with.

**Withheld values.** The engine already refuses a total that rests on one. A card adds up for itself, so a bound value now says where something was taken out, by place and never by value, and the card works nothing out around it.

**Not measured.** Whether a small model does better with packs or suggestions has not been tried with real models.
