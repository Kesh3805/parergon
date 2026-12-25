# Questions about data, on the AI SDK

A chat for a small shop. It has two ordinary tools, `list_orders` with 4,000 orders and `list_stock`, and one more that answers. The model sees which fields there are and some of their values, and is not sent the rows. There is no code for any one question.

```sh
pnpm install
pnpm --filter @parergon/core --filter @parergon/react run build
```

Put a [Gemini key](https://aistudio.google.com/apikey) in a file named `.env` here, as `GEMINI_API_KEY=...`. Git ignores it. Then:

```sh
pnpm --filter parergon-example-ask dev
```

Open http://localhost:5191 and ask:

1. Which market sold the most last month?
2. And how does that compare with the month before?
3. Leave out the app
4. How have net sales gone this year?
5. What should I reorder soon?

Press a chip above or below an answer: it changes in place, no model is called, and the next question is about what you see.

`LOG=1` prints what the model wrote for each question. [How it works](https://parergon.ostriumlabs.org/docs/ask/). [The same page in Angular](../ask-angular) uses this server.
