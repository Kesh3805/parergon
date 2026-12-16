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
| `@parergon/react/extras` | 34 components that load only if imported, such as `Total`, `Statement` and `Verdict`, figures worked out from others, and sets for charts, comparing, planning, insight and analysis. Styles in `extras.css` |
| `@parergon/react/packs` | 26 business cards in 11 packs, `suggest`, `compose`, and `Design`, a card the model lays out. Styles in `packs.css` |
| `@parergon/react/prompt` | What to tell a model: `promptFor`, `questionFor`, and `readPlan`, `checkPlan` and `retryFor` for its reply |
| `@parergon/react/markdown` | The Markdown renderer, for drawing on a server |
| `@parergon/react/brand` | `checkBrand` and `contrast` |
| `@parergon/react/styles.css` | The styles. Import them once |

Start with the [quick start](https://kesh3805.github.io/parergon/docs/quick-start/). Not on npm yet. Apache 2.0.
