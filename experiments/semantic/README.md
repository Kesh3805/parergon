# Do models get the answer right?

Questions with known answers, a script that puts them to a model, and a check that scores the replies. Every reply is kept in `results`. [What was asked, and how each model did](prompt-trial.md).

```sh
pnpm --filter @parergon/react... run build
pnpm --filter @parergon/semantic test   # checks the scoring, without a model
cd experiments/semantic
node --env-file=../../.env run.mjs gemini-3.5-flash-lite   # asks a model, and needs a key
```
