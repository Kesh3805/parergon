# Parergon in assistant-ui

A chat built on [assistant-ui](https://www.assistant-ui.com). assistant-ui keeps the thread,
the composer and the message list. Parergon draws each tool result inside the message:
sales by month, a comparison of three plans, and a tool call that fails.

The answers are scripted in `src/model.ts`. No model, key or network is needed.

## Run it

From the root of the repository:

```sh
pnpm install
pnpm --filter "@parergon/react..." run build
pnpm --filter parergon-example-assistant-ui run dev
```

## The lines that matter

In the message (`src/main.tsx`):

```tsx
if (part.type === "tool-call") return part.toolUI ?? <ToolResult {...part} />;
```

In `src/ToolResult.tsx`:

```tsx
const { data, descriptors } = readResult(result);
return <ParergonMessage message="" data={data} descriptors={descriptors} />;
```

Import `@parergon/react/styles.css` once. A tool that has its own assistant-ui tool UI keeps it.
Show only results your reader may see: this example draws every tool without its own UI.
