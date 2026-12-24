A chart fits any business. A boarding pass fits one. These cards are made for one job each, and a model needs to know very little to use them.

These are examples more than a promise: they work and are tested, but [may move or change](/status) before the core does.

## Point a card at a record

The model names a card and says where the record is. The card finds the fields, reads common names for each, and works out the rest: the hours in the air, the nights, the total.

```json
{ "type": "Flight", "props": { "data": { "path": "/flight" } } }
```

If your field has a name the card does not know, say which it is:

```json
{ "type": "Flight", "props": { "data": { "path": "/flight" }, "fields": { "gate": "door_no" } } }
```

A card that cannot find what it needs is not filled in with guesses. It says which field is missing. Where a sum needs a figure it cannot read, or one you withheld, it shows no sum.

Three things to get right in your data:

- **Amounts are whole units.** Send `12.5` for $12.50. Some payment services send `1250`.
- **Put `currency` on the record**, or on each row when they differ. Amounts in different currencies are listed and never added up.
- **Give times an offset**, such as `2026-06-12T09:40+01:00`, if you want to see how long something takes.

## Take the pack for your business

A pack is a catalog: its own cards, and the general components that go with them. A model given one pack has a short list to choose from.

::packs

```tsx
import { packs } from "@parergon/react/packs";
import "@parergon/react/packs.css";

const registry = registryFromCatalog(packs.travel.catalog);
```

## Let the data pick the cards

`suggest` reads your data and returns finished cards for it, best first. No model is involved, and the same data gives the same list.

::example suggested

Each suggestion has a short `id` and says what it `shows`. You can show the first ones, as here, or give the list to a model and ask it for ids. A small model then picks from cards that already work, and cannot get a path or a prop wrong. This has not been measured with real models yet.

Suggestions are read from field names and types. They can fit the shape of your data and still miss its meaning, so look at them before you rely on them.

## Let the model design a card

When no card fits, [Design](/components/design) lets the model lay one out. It says what goes beside what, and which field plays which part.

::example designed

| Write | To get |
|---|---|
| `[a, b]` | A column. A list inside it is a row, then a column again |
| `{ "split": [a, b] }` | Two sides |
| `{ "grid": [a, b, c] }` | Equal cells, as many as fit |
| `{ "each": "stops", "show": a }` | The same part for every row of a list |
| `{ "title": "name" }` | A field in a role: `title`, `figure`, `text`, `quiet`, `pill`, `fact`, `bar`, `curve` or `picture` |
| `{ "label": "Costs" }` | Words of its own |

The model writes no markup, styles or code. Type, spacing and contrast stay ours. A label or unit with a digit in it is refused, so the figures in the card come from your data. Labels are still its own words: it could spell a number out, or call something the best. A refusal names the part that was wrong, so the model can correct it.
