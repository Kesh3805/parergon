| | assistant-ui | Parergon |
|---|---|---|
| What it covers | The chat: [thread, composer, runtime, attachments and history](https://www.assistant-ui.com/docs) | Drawing the answer. Nothing else |
| A tool result with no component of yours | [A folded line](https://www.assistant-ui.com/docs/tools/tool-ui) that opens into the arguments and the result | [Automatic mode](/automatic) lays it out from its shape, as charts, tables or a card |
| What the model writes | Words, or [an interface in JSON](https://www.assistant-ui.com/docs/tools/generative-ui) made of components you allow | Words, or JSON that names components |
| Where figures come from | Written by the model, or read from [a state](https://www.assistant-ui.com/generative-frame/docs/spec-mode) that the model or your app fills | Always a pointer into your data, in charts, tables and KPIs. A typed one is refused |
| Ready-made components | [35 for generated interfaces](https://www.assistant-ui.com/docs/tools/generative-ui-vocabulary), with charts, tables and forms, and [a larger gallery](https://www.assistant-ui.com/elements) | [{{count}} by default, {{extras}} extras, and cards for trades and agents](/components) |
| Approval by a person | [Built in](https://www.assistant-ui.com/docs/tools/tool-approvals) | [Cards and a check](/gated-actions). Your app carries it out |
| Where it runs | [React, React Native, the terminal, Vue, Solid and Svelte](https://www.assistant-ui.com/docs) | React and [Angular](/angular) |
| On npm | Yes | As an alpha |
| Licence | [MIT](https://github.com/assistant-ui/assistant-ui), with a [paid cloud](https://www.assistant-ui.com/docs/cloud/pricing) if you want one | Apache-2.0 |

## Choose assistant-ui when

- You need the chat itself: the thread, the composer, streaming, attachments, branches and history.
- Your agent runs on LangGraph, the AI SDK, Mastra or [another backend it connects to](https://www.assistant-ui.com/docs).
- You have a few tools and want to design how each one looks.
- You need something other people already use. Parergon is an alpha, and no product outside the project uses it yet.

## Choose Parergon when

- You already have a chat, and only want charts, tables and cards inside it.
- Your tools are many, or come from somebody else, and you would rather not write a component for each.
- No figure in a chart, table or KPI may be typed by the model.
- Your app is in Angular.

## Use them together

You do not have to choose. assistant-ui keeps the chat, and Parergon draws the tool results that have no component of their own. In the message, where assistant-ui hands you each part:

```tsx
if (part.type === "tool-call") {
  return part.toolUI ?? <ToolResult {...part} />;
}
```

`ToolResult` is a small component of yours that returns `<ToolAnswer result={result} fallback={…} />`. A tool that has its own tool UI keeps it. [The whole app](https://github.com/Kesh3805/parergon/tree/main/examples/react/assistant-ui) needs no key and no model. [Open it in StackBlitz](https://stackblitz.com/github/Kesh3805/parergon/tree/c8ef10d340f0fb2f584b155a619e7596890d1970/examples/react/assistant-ui), which takes about a minute to start, or copy it:

```sh
npx degit Kesh3805/parergon/examples/react/assistant-ui my-app
cd my-app
npm install
npm run dev
```

Show only results your reader may see: written like this, every tool without a tool UI is drawn.

## How this was checked

We read assistant-ui's docs on 30 December 2026 and followed the links above, and we ran the app that uses both, with assistant-ui 0.16.1 and Parergon as it is on npm. We did not build the same app twice, once in each, so this says nothing on speed or on how good the answers are. If something here is wrong or out of date, [tell us](https://github.com/Kesh3805/parergon/issues) and we will correct it.
