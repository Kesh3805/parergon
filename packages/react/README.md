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
| `@parergon/react/extras` | `Total`, a sum readers can take apart, `Statement`, a sentence whose figures say where they came from, and `Verdict`, a label the data has to earn |
| `@parergon/react/markdown` | The Markdown renderer, for drawing on a server |
| `@parergon/react/brand` | `checkBrand` and `contrast` |
| `@parergon/react/styles.css` | The styles. Import them once |

Start with the [quick start](https://kesh3805.github.io/parergon/docs/quick-start/). Not on npm yet. Apache 2.0.
