A reader moves a slider from 12 seats to 40 and asks "is that still the best plan?" Without this, the model answers about 12. `onChange` gives your app what the reader changed, and `changesForModel` puts it in words to send along.

## Try it

::example follow-up

## Send it with the next question

```tsx
import { changesForModel, ParergonMessage, type ReaderChange } from "@parergon/react";

const [changes, setChanges] = useState<readonly ReaderChange[]>([]);

<ParergonMessage message={message} onChange={setChanges} />;

const ask = (question: string) => send([question, changesForModel(changes)].filter(Boolean).join("\n\n"));
```

`changesForModel` gives an empty text when nothing is changed, so a question costs no more than before. Parergon sends nothing by itself, and calls no model.

In Angular it is an output: `<parergon-message [message]="message()" (changed)="changes.set($event)" />`.

## What counts as a change

- **It is compared with how the answer started.** A slider that is put back is no change, and the list is empty again.
- **Names are those the reader sees.** An option is "Team", not `plan_t`.
- **A figure that moved with it is a `result`.** Your app worked it out, and the reader did not choose it. The words leave its value out unless you pass `includeFigures: true`, as with [a selection](/workspace).
- **What a reader types is in it too.** If your answers have text fields, look at what you send.
- **Labels and values are quoted and cut at 200 characters.** They are data. That makes it harder for a typed text to pass for an instruction, and does not rule it out.

| Field | What it holds |
|---|---|
| `label` | What the control or the picked list is called |
| `from`, `to` | As the answer started, and as it is now |
| `kind` | `choice` by the reader, or `result` worked out from one |
| `unit` | The control's unit, if it has one |
| `key`, `surfaceId` | Which control in which part of the answer |

## What it does not tell

Which tab is open, how a table is sorted, and what a card keeps to itself, such as the people a recipe is scaled for. [Questions about data](/ask) have their own `onChange`, since there the question itself is what changes.

> Not shown: that a model answers better with this. It is told what is on the reader's screen, which it was not before.
