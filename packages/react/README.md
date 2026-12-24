# @parergon/react

Shows AI answers as charts, tables, forms and text in a React app. The model picks the components; your app supplies the data.

```tsx
import { ParergonMessage, ParergonProvider } from "@parergon/react";
import "@parergon/react/styles.css";

<ParergonProvider>
  <ParergonMessage message="Revenue is **still rising**." />
</ParergonProvider>;
```

| Import | What is in it |
|---|---|
| `@parergon/react` | The provider, the message, the default components |
| `@parergon/react/headless` | `createAnswer`: answers drawn by your own components, with none of our styles or charts |
| `@parergon/react/extras` | 34 components that load only if imported, such as `Total`, `Statement` and `Verdict`, figures worked out from others, and sets for charts, comparing, planning, insight and analysis. Styles in `extras.css` |
| `@parergon/react/packs` | 26 business cards in 11 packs, `suggest`, `compose`, and `Design`, a card the model lays out. Styles in `packs.css` |
| `@parergon/react/agents` | 15 cards for an agent's work in 6 packs: sources, evidence, plans, runs, approvals, memory and files. Styles in `agents.css`, after `extras.css` and `packs.css` |
| `@parergon/react/gate` | Gated actions: your server prepares a plan, the reader sees what would change, and only that plan is approved. Styles in `gate.css`, after `agents.css` |
| `@parergon/react/describe` | `readResult` works out a layout from your data, with no model, and `readTools` does it for tool results. Both say what stood in the way |
| `@parergon/react/prompt` | What to tell a model: `promptFor`, `questionFor`, `readPlan`, `checkPlan` and `retryFor` for its reply, and `answerWith`, which does all of it around your own model call |
| `@parergon/react/markdown` | The Markdown renderer, for drawing on a server |
| `@parergon/react/brand` | `checkBrand` and `contrast` |
| `@parergon/react/styles.css` | The styles. Import them once |

Start with the [quick start](https://parergon.ostriumlabs.org/docs/quick-start/). Not on npm yet. Apache 2.0.
