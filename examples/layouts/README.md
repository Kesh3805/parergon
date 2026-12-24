# Layouts, before and now

Twenty ordinary questions, such as a week's weather, a recipe or three cars compared. Each has the words a model might say and a result as a tool would return it. Both columns are real Parergon answers: one from the commit before ADR-057, one from the code you have.

```sh
pnpm --filter @parergon/react... build
pnpm --filter parergon-example-layouts dev
```

Open http://localhost:5194. Choose a screen of 390, 768 or 1440 px, and light or dark.

| File | What it is |
|---|---|
| [`src/questions.ts`](src/questions.ts) | The questions, their words and their data |
| [`src/after.tsx`](src/after.tsx) | `readResult`, then `ParergonMessage`. Nothing else decides the layout |
| [`scripts/before.mjs`](scripts/before.mjs) | Takes the old packages out of git, into `.before/`. It needs the full history |

## What it does not prove

- No model runs here. The words are written by hand, and so are the figures, which are samples.
- We chose the questions and how each tool names its fields. Your tools name them their own way: [try your own JSON](https://parergon.ostriumlabs.org/#own).

[What was learned, and from where](../../docs/research/chatgpt-layouts.md)
