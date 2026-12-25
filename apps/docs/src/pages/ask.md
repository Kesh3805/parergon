A person asks "Which market sold the most last month?" and then "leave out the app". The rows are in your database, there may be thousands, and the answer should be right.

Here is how the work is shared:

| Who | Does what |
|---|---|
| Your model | Reads the question and says what is wanted, as a small object: the figure, the grouping, what to leave out |
| Parergon | Checks that object against the question and the data, works out the figures, writes the sentence and picks the chart |
| Your reader | Takes a condition away or goes a step further with a press, and no model is called |

The model is shown the names of the fields and some of what they hold. It is not sent the rows, and it writes no figure. For a list of orders with six fields it reads about 700 characters, the same for 200 rows as for 50,000. [Try it with recorded questions, or paste JSON of your own](https://parergon.ostriumlabs.org/showcase/ask/).

## In a chat on the AI SDK

A desk is two things you add to tools you already have: `desk.shows("orders")` on a tool that looks something up, and one more tool, `answer`.

::code recipes/ask-data/route.ts

On the page, draw that tool's part with `AskAnswer`:

::code recipes/ask-data/Chat.tsx

There is nothing here for any one question. [The example app](https://github.com/Kesh3805/parergon/tree/main/examples/ask) runs it over 4,000 orders with a real model, and [the same chat in Angular](https://github.com/Kesh3805/parergon/tree/main/examples/ask-angular) uses `<parergon-ask-answer>` from `@parergon/angular/ask`.

## What is checked

An object from a model can be well formed and answer something else. So it goes back to the model, with the reason, when:

- it names a field or a value the data does not have;
- the question names something the data has, and the object leaves it out;
- it has a number nobody said, or a name nobody said (a name may be another word for what was said, so it is taken when the model sends it again);
- it keeps what the question leaves out, or the other way round;
- it calls a plain field "net sales", or adds up a rate, a balance over months or two currencies.

Some things only look wrong. The question says "pending" and the object counts every row, or it asks what got cheaper and the object keeps what went up. The model is asked about those once, and believed when it sends the same again.

These catch mistakes. They do not prove that a question was read as it was meant, so what narrows an answer is shown above it, where your reader can see it and take it away.

## What it says when it does not know

- **The data does not hold it.** A cause, a forecast or a missing field gets a sentence that says so, and no chart.
- **The question can be read in two ways.** It gives the readings and picks none.
- **A row has no figure.** The row is named, and the total is said to be unknown. It is never taken as 0.
- **A month is not over.** It is said on its own, and not compared as if it were whole. Pass `today` for this.

## Without the AI SDK

`createTalk(result, { say })` needs one function that sends text to a model and returns what it wrote.

```ts
import { createTalk } from "@parergon/core/ask";

const talk = createTalk(result, { today: "2026-12-01", say: ({ rules, prompt }) => myModel(rules, prompt) });
const turn = await talk.ask("Which market sold the most last month?");
```

`turn` goes to `<AskAnswer answer={turn} data={result} />`. `turn.message` is an ordinary message for `ParergonMessage`. With no model at all, `talk.openings` has questions the data can answer, and `talk.follow(text, ask)` answers one.

## What it costs

`@parergon/react/ask` adds about 31 KB of compressed JavaScript to the page and is loaded only if you import it. `createDesk` runs on your server.

## What it cannot do

- **One list at a time.** It does not join two lists. Join them in your tool.
- **Rows that were not sent.** It works on what the tool returned, and the page needs those rows to change an answer. A change over 50,000 rows took under a tenth of a second on a laptop, but that is 5 MB to send: total them in your database first.
- **Statistics and forecasts.** It adds, averages, counts, compares and divides.
- **Languages.** The checks read English. Questions in others may be answered, with fewer mistakes caught.
