A person asks "Which market sold the most last month?" and then "leave out the app". The rows are in your database, and there may be thousands.

Give your chatbot answers people can edit. Users change the figure, the filters, the grouping and the dates in the answer itself, and Parergon works out the figures and the sentence again without another model call.

Here is how the work is shared:

| Who | Does what |
|---|---|
| Your model | Reads the question and says what is wanted, as a small object: the figure, the grouping, what to leave out |
| Parergon | Checks that object against the question and the data, works out the figures, writes the sentence and picks the chart |
| Your reader | Takes a condition away or goes a step further with a press, and no model is called |

The model is shown the names of the fields and some of what they hold. It is not sent the rows, and it writes no figure. For a list of orders with six fields it reads about 700 characters, the same for 200 rows as for 50,000. [Try it with recorded questions, or paste JSON of your own](https://parergon.ostriumlabs.org/showcase/ask/).

## Add it to a chat you have

You need a chat on [AI SDK](https://ai-sdk.dev) 7 with React, and one tool that looks up a list. [Install the packages](/quick-start) first.

**On the server**, make a desk for each request, and add five lines to what you pass to `streamText`:

```ts
import { createDesk } from "@parergon/react/ask/server";
import { convertToModelMessages, isStepCount, jsonSchema, streamText, tool } from "ai";

// The messages useChat sent, and the day it is where your reader is. This is the day in UTC.
const desk = createDesk({ messages, today: new Date().toISOString().slice(0, 10) });

const tools = {
  findInvoices: tool({ ...yours, toModelOutput: desk.shows("invoices") }), // 1. A name of your choice for the rows. The model uses it.
  answer: tool({ ...desk.tool, inputSchema: jsonSchema(desk.tool.inputSchema) }), // 2. The tool that answers.
};

streamText({
  model,
  instructions: "... For a question about the invoices, look them up if they are not here yet, then call answer.",
  messages: await convertToModelMessages(messages, { tools }), // 3. With `tools`, or the model is sent all the rows on the next turn.
  tools,
  stopWhen: [desk.done, isStepCount(6)], // 4. Nothing is left to say after an answer.
  prepareStep: desk.again, // 5. If an answer was sent back to the model, it tries again.
});
```

**On the page**, draw every part that is not text with `AskPart`. It draws nothing for a part that is not an answer:

```tsx
import { AskPart } from "@parergon/react/ask";
import "@parergon/react/styles.css";
import "@parergon/react/ask.css";

const chat = useChat();

message.parts.map((part, i) => (part.type === "text" ? <p key={i}>{part.text}</p> : <AskPart key={i} part={part} chat={chat} />));
```

That is all of it. An answer is taller than a sentence, so let your chat scroll to a new one. Your own text parts stay as they are. Ask "Which customer did we bill the most?", change the grouping above the answer, then type "only October": the next question is about what you see. There is nothing here for any one question.

`AskPart` finds the rows in the chat's messages and writes what an answer was changed to back into them. If you keep your messages elsewhere, `AskAnswer` is the same without the chat: give it `answer`, `data` and `onChange`.

### The whole of it

::code recipes/ask-data/route.ts

::code recipes/ask-data/Chat.tsx

[The example app](https://github.com/Kesh3805/parergon/tree/main/examples/react/ask) runs it over 4,000 orders with a real model. [In Angular](https://github.com/Kesh3805/parergon/tree/main/examples/angular/ask) it is `<parergon-ask-part [part]="part" [chat]="chat" />` from `@parergon/angular/ask`.

### If it does not work

| You see | Because |
|---|---|
| The model writes a list of rows as text | It did not call `answer`. Say in `instructions` that it should |
| An answer without its look | One of the two stylesheets is missing, or `ask.css` comes before `styles.css` |
| A dark answer on a page that is always light | Answers follow the reader's system. Put `<ParergonProvider theme="light">` from `@parergon/react` round the chat |
| An answer with nothing to press | The result of the lookup is not in the chat's messages. Send tool results to the page, or [ask the database](#rows-that-stay-in-your-database) |
| "No answer came of that" | The model's object was sent back each time. The reasons are in the output of the `answer` part, under `problems` |

## The sentence above an answer

When a row has more than one date, the answer says which one it goes by: **placed Mar 2026** and **paid Mar 2026** are two different things. An answer starts with what it stands on: **Net sales**, **by market**, **Mar 2026**, **without App**. Each part is changed where it stands. The first three open a list of what else they could be: other figures, other groupings, other months. The last is taken away with a press. One press changes one thing, the rest stays, and no model is called.

It is the same change as a typed one: "And February?" and picking February lead to the same answer. A figure or a grouping is offered only if it has an answer here. Over a database, or more than 5,000 rows, it is not tried first, so one may turn out to have none. Figures that are defined in `terms` are in the list by their own names if you give `AskPart` the same `options` as the desk.

The lists are the browser's own `select`, so a phone opens its picker and a keyboard works as it does elsewhere. To draw them yourself, use `turn.choices`: each has a `label`, the `options`, and which one is shown `now`.

## The next question

"Make that ten" and "leave out the app" change the answer on the page. The model writes only what is different, and the rest stays as it was:

```json
{ "keep": true, "top": 10 }
{ "keep": true, "drop": ["channel"] }
```

A condition takes the place of the one on the same field. Asking for a part to go and pressing it away give the same answer. If your reader changed the answer by pressing, the next question is about what they see now.

A change can still lose the thread: "bring the bakery back in" that also lets go of the month, "those same three" that finds another three, "just those over 500" that looks at single rows. The model is asked once about each of these, and may stand by what it wrote.

## Your own words

"Net sales" and "active customer" mean one thing in your company. Say what, and a question that uses the word is worked out that way or not at all:

```ts
const terms: Terms = {
  "net sales": { of: { minus: ["paid", "refund"] }, also: ["net revenue"] },
  "gross sales": { of: "paid" },
  sales: { readings: ["net sales", "gross sales"] },
  "active customers": { of: "customer", how: "distinct", where: [{ field: "placed_at", last: 30 }] },
  "large order": { where: [{ field: "paid", atLeast: 500 }] },
};

createDesk({ messages, today, terms });        // For what tools look up.
const orders: Table = { name: "orders", columns, terms }; // For a table in a database.
```

- **The model writes the word, and Parergon puts in what it stands for.** What a model or a browser writes beside it is thrown away.
- **The answer says what was used**, from what was worked out: "Net sales: paid less refund."
- **A word with `readings` is never settled by the model.** Your reader sees a button for each meaning, and is told whether it matters: "Poland is highest by net sales, and Spain is highest by gross sales." The one they press is what the word means for the rest of the conversation. Asking for the other one once does not change that.
- **Two meanings can stand side by side.** "Show both", "Compare with gross sales", or a question that names both gives one answer with the two, and the sentence says who comes first by each. Leaving something out or regrouping changes both, without the model. This is for one figure or a list of them, and not yet for a change, a share or a line over time. In a database each meaning is a statement of its own, so a row written in between is in one of them only.
- **A word made of a field the rows do not have** gets no answer from another field.
- **A word with `last` is about now.** "Active customers in October" is answered with a sentence that says it is not defined for then.

A word is found when the question has it, one of its `also`, or a plural of either. Said another way, the model may still see that it is meant, and nothing makes it. If your definitions are in dbt or Cube, open a view made from those, and you need none here.

## What is checked

An object from a model can be well formed and answer something else. So it goes back to the model, with the reason, when:

- it names a field or a value the data does not have;
- the question names something the data has, and the object leaves it out;
- it has a number nobody said, or a name nobody said (a name may be another word for what was said, so it is taken when the model sends it again);
- it keeps what the question leaves out, or the other way round;
- it calls a plain field "net sales", or adds up a rate, a balance over months or two currencies.

Some things only look wrong. The question says "pending" and the object counts every row, or it asks what got cheaper and the object keeps what went up. The model is asked about those once. When it stands by what it wrote, the answer is shown, and what the question said and the answer did not use is said under it: "“Pending” in the question changed nothing."

These catch mistakes. They do not prove that a question was read as it was meant, so what narrows an answer is shown above it, where your reader can see it and take it away.

## What it says when it does not know

- **The data does not hold it.** A cause, a forecast or a missing field gets a sentence that says so, and no chart.
- **A figure is missing from a total.** The total is not known, the row is named, and the highest is the highest "of what is known".
- **The rows were never looked up.** An answer from a lookup for India says so, and the model is told to look again when a question needs the others.
- **A figure stands on several rows.** An order's total on each of its lines is counted once, and cannot be split by line.
- **The question can be read in two ways.** It gives the readings and picks none.
- **A word that says which rows to count means nothing here.** "How many overdue orders?" over rows with nothing about overdue is not answered with all of them. One button counts them all, under their own name.
- **A row has no figure.** In a total, the row is named and the total is said to be unknown. An average, a median, a highest or a lowest is of the rows that have one, and the answer says how many do not. It is never taken as 0.
- **A row has no date.** A customer who never cancelled is not in "cancelled this year". The answer says how many rows have no date.
- **A month is not over.** It is said on its own, and not compared as if it were whole. Pass `today` for this. "How old" and "how long has it been open" need it as well.

## Rows that stay in your database

When there are too many rows to look up, open the table itself. The same objects are asked of it, and one query brings back a line for each group, never the rows. PostgreSQL and SQLite are supported.

```ts
import { openTable, type Table } from "@parergon/react/ask/sql";

const orders: Table = {
  name: "orders",
  columns: {
    id: { is: "id" },
    placed_at: { is: "date", sql: "(placed_at at time zone 'Europe/Berlin')::date" },
    market: { is: "name" },
    paid_cents: { is: "figure", unit: "EUR/100", label: "Paid" },
  },
};

/** For whoever is asking. The tenant is from your session, never from the request. */
export const openOrders = (tenant: number) =>
  openTable({
    table: orders,
    dialect: "postgres",
    only: { tenant_id: tenant },
    query: async (sql, params) => (await pool.query(sql, [...params])).rows,
  });
```

In your chat route, give it to the desk. No tool looks anything up first:

```ts
const desk = createDesk({ messages, tables: [await openOrders(session.tenant)] });
// Add desk.about to your model's instructions, and desk.tool as its `answer` tool.
```

A press on the page needs the database too, so it needs a route. Check who is asking there again, as you do in the chat:

```ts
const { question, ask } = await request.json();
return Response.json(await (await openOrders(session.tenant)).answer(question, ask));
```

```tsx
<AskPart part={part} chat={chat} load={async (question, ask) => (await fetch("/api/ask", { method: "POST", body: JSON.stringify({ question, ask }) })).json()} />
```

[The example app](https://github.com/Kesh3805/parergon/tree/main/examples/react/ask) runs both ways: `pnpm dev:database`.

What to know before you use it:

- **Who may see what is yours to say.** `only` goes into every query, and no question can change it. `openTable` does not open without it; write `"all"` when everyone may see everything. Your database's own rules, such as row-level security, still apply and are worth having.
- **Nothing a model or a browser writes becomes SQL.** Tables and columns are the ones you declare, and every value is a parameter. What you write in `sql` and `from` goes in as it is.
- **Use a connection that can only read, with a time limit.** A question may be about every row of the table.
- **Totals can tell on people.** Somebody who may see the average pay of a team, and of the team without one person, knows what that person earns. If that matters, give `openTable` a view that is already grouped.
- **It refuses** lists of single rows, medians, a question inside a question, how many different ones there were in a week or a quarter, and comparing more than 5,000 groups. It says so in a sentence.
- **It is no metrics layer.** One table or view at a time, and [your own words](#your-own-words) are made of its columns. If your team keeps its definitions in dbt or Cube, open a view made from those.

We compare its answers with those of the rows themselves on random questions over random tables: 100,000 the last time we ran it at length, three quarters of them on SQLite, and all agreed. Every test run does some more.

## Without the AI SDK

`createTalk(result, { say })` needs one function that sends text to a model and returns what it wrote.

```ts
import { createTalk } from "@parergon/react/ask/server";

const talk = createTalk(result, { today: "2026-12-01", say: ({ rules, prompt }) => myModel(rules, prompt) });
const turn = await talk.ask("Which market sold the most last month?");
```

`turn` goes to `<AskAnswer answer={turn} data={result} />`. `turn.message` is an ordinary message for `ParergonMessage`. With no model at all, leave `say` out: `createTalk(result)`. `talk.openings` has questions the data can answer. Each item is `{ text, ask }`: words for a button, and the ask that `talk.follow(text, ask)` answers. `talk.ask` needs `say`, and throws without it.

## What it costs

`@parergon/react/ask` adds about 47 KB of compressed JavaScript to the page and is loaded only if you import it. `createDesk` runs on your server.

## When you do not need this

A strong model that is given a small result answers well by itself. On 288 closed questions over results of 4 to 40 rows it made no mistake, and with Parergon in between it got fewer right. A small model that writes SQL also got more right than the same model with Parergon, and more wrong. [All the figures are here](https://github.com/Kesh3805/parergon/tree/main/experiments/ask-exam).

So use this for what those do not give you: an answer the reader can change by pressing, that shows what it left out and works from the rows and not from what the model wrote down. If a sentence is enough, let the model write it.

## What it cannot do

- **One list at a time.** It does not join two lists. Join them in your tool.
- **Rows that were not sent.** It works on what the tool returned, and the page needs those rows to change an answer. A change over 50,000 rows took under a tenth of a second on a laptop, but that is 5 MB to send: [ask the database](#rows-that-stay-in-your-database) then.
- **Statistics and forecasts.** It adds, averages, counts, compares, divides and gives percentages, over time and for up to six things side by side.
- **Languages.** The checks read English. Questions in others may be answered, with fewer mistakes caught.
