# @parergon/react

Turn AI responses into interfaces. An SDK for React and Angular that draws charts, tables, cards and forms from your app's own data, in answers people can edit.

Give Parergon the JSON your app already gets back from a tool. It works out what to show, takes every figure from that data, and draws the answer with your components. Start with the table you have. Connect charts and metrics when you want them.

```tsx
// answer.tsx
"use client";
import { createAnswer, formatField, rowsOf } from "@parergon/react/headless";
import { DataTable } from "./data-table";

export const Answer = createAnswer({
  components: {
    Table: ({ props }) => (
      <DataTable
        caption={props.caption}
        rows={rowsOf(props.rows)}
        columns={props.columns.map((c) => ({ key: c.key, header: c.label, cell: (value: unknown) => formatField(c.key, value, c.unit) }))}
      />
    ),
  },
});
```

```tsx
// page.tsx
import { readResult } from "@parergon/react/describe";
import { Answer } from "./answer";
import { getOrders } from "./orders";

export default async function Page() {
  const { data, descriptors } = readResult(await getOrders());
  return <Answer data={data} descriptors={descriptors} />;
}
```

The next tool needs no new code. In Next.js, keep `"use client"` at the top of the file that calls `createAnswer`; `readResult` can run on the server. [How to connect more components](https://parergon.ostriumlabs.org/docs/your-design-system/).

No design system? Use ours:

```tsx
// ours.tsx
import { ParergonMessage, ParergonProvider } from "@parergon/react";
import { readResult } from "@parergon/react/describe";
import "@parergon/react/styles.css";

export const Ours = ({ result }: { result: unknown }) => {
  const { data, descriptors } = readResult(result);
  return (
    <ParergonProvider>
      <ParergonMessage message="Here are your **orders**." data={data} descriptors={descriptors} />
    </ParergonProvider>
  );
};
```

## What each import has

Primary imports are `@parergon/react`, `/headless`, `/describe`, `/brand` and `/styles.css`. The others work and are tested, and may change more between alphas.

| Import | What is in it |
|---|---|
| `@parergon/react` | The provider, the message, the default components |
| `@parergon/react/tool-answer` | `ToolAnswer`: one tool result, drawn in one line, as a finished card when there is one for it. `inspectResult` says what it would draw. Styles in `tool-answer.css`, which has the others in it |
| `@parergon/react/headless` | `createAnswer`: answers drawn by your own components, with none of our styles or charts |
| `@parergon/react/extras` | 35 components that load only if imported, such as `Total`, `Statement` and `Verdict`, figures worked out from others, and sets for charts, comparing, planning, insight and analysis. Styles in `extras.css` |
| `@parergon/react/packs` | 26 business cards in 11 packs, `suggest`, `compose`, and `Design`, a card the model lays out. Styles in `packs.css` |
| `@parergon/react/agents` | 15 cards for an agent's work in 6 packs: sources, evidence, plans, runs, approvals, memory and files. Styles in `agents.css`, after `extras.css` and `packs.css` |
| `@parergon/react/gate` | Gated actions: your server prepares a plan, the reader sees what would change, and only that plan is approved. Styles in `gate.css`, after `agents.css` |
| `@parergon/react/describe` | `readResult` works out a layout from your data, with no model, and `readTools` does it for tool results. Both say what stood in the way |
| `@parergon/react/prompt` | What to tell a model: `promptFor`, `questionFor`, `readPlan`, `checkPlan` and `retryFor` for its reply, and `answerWith`, which does all of it around your own model call |
| `@parergon/react/adapters` | `fromUIMessage` for the AI SDK, and the same for A2UI and AG-UI |
| `@parergon/react/ask` | `AskPart` and `AskAnswer`: answers to questions about your rows. Styles in `ask.css`. Your server takes `createDesk` from `/ask/server`, or `openTable` from `/ask/sql` for rows in a database |
| `@parergon/react/decide` | `attributeBetween` and the other sums behind a change, for your own cards |
| `@parergon/react/markdown` | The Markdown renderer, for drawing on a server |
| `@parergon/react/brand` | `checkBrand` and `contrast` |
| `@parergon/react/styles.css` | The styles. Import them once |

Start with the [quick start](https://parergon.ostriumlabs.org/docs/quick-start/). Install it with `npm install @parergon/react@alpha`. It is an alpha: names and props may still change. Apache 2.0.
