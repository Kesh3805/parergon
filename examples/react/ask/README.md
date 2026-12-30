# Questions about data, on the AI SDK

A chat for a small shop. It has two ordinary tools, `list_orders` with 4,000 orders and `list_stock`, and one more that answers. The model sees which fields there are and some of their values, and is not sent the rows. There is no code for any one question.

```sh
npx degit Kesh3805/parergon/examples/react/ask my-app
cd my-app
npm install
```

Put a [Gemini key](https://aistudio.google.com/apikey) in a file named `.env` here, as `GEMINI_API_KEY=...`. Git ignores it. Then:

```sh
npm run dev
```

Inside the repository, build first with `pnpm install` and `pnpm --filter "@parergon/react..." run build`, and start it with `pnpm --filter parergon-example-ask dev`.

Open http://localhost:5191 and ask:

1. Which market sold the most last month?
2. And how does that compare with the month before?
3. Leave out the app
4. How have net sales gone this year?
5. What should I reorder soon?

Press a chip above or below an answer: it changes in place, no model is called, and the next question is about what you see.

## With the orders in a database

```sh
npm run dev:database
```

The same page and the same questions, except the last, with the orders in a SQLite table. [`database.ts`](database.ts) says what its columns are. A question is one query that brings back a line for each group and no order, and a press on a chip is another, checked again on the server.

`LOG=1` prints what the model wrote for each question. [How it works](https://parergon.ostriumlabs.org/docs/ask/). [The same page in Angular](../../angular/ask) uses this server.
