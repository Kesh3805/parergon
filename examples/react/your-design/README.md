# One answer, three design systems

The same three tool results, drawn by Parergon's own components and by two design systems that know nothing of it. No tool has a component.

```sh
npx degit Kesh3805/parergon/examples/react/your-design my-app
cd my-app
npm install
npm run dev
```

Inside the repository, after `pnpm install` and `pnpm build`: `pnpm --filter parergon-example-your-design dev`.

| File | What it is |
|---|---|
| [`src/meadow.tsx`](src/meadow.tsx), [`src/ledger.tsx`](src/ledger.tsx) | Two design systems, whose components have their own names for things |
| [`src/meadow.adapter.tsx`](src/meadow.adapter.tsx), [`src/ledger.adapter.tsx`](src/ledger.adapter.tsx) | What it takes to connect each one: under 30 lines |
| [`src/main.tsx`](src/main.tsx) | `tidy`, `describeData`, and the answer |

Meadow has no line chart and Ledger has no bar chart. Each shows those rows in its table.

## What it does not prove

- Both design systems were written for this example, by people who know Parergon. A published component library has not been tried.
- The words of each answer are written by hand. No model runs here.
- "Owed total" has no currency sign, though the rows below it do. The field's name does not say it is money, so it is not guessed. A correction to `describeData` adds it.

[How to connect yours](https://parergon.ostriumlabs.org/docs/your-design-system/)
